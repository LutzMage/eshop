import type { ResultAsync } from 'neverthrow';
import type { Product } from '../domain/product.js';
import type { ProductError } from '../domain/product-error.js';

/** Port: where products come from. The in-memory adapter now, DynamoDB in spec 004. */
export interface ProductRepository {
  findAll(): ResultAsync<readonly Product[], ProductError>;
  findById(id: string): ResultAsync<Product | undefined, ProductError>;
  /** Takes units only if that many are left (else insufficient_stock), in one atomic step. */
  reserve(id: string, quantity: number): ResultAsync<Product, ProductError>;
  /** Puts back units a failed payment had reserved. */
  release(id: string, quantity: number): ResultAsync<Product, ProductError>;
}

export const PRODUCT_REPOSITORY = Symbol('ProductRepository');
