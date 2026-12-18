import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { documentClient } from '../shared/dynamodb-client.js';
import { CUSTOMER_REPOSITORY } from './application/customer-repository.js';
import { UpsertCustomer } from './application/upsert-customer.js';
import { DynamoDbCustomerRepository } from './infrastructure/dynamodb-customer-repository.js';
import { InMemoryCustomerRepository } from './infrastructure/in-memory-customer-repository.js';
import { CustomersController } from './interface/customers.controller.js';

@Module({
  controllers: [CustomersController],
  providers: [
    UpsertCustomer,
    {
      provide: CUSTOMER_REPOSITORY,
      inject: [APP_CONFIG],
      useFactory: ({ dynamodb }: AppConfig) =>
        dynamodb
          ? new DynamoDbCustomerRepository(documentClient(dynamodb), dynamodb.tables.customers)
          : new InMemoryCustomerRepository(),
    },
  ],
  exports: [CUSTOMER_REPOSITORY],
})
export class CustomersModule {}
