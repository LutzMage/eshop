import { Module } from '@nestjs/common';
import { CUSTOMER_REPOSITORY } from './application/customer-repository.js';
import { UpsertCustomer } from './application/upsert-customer.js';
import { InMemoryCustomerRepository } from './infrastructure/in-memory-customer-repository.js';
import { CustomersController } from './interface/customers.controller.js';

@Module({
  controllers: [CustomersController],
  providers: [
    UpsertCustomer,
    { provide: CUSTOMER_REPOSITORY, useClass: InMemoryCustomerRepository },
  ],
  exports: [CUSTOMER_REPOSITORY],
})
export class CustomersModule {}
