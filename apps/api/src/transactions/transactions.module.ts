import { Module } from '@nestjs/common';
import { CheckoutModule } from '../checkout/checkout.module.js';
import { CustomersModule } from '../customers/customers.module.js';
import { DeliveriesModule } from '../deliveries/deliveries.module.js';
import { ProductsModule } from '../products/products.module.js';
import { CreateTransaction } from './application/create-transaction.js';
import { GetTransaction } from './application/get-transaction.js';
import { SettleTransaction } from './application/settle-transaction.js';
import { TRANSACTION_REPOSITORY } from './application/transaction-repository.js';
import { InMemoryTransactionRepository } from './infrastructure/in-memory-transaction-repository.js';
import { TransactionsController } from './interface/transactions.controller.js';

@Module({
  imports: [ProductsModule, CustomersModule, CheckoutModule, DeliveriesModule],
  controllers: [TransactionsController],
  providers: [
    CreateTransaction,
    GetTransaction,
    SettleTransaction,
    { provide: TRANSACTION_REPOSITORY, useClass: InMemoryTransactionRepository },
  ],
})
export class TransactionsModule {}
