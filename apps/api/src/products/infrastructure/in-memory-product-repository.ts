import { okAsync, type ResultAsync } from 'neverthrow';
import type { ProductRepository } from '../application/product-repository.js';
import type { Product } from '../domain/product.js';
import type { ProductError } from '../domain/product-error.js';

export class InMemoryProductRepository implements ProductRepository {
  constructor(private readonly products: readonly Product[]) {}

  findAll(): ResultAsync<readonly Product[], ProductError> {
    return okAsync(this.products);
  }

  findById(id: string): ResultAsync<Product | undefined, ProductError> {
    return okAsync(this.products.find((product) => product.id === id));
  }
}
