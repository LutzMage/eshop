import { type DynamoDBDocumentClient, GetCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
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
}
