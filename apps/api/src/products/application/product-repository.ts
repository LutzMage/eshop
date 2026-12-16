import type { ResultAsync } from 'neverthrow';
import type { Product } from '../domain/product.js';
import type { ProductError } from '../domain/product-error.js';

/** Port: where products come from. The in-memory adapter now, DynamoDB in spec 004. */
export interface ProductRepository {
  findAll(): ResultAsync<readonly Product[], ProductError>;
  findById(id: string): ResultAsync<Product | undefined, ProductError>;
}

export const PRODUCT_REPOSITORY = Symbol('ProductRepository');
