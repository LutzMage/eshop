import { err, ok, okAsync, type Result, type ResultAsync } from 'neverthrow';
import type { ProductRepository } from '../application/product-repository.js';
import type { Product } from '../domain/product.js';
import { ProductError } from '../domain/product-error.js';

// shortcut: stock lives in this process, so it resets on restart and each instance has its own;
// in AWS the DynamoDB adapters keep one stock.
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

  /**
   * Not part of the port: the in-memory transaction repository calls it inside its own atomic
   * steps. Synchronous, so Node can't interleave another request between the check and the write.
   */
  adjustStock(id: string, change: number): Result<Product, ProductError> {
    const product = this.products.get(id);
    if (!product) return err(ProductError.notFound(id));
    if (product.stock + change < 0) return err(ProductError.insufficientStock(id, product.stock));
    const updated = { ...product, stock: product.stock + change };
    this.products.set(id, updated);
    return ok(updated);
  }
}
