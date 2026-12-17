import type { ResultAsync } from 'neverthrow';
import type { Customer } from '../domain/customer.js';
import type { CustomerError } from '../domain/customer-error.js';

/** Port: where customers are kept. The in-memory adapter now, DynamoDB in spec 004. */
export interface CustomerRepository {
  findById(id: string): ResultAsync<Customer | undefined, CustomerError>;
  findByEmail(email: string): ResultAsync<Customer | undefined, CustomerError>;
  save(customer: Customer): ResultAsync<void, CustomerError>;
}

export const CUSTOMER_REPOSITORY = Symbol('CustomerRepository');
