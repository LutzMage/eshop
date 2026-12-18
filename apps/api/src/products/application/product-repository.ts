import type { ResultAsync } from 'neverthrow';
import type { Product } from '../domain/product.js';
import type { ProductError } from '../domain/product-error.js';

/**
 * Port: where products come from. Stock only changes inside the transaction repository's atomic
 * writes (placing and settling an order), so this port only reads.
 */
export interface ProductRepository {
  findAll(): ResultAsync<readonly Product[], ProductError>;
  findById(id: string): ResultAsync<Product | undefined, ProductError>;
}

export const PRODUCT_REPOSITORY = Symbol('ProductRepository');
