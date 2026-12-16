import { Inject, Injectable } from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import type { Product } from '../domain/product.js';
import type { ProductError } from '../domain/product-error.js';
import { PRODUCT_REPOSITORY, type ProductRepository } from './product-repository.js';

@Injectable()
export class ListProducts {
  constructor(@Inject(PRODUCT_REPOSITORY) private readonly products: ProductRepository) {}

  execute(): ResultAsync<readonly Product[], ProductError> {
    return this.products.findAll();
  }
}
