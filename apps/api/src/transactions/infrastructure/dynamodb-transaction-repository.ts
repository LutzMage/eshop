import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  type DynamoDBDocumentClient,
  GetCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import type { DynamoDbConfig } from '../../config.js';
import { ProductError } from '../../products/domain/product-error.js';
import { cancellationReasons, retryOnConflict, withoutPk } from '../../shared/dynamodb-client.js';
import type {
  OrderError,
  PlacedTransaction,
  SettleEffect,
  TransactionRepository,
} from '../application/transaction-repository.js';
import type { Transaction, TransactionStatus } from '../domain/transaction.js';
import { TransactionError } from '../domain/transaction-error.js';

/** The item that claims an idempotency key, pointing to its transaction. */
const keyItem = (key: string) => `key#${key}`;

export class DynamoDbTransactionRepository implements TransactionRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly tables: DynamoDbConfig['tables'],
  ) {}

  // One TransactWriteItems: claim the key, take the stock, save the transaction.
  placeOrder(transaction: Transaction): ResultAsync<PlacedTransaction, OrderError> {
    const { id, idempotencyKey, productId, quantity } = transaction;
    const write = () =>
      this.client.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.tables.transactions,
                Item: { pk: keyItem(idempotencyKey), transactionId: id },
                ConditionExpression: 'attribute_not_exists(pk)',
              },
            },
            {
              Update: {
                TableName: this.tables.products,
                Key: { id: productId },
                UpdateExpression: 'SET stock = stock - :quantity',
                ConditionExpression: 'attribute_exists(id) AND stock >= :quantity',
                ExpressionAttributeValues: { ':quantity': quantity },
                ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
              },
            },
            { Put: { TableName: this.tables.transactions, Item: { ...transaction, pk: id } } },
          ],
        }),
      );
    return ResultAsync.fromPromise(retryOnConflict(write), (cause) => cause)
      .map((): PlacedTransaction => ({ transaction, placed: true }))
      .orElse((cause): ResultAsync<PlacedTransaction, OrderError> => {
        const [key, stock] = cancellationReasons(cause) ?? [];
        // The key was taken: by an earlier request, or one running at the same moment.
        if (key?.Code === 'ConditionalCheckFailed') {
          return this.findByIdempotencyKey(idempotencyKey).map((existing) => ({
            transaction: existing!,
            placed: false,
          }));
        }
        // The old item comes back only when the product exists: then the stock was short.
        if (stock?.Code === 'ConditionalCheckFailed') {
          return errAsync(
            stock.Item
              ? ProductError.insufficientStock(productId, Number(stock.Item.stock.N))
              : ProductError.notFound(productId),
          );
        }
        return errAsync(TransactionError.unavailable(cause));
      });
  }

  findById(id: string): ResultAsync<Transaction | undefined, TransactionError> {
    return ResultAsync.fromPromise(
      this.client.send(
        new GetCommand({
          TableName: this.tables.transactions,
          Key: { pk: id },
          ConsistentRead: true,
        }),
      ),
      TransactionError.unavailable,
    ).map(({ Item }) => (Item ? withoutPk<Transaction>(Item) : undefined));
  }

  findByIdempotencyKey(key: string): ResultAsync<Transaction | undefined, TransactionError> {
    return ResultAsync.fromPromise(
      this.client.send(
        new GetCommand({
          TableName: this.tables.transactions,
          Key: { pk: keyItem(key) },
          ConsistentRead: true,
        }),
      ),
      TransactionError.unavailable,
    ).andThen(({ Item }) =>
      Item ? this.findById(Item.transactionId as string) : okAsync(undefined),
    );
  }

  setProviderTransactionId(
    id: string,
    providerTransactionId: string,
  ): ResultAsync<Transaction | undefined, TransactionError> {
    return ResultAsync.fromPromise(
      this.client.send(
        new UpdateCommand({
          TableName: this.tables.transactions,
          Key: { pk: id },
          UpdateExpression: 'SET providerTransactionId = :provider, updatedAt = :now',
          ConditionExpression: 'attribute_exists(pk)',
          ExpressionAttributeValues: {
            ':provider': providerTransactionId,
            ':now': new Date().toISOString(),
          },
          ReturnValues: 'ALL_NEW',
        }),
      ),
      (cause) => cause,
    )
      .map(({ Attributes }) => withoutPk<Transaction>(Attributes!))
      .orElse((cause) =>
        cause instanceof ConditionalCheckFailedException
          ? okAsync(undefined)
          : errAsync(TransactionError.unavailable(cause)),
      );
  }

  // One TransactWriteItems: the status change, only from PENDING, plus the delivery or the units.
  settle(
    id: string,
    status: Exclude<TransactionStatus, 'PENDING'>,
    effect: SettleEffect,
  ): ResultAsync<Transaction | undefined, OrderError> {
    const sideEffect =
      'delivery' in effect
        ? { Put: { TableName: this.tables.deliveries, Item: effect.delivery } }
        : {
            Update: {
              TableName: this.tables.products,
              Key: { id: effect.release.productId },
              UpdateExpression: 'SET stock = stock + :quantity',
              ConditionExpression: 'attribute_exists(id)',
              ExpressionAttributeValues: { ':quantity': effect.release.quantity },
            },
          };
    const write = () =>
      this.client.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: this.tables.transactions,
                Key: { pk: id },
                // status is a reserved word in DynamoDB expressions.
                UpdateExpression:
                  'SET #status = :status, deliveryId = :deliveryId, updatedAt = :now',
                ConditionExpression: '#status = :pending',
                ExpressionAttributeNames: { '#status': 'status' },
                ExpressionAttributeValues: {
                  ':status': status,
                  ':pending': 'PENDING',
                  ':deliveryId': 'delivery' in effect ? effect.delivery.id : null,
                  ':now': new Date().toISOString(),
                },
              },
            },
            sideEffect,
          ],
        }),
      );
    return ResultAsync.fromPromise(retryOnConflict(write), (cause) => cause)
      .andThen((): ResultAsync<Transaction | undefined, OrderError> => this.findById(id))
      .orElse((cause): ResultAsync<Transaction | undefined, OrderError> => {
        const [transaction, other] = cancellationReasons(cause) ?? [];
        // Already settled, or no such transaction: another call won and did the effect.
        if (transaction?.Code === 'ConditionalCheckFailed') return okAsync(undefined);
        if (other?.Code === 'ConditionalCheckFailed' && 'release' in effect) {
          return errAsync(ProductError.notFound(effect.release.productId));
        }
        return errAsync(TransactionError.unavailable(cause));
      });
  }
}
