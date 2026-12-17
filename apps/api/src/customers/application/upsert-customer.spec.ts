import { err, errAsync, ok, okAsync } from 'neverthrow';
import type { Customer } from '../domain/customer.js';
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

  it('passes a repository failure along, whether finding or saving', async () => {
    const failure = CustomerError.unavailable(new Error('table unreachable'));
    const cantFind: CustomerRepository = {
      findById: () => okAsync(undefined),
      findByEmail: () => errAsync(failure),
      save: () => okAsync(undefined),
    };
    const cantSave: CustomerRepository = {
      findById: () => okAsync(undefined),
      findByEmail: () => okAsync(undefined),
      save: () => errAsync(failure),
    };

    expect(await new UpsertCustomer(cantFind).execute(ana)).toEqual(err(failure));
    expect(await new UpsertCustomer(cantSave).execute(ana)).toEqual(err(failure));
  });
});

describe('InMemoryCustomerRepository', () => {
  it('finds a saved customer by email, and nothing for an unknown one', async () => {
    const repository = new InMemoryCustomerRepository();
    const customer: Customer = { id: 'c1', ...ana };

    expect(await repository.save(customer)).toEqual(ok(undefined));
    expect(await repository.findByEmail(ana.email)).toEqual(ok(customer));
    expect(await repository.findByEmail('nobody@example.com')).toEqual(ok(undefined));
  });

  it('finds a customer by id, also after an update, and nothing for an unknown id', async () => {
    const repository = new InMemoryCustomerRepository();
    await repository.save({ id: 'c1', ...ana });
    await repository.save({ id: 'c1', ...ana, phone: '3109876543' });

    expect(await repository.findById('c1')).toEqual(ok({ id: 'c1', ...ana, phone: '3109876543' }));
    expect(await repository.findById('c2')).toEqual(ok(undefined));
  });
});
