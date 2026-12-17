import { errAsync, okAsync, type ResultAsync } from 'neverthrow';
import type { ProductRepository } from '../application/product-repository.js';
import type { Product } from '../domain/product.js';
import { ProductError } from '../domain/product-error.js';

// shortcut: stock lives in this process, so it resets on restart and each Lambda instance would
// have its own; spec 004's DynamoDB adapter keeps one stock with conditional updates.
export class InMemoryProductRepository implements ProductRepository {
  /** Copies of the seed, in its order, so stock changes never touch the seed itself. */
  private readonly products: Map<string, Product>;

  constructor(seed: readonly Product[]) {
    this.products = new Map(seed.map((product) => [product.id, { ...product }]));
  }

  findAll(): ResultAsync<readonly Product[], ProductError> {
    return okAsync([...this.products.values()]);
  }

  findById(id: string): ResultAsync<Product | undefined, ProductError> {
    return okAsync(this.products.get(id));
  }

  reserve(id: string, quantity: number): ResultAsync<Product, ProductError> {
    return this.adjustStock(id, -quantity);
  }

  release(id: string, quantity: number): ResultAsync<Product, ProductError> {
    return this.adjustStock(id, quantity);
  }

  // Check and write in one synchronous step: Node can't interleave another request in between,
  // so two buyers can't both take the last unit.
  private adjustStock(id: string, change: number): ResultAsync<Product, ProductError> {
    const product = this.products.get(id);
    if (!product) return errAsync(ProductError.notFound(id));
    if (product.stock + change < 0) {
      return errAsync(ProductError.insufficientStock(id, product.stock));
    }
    const updated = { ...product, stock: product.stock + change };
    this.products.set(id, updated);
    return okAsync(updated);
  }
}
