import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import { type CustomerDetails, normalizeEmail } from '../domain/customer.js';
import type { CustomerError } from '../domain/customer-error.js';
import {
  CUSTOMER_REPOSITORY,
  type CustomerRepository,
  type UpsertedCustomer,
} from './customer-repository.js';

@Injectable()
export class UpsertCustomer {
  constructor(@Inject(CUSTOMER_REPOSITORY) private readonly customers: CustomerRepository) {}

  // normalize the email → create, or update the one that has it. The id is only used if it's new.
  execute(details: CustomerDetails): ResultAsync<UpsertedCustomer, CustomerError> {
    return this.customers.upsert({
      ...details,
      id: randomUUID(),
      email: normalizeEmail(details.email),
    });
  }
}
