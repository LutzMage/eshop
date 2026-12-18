import { ok } from 'neverthrow';
import type { CustomerRepository } from '../../src/customers/application/customer-repository.js';

const ana = {
  id: '6f1c2a5e-3b7d-4c8e-9a10-2b3c4d5e6f70',
  fullName: 'Ana María Rojas',
  email: 'ana.rojas@example.com',
  phone: '3001234567',
};
const otherId = '0d7e6b5a-4c3b-4a2d-9e1f-8a7b6c5d4e3f';

/** What every CustomerRepository must do, whatever stores it. */
export function customerRepositoryContract(name: string, make: () => Promise<CustomerRepository>) {
  describe(`${name} (CustomerRepository contract)`, () => {
    it('creates a customer with the given id when the email is new', async () => {
      const repository = await make();

      expect(await repository.upsert(ana)).toEqual(ok({ customer: ana, created: true }));
      expect(await repository.findById(ana.id)).toEqual(ok(ana));
    });

    it('updates name and mobile for a known email, keeping the first id', async () => {
      const repository = await make();
      await repository.upsert(ana);
      const updated = { ...ana, fullName: 'Ana Rojas', phone: '3109876543' };

      expect(await repository.upsert({ ...updated, id: otherId })).toEqual(
        ok({ customer: updated, created: false }),
      );
      expect(await repository.findById(ana.id)).toEqual(ok(updated));
      expect(await repository.findById(otherId)).toEqual(ok(undefined));
    });

    it('creates one customer when two requests bring the same new email at once', async () => {
      const repository = await make();

      const [first, second] = await Promise.all([
        repository.upsert(ana),
        repository.upsert({ ...ana, id: otherId }),
      ]);

      const results = [first._unsafeUnwrap(), second._unsafeUnwrap()];
      expect(results.filter((result) => result.created)).toHaveLength(1);
      expect(results[0].customer.id).toBe(results[1].customer.id);
    });

    it('returns undefined for an unknown id', async () => {
      expect(await (await make()).findById(otherId)).toEqual(ok(undefined));
    });
  });
}
