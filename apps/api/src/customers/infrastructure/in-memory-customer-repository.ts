import { okAsync, type ResultAsync } from 'neverthrow';
import type { CustomerRepository } from '../application/customer-repository.js';
import type { Customer } from '../domain/customer.js';
import type { CustomerError } from '../domain/customer-error.js';

// shortcut: customers vanish on restart, and two simultaneous first saves of one email can both
// create; spec 004's DynamoDB adapter keys on email with a conditional write.
export class InMemoryCustomerRepository implements CustomerRepository {
  private readonly byEmail = new Map<string, Customer>();
  private readonly byId = new Map<string, Customer>();

  findById(id: string): ResultAsync<Customer | undefined, CustomerError> {
    return okAsync(this.byId.get(id));
  }

  findByEmail(email: string): ResultAsync<Customer | undefined, CustomerError> {
    return okAsync(this.byEmail.get(email));
  }

  save(customer: Customer): ResultAsync<void, CustomerError> {
    this.byEmail.set(customer.email, customer);
    this.byId.set(customer.id, customer);
    return okAsync(undefined);
  }
}
