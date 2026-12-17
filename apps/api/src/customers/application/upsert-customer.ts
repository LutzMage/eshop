import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import { type Customer, type CustomerDetails, normalizeEmail } from '../domain/customer.js';
import type { CustomerError } from '../domain/customer-error.js';
import { CUSTOMER_REPOSITORY, type CustomerRepository } from './customer-repository.js';

export interface UpsertedCustomer {
  readonly customer: Customer;
  /** False when a customer with this email already existed and was updated. */
  readonly created: boolean;
}

@Injectable()
export class UpsertCustomer {
  constructor(@Inject(CUSTOMER_REPOSITORY) private readonly customers: CustomerRepository) {}

  // normalize the email → find it → create or update → save. Any step can switch to the error track.
  execute(details: CustomerDetails): ResultAsync<UpsertedCustomer, CustomerError> {
    const email = normalizeEmail(details.email);
    return this.customers.findByEmail(email).andThen((existing) => {
      const customer: Customer = { ...details, id: existing?.id ?? randomUUID(), email };
      return this.customers.save(customer).map(() => ({ customer, created: !existing }));
    });
  }
}
