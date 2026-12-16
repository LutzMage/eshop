import { Inject, Injectable } from '@nestjs/common';
import { err, ok, type ResultAsync } from 'neverthrow';
import type { Product } from '../domain/product.js';
import { ProductError } from '../domain/product-error.js';
import { PRODUCT_REPOSITORY, type ProductRepository } from './product-repository.js';

@Injectable()
export class GetProduct {
  constructor(@Inject(PRODUCT_REPOSITORY) private readonly products: ProductRepository) {}

  // find → ensure it exists. Any step can switch to the error track.
  execute(id: string): ResultAsync<Product, ProductError> {
    return this.products
      .findById(id)
      .andThen((product) => (product ? ok(product) : err(ProductError.notFound(id))));
  }
}
