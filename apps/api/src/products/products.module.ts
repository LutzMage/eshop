import { Module } from '@nestjs/common';
import { GetProduct } from './application/get-product.js';
import { GetProductStock } from './application/get-product-stock.js';
import { ListProducts } from './application/list-products.js';
import { PRODUCT_REPOSITORY } from './application/product-repository.js';
import { InMemoryProductRepository } from './infrastructure/in-memory-product-repository.js';
import { PRODUCT_SEED } from './infrastructure/seed/products.js';
import { ProductsController } from './interface/products.controller.js';

@Module({
  controllers: [ProductsController],
  providers: [
    ListProducts,
    GetProduct,
    GetProductStock,
    // A factory, so every app instance starts from the seed instead of sharing one stock.
    { provide: PRODUCT_REPOSITORY, useFactory: () => new InMemoryProductRepository(PRODUCT_SEED) },
  ],
  exports: [PRODUCT_REPOSITORY],
})
export class ProductsModule {}
