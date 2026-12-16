import { Injectable } from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import type { ProductStock } from '../domain/product.js';
import type { ProductError } from '../domain/product-error.js';
import { GetProduct } from './get-product.js';

@Injectable()
export class GetProductStock {
  constructor(private readonly getProduct: GetProduct) {}

  execute(productId: string): ResultAsync<ProductStock, ProductError> {
    return this.getProduct
      .execute(productId)
      .map((product) => ({ productId: product.id, available: product.stock }));
  }
}
