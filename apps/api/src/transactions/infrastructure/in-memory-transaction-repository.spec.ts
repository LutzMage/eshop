import { ok } from 'neverthrow';
import { TRANSACTION } from '../../../test/fixtures.js';
import { InMemoryTransactionRepository } from './in-memory-transaction-repository.js';

describe('InMemoryTransactionRepository', () => {
  it('finds a saved transaction by id and by idempotency key', async () => {
    const repository = new InMemoryTransactionRepository();
    await repository.save(TRANSACTION);

    expect(await repository.findById(TRANSACTION.id)).toEqual(ok(TRANSACTION));
    expect(await repository.findByIdempotencyKey(TRANSACTION.idempotencyKey)).toEqual(
      ok(TRANSACTION),
    );
    expect(await repository.findById('unknown')).toEqual(ok(undefined));
    expect(await repository.findByIdempotencyKey('unknown')).toEqual(ok(undefined));
  });

  it('settles a PENDING transaction once; later settles change nothing', async () => {
    const repository = new InMemoryTransactionRepository();
    await repository.save(TRANSACTION);

    const first = (await repository.settle(TRANSACTION.id, 'APPROVED', 'd1'))._unsafeUnwrap();
    const second = await repository.settle(TRANSACTION.id, 'DECLINED', null);

    expect(first).toMatchObject({ status: 'APPROVED', deliveryId: 'd1' });
    expect(second).toEqual(ok(undefined));
    expect((await repository.findById(TRANSACTION.id))._unsafeUnwrap()?.status).toBe('APPROVED');
  });

  it('records the provider id without touching the status', async () => {
    const repository = new InMemoryTransactionRepository();
    await repository.save(TRANSACTION);
    await repository.settle(TRANSACTION.id, 'DECLINED', null);

    const updated = (
      await repository.setProviderTransactionId(TRANSACTION.id, 'p1')
    )._unsafeUnwrap();

    expect(updated).toMatchObject({ status: 'DECLINED', providerTransactionId: 'p1' });
  });

  it('answers undefined for an unknown id', async () => {
    const repository = new InMemoryTransactionRepository();
    expect(await repository.settle('unknown', 'ERROR', null)).toEqual(ok(undefined));
    expect(await repository.setProviderTransactionId('unknown', 'p1')).toEqual(ok(undefined));
  });
});
