import { okAsync, type ResultAsync } from 'neverthrow';
import type { CustomerRepository, UpsertedCustomer } from '../application/customer-repository.js';
import type { Customer } from '../domain/customer.js';
import type { CustomerError } from '../domain/customer-error.js';

// shortcut: customers vanish on restart; in AWS the DynamoDB adapters keep them.
export class InMemoryCustomerRepository implements CustomerRepository {
  private readonly idByEmail = new Map<string, string>();
  private readonly byId = new Map<string, Customer>();

  findById(id: string): ResultAsync<Customer | undefined, CustomerError> {
    return okAsync(this.byId.get(id));
  }

  // Check and write in one synchronous step, so one email can't become two customers.
  upsert(customer: Customer): ResultAsync<UpsertedCustomer, CustomerError> {
    const existingId = this.idByEmail.get(customer.email);
    const stored = { ...customer, id: existingId ?? customer.id };
    this.idByEmail.set(stored.email, stored.id);
    this.byId.set(stored.id, stored);
    return okAsync({ customer: stored, created: existingId === undefined });
  }
}
