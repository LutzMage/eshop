import { type DynamicModule, Module } from '@nestjs/common';
import { CheckoutModule } from './checkout/checkout.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { type AppConfig, ConfigModule } from './config.js';
import { DeliveriesModule } from './deliveries/deliveries.module.js';
import { ProductsModule } from './products/products.module.js';
import { TransactionsModule } from './transactions/transactions.module.js';

/** The config comes in from outside: `main.ts` loads it from the env, tests pass their own. */
@Module({})
export class AppModule {
  static register(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.register(config),
        ProductsModule,
        CheckoutModule,
        CustomersModule,
        DeliveriesModule,
        TransactionsModule,
      ],
    };
  }
}
