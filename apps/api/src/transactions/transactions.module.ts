import { Module } from '@nestjs/common';
import { CheckoutModule } from '../checkout/checkout.module.js';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { CustomersModule } from '../customers/customers.module.js';
import { DELIVERY_REPOSITORY } from '../deliveries/application/delivery-repository.js';
import { DeliveriesModule } from '../deliveries/deliveries.module.js';
import type { InMemoryDeliveryRepository } from '../deliveries/infrastructure/in-memory-delivery-repository.js';
import { PRODUCT_REPOSITORY } from '../products/application/product-repository.js';
import type { InMemoryProductRepository } from '../products/infrastructure/in-memory-product-repository.js';
import { ProductsModule } from '../products/products.module.js';
import { documentClient } from '../shared/dynamodb-client.js';
import { CreateTransaction } from './application/create-transaction.js';
import { GetTransaction } from './application/get-transaction.js';
import { SettleTransaction } from './application/settle-transaction.js';
import { TRANSACTION_REPOSITORY } from './application/transaction-repository.js';
import { DynamoDbTransactionRepository } from './infrastructure/dynamodb-transaction-repository.js';
import { InMemoryTransactionRepository } from './infrastructure/in-memory-transaction-repository.js';
import { TransactionsController } from './interface/transactions.controller.js';

@Module({
  imports: [ProductsModule, CustomersModule, CheckoutModule, DeliveriesModule],
  controllers: [TransactionsController],
  providers: [
    CreateTransaction,
    GetTransaction,
    SettleTransaction,
    {
      provide: TRANSACTION_REPOSITORY,
      inject: [APP_CONFIG, PRODUCT_REPOSITORY, DELIVERY_REPOSITORY],
      // Without DynamoDB, the product and delivery repositories are the in-memory ones, and
      // orders must write to those same stores.
      useFactory: (
        { dynamodb }: AppConfig,
        products: InMemoryProductRepository,
        deliveries: InMemoryDeliveryRepository,
      ) =>
        dynamodb
          ? new DynamoDbTransactionRepository(documentClient(dynamodb), dynamodb.tables)
          : new InMemoryTransactionRepository(products, deliveries),
    },
  ],
})
export class TransactionsModule {}
