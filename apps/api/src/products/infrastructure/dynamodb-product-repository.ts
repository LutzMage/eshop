import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  type DynamoDBDocumentClient,
  GetCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { ResultAsync } from 'neverthrow';
import type { ProductRepository } from '../application/product-repository.js';
import type { Product } from '../domain/product.js';
import { ProductError } from '../domain/product-error.js';

/** How a product is stored: the domain fields plus its place in the catalog. */
export const toProductItem = (product: Product, position: number) => ({ ...product, position });

const toProduct = (item: Record<string, unknown>): Product => {
  const { id, slug, name, description, priceInCents, currency, stock } = item as unknown as Product;
  return { id, slug, name, description, priceInCents, currency, stock };
};

export class DynamoDbProductRepository implements ProductRepository {
  constructor(
    private readonly client: DynamoDBDocumentClient,
    private readonly table: string,
  ) {}

  findAll(): ResultAsync<readonly Product[], ProductError> {
    // shortcut: one Scan page (1 MB), plenty for the six-product seed; paginate if the catalog grows.
    return ResultAsync.fromPromise(
      this.client.send(new ScanCommand({ TableName: this.table, ConsistentRead: true })),
      ProductError.repositoryFailure,
    ).map(({ Items }) =>
      Items!.sort((a, b) => (a.position as number) - (b.position as number)).map(toProduct),
    );
  }

  findById(id: string): ResultAsync<Product | undefined, ProductError> {
    return ResultAsync.fromPromise(
      this.client.send(
        new GetCommand({ TableName: this.table, Key: { id }, ConsistentRead: true }),
      ),
      ProductError.repositoryFailure,
    ).map(({ Item }) => (Item ? toProduct(Item) : undefined));
  }

  reserve(id: string, quantity: number): ResultAsync<Product, ProductError> {
    return this.adjustStock(id, -quantity, 'attribute_exists(id) AND stock >= :need');
  }

  release(id: string, quantity: number): ResultAsync<Product, ProductError> {
    return this.adjustStock(id, quantity, 'attribute_exists(id)');
  }

  private adjustStock(
    id: string,
    change: number,
    condition: string,
  ): ResultAsync<Product, ProductError> {
    const values: Record<string, number> = { ':change': change };
    if (change < 0) values[':need'] = -change;
    return ResultAsync.fromPromise(
      this.client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { id },
          UpdateExpression: 'SET stock = stock + :change',
          ConditionExpression: condition,
          ExpressionAttributeValues: values,
          ReturnValues: 'ALL_NEW',
          ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
        }),
      ),
      (cause) =>
        // The old item comes back only when the product exists: then the stock was short.
        cause instanceof ConditionalCheckFailedException
          ? cause.Item
            ? ProductError.insufficientStock(id, Number(cause.Item.stock.N))
            : ProductError.notFound(id)
          : ProductError.repositoryFailure(cause),
    ).map(({ Attributes }) => toProduct(Attributes!));
  }
}
