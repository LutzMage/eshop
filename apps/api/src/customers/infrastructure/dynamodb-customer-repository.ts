import {
  type DynamoDBDocumentClient,
  GetCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { ResultAsync } from 'neverthrow';
import { cancellationReasons, retryOnConflict, withoutPk } from '../../shared/dynamodb-client.js';
import type { CustomerRepository, UpsertedCustomer } from '../application/customer-repository.js';
import type { Customer } from '../domain/customer.js';
import { CustomerError } from '../domain/customer-error.js';

/** The item that claims an email, pointing to its customer. */
const emailItem = (email: string) => `email#${email}`;

export class DynamoDbCustomerRepository implements CustomerRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly table: string,
  ) {}

  findById(id: string): ResultAsync<Customer | undefined, CustomerError> {
    return ResultAsync.fromPromise(
      this.client.send(
        new GetCommand({ TableName: this.table, Key: { pk: id }, ConsistentRead: true }),
      ),
      CustomerError.unavailable,
    ).map(({ Item }) => (Item ? withoutPk<Customer>(Item) : undefined));
  }

  upsert(customer: Customer): ResultAsync<UpsertedCustomer, CustomerError> {
    return ResultAsync.fromPromise(this.upsertOnce(customer), CustomerError.unavailable);
  }

  // email known? → update that customer. New? → claim the email and create, in one write; if
  // another request claimed it first, update theirs instead.
  private async upsertOnce(customer: Customer, attempt = 1): Promise<UpsertedCustomer> {
    const { Item } = await this.client.send(
      new GetCommand({
        TableName: this.table,
        Key: { pk: emailItem(customer.email) },
        ConsistentRead: true,
      }),
    );
    if (Item)
      return { customer: await this.update(Item.customerId as string, customer), created: false };
    try {
      await retryOnConflict(() =>
        this.client.send(
          new TransactWriteCommand({
            TransactItems: [
              {
                Put: {
                  TableName: this.table,
                  Item: { pk: emailItem(customer.email), customerId: customer.id },
                  ConditionExpression: 'attribute_not_exists(pk)',
                },
              },
              {
                Put: {
                  TableName: this.table,
                  Item: { ...customer, pk: customer.id },
                  ConditionExpression: 'attribute_not_exists(pk)',
                },
              },
            ],
          }),
        ),
      );
      return { customer, created: true };
    } catch (cause) {
      const [email] = cancellationReasons(cause) ?? [];
      if (email?.Code !== 'ConditionalCheckFailed' || attempt >= 3) throw cause;
      return this.upsertOnce(customer, attempt + 1);
    }
  }

  private async update(id: string, { fullName, phone }: Customer): Promise<Customer> {
    const { Attributes } = await this.client.send(
      new UpdateCommand({
        TableName: this.table,
        Key: { pk: id },
        UpdateExpression: 'SET fullName = :fullName, phone = :phone',
        ConditionExpression: 'attribute_exists(pk)',
        ExpressionAttributeValues: { ':fullName': fullName, ':phone': phone },
        ReturnValues: 'ALL_NEW',
      }),
    );
    return withoutPk<Customer>(Attributes!);
  }
}
