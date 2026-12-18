import type { ResultAsync } from 'neverthrow';
import type { Customer } from '../domain/customer.js';
import type { CustomerError } from '../domain/customer-error.js';

export interface UpsertedCustomer {
  readonly customer: Customer;
  /** False when a customer with this email already existed and was updated. */
  readonly created: boolean;
}

/** Port: where customers are kept. */
export interface CustomerRepository {
  findById(id: string): ResultAsync<Customer | undefined, CustomerError>;
  /**
   * Creates the customer, or, when one already has this (normalized) email, updates its name and
   * mobile and keeps its id. Two simultaneous calls with one new email create one customer.
   */
  upsert(customer: Customer): ResultAsync<UpsertedCustomer, CustomerError>;
}

export const CUSTOMER_REPOSITORY = Symbol('CustomerRepository');
