import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { documentClient } from '../shared/dynamodb-client.js';
import { GetProduct } from './application/get-product.js';
import { GetProductStock } from './application/get-product-stock.js';
import { ListProducts } from './application/list-products.js';
import { PRODUCT_REPOSITORY } from './application/product-repository.js';
import { DynamoDbProductRepository } from './infrastructure/dynamodb-product-repository.js';
import { InMemoryProductRepository } from './infrastructure/in-memory-product-repository.js';
import { PRODUCT_SEED } from './infrastructure/seed/products.js';
import { ProductsController } from './interface/products.controller.js';

@Module({
  controllers: [ProductsController],
  providers: [
    ListProducts,
    GetProduct,
    GetProductStock,
    {
      provide: PRODUCT_REPOSITORY,
      inject: [APP_CONFIG],
      // In memory, each app instance starts from its own copy of the seed.
      useFactory: ({ dynamodb }: AppConfig) =>
        dynamodb
          ? new DynamoDbProductRepository(documentClient(dynamodb), dynamodb.tables.products)
          : new InMemoryProductRepository(PRODUCT_SEED),
    },
  ],
  exports: [PRODUCT_REPOSITORY],
})
export class ProductsModule {}
