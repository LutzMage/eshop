import { err, errAsync, ok, okAsync } from 'neverthrow';
import { customerRepositoryContract } from '../../../test/contracts/customer-repository.contract.js';
import { CustomerError } from '../domain/customer-error.js';
import { InMemoryCustomerRepository } from '../infrastructure/in-memory-customer-repository.js';
import type { CustomerRepository } from './customer-repository.js';
import { UpsertCustomer } from './upsert-customer.js';

const ana = { fullName: 'Ana María Rojas', email: 'ana.rojas@example.com', phone: '3001234567' };
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('UpsertCustomer', () => {
  it('creates a customer with a new id when the email is new', async () => {
    const result = await new UpsertCustomer(new InMemoryCustomerRepository()).execute(ana);

    const { customer, created } = result._unsafeUnwrap();
    expect(created).toBe(true);
    expect(customer).toEqual({ id: expect.stringMatching(uuidV4), ...ana });
  });

  it('updates name and mobile, keeping the id, when the email exists in any case', async () => {
    const upsert = new UpsertCustomer(new InMemoryCustomerRepository());
    const first = (await upsert.execute(ana))._unsafeUnwrap().customer;

    const again = await upsert.execute({
      fullName: 'Ana Rojas',
      email: '  Ana.Rojas@EXAMPLE.com ',
      phone: '3109876543',
    });

    expect(again).toEqual(
      ok({
        customer: {
          id: first.id,
          fullName: 'Ana Rojas',
          email: 'ana.rojas@example.com',
          phone: '3109876543',
        },
        created: false,
      }),
    );
  });

  it('passes a repository failure along', async () => {
    const failure = CustomerError.unavailable(new Error('table unreachable'));
    const broken: CustomerRepository = {
      findById: () => okAsync(undefined),
      upsert: () => errAsync(failure),
    };

    expect(await new UpsertCustomer(broken).execute(ana)).toEqual(err(failure));
  });
});

customerRepositoryContract(
  'InMemoryCustomerRepository',
  async () => new InMemoryCustomerRepository(),
);
