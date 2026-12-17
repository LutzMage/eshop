import { err, errAsync, ok, okAsync } from 'neverthrow';
import { DELIVERY as delivery } from '../../../test/fixtures.js';
import { DeliveryError } from '../domain/delivery-error.js';
import { InMemoryDeliveryRepository } from '../infrastructure/in-memory-delivery-repository.js';
import { GetDelivery } from './get-delivery.js';

describe('GetDelivery', () => {
  it('returns the delivery', async () => {
    const repository = new InMemoryDeliveryRepository();
    await repository.save(delivery);

    expect(await new GetDelivery(repository).execute(delivery.id)).toEqual(ok(delivery));
  });

  it('fails with delivery_not_found for an unknown id', async () => {
    expect(await new GetDelivery(new InMemoryDeliveryRepository()).execute('unknown')).toEqual(
      err(DeliveryError.notFound('unknown')),
    );
  });

  it('passes a repository failure along', async () => {
    const failure = DeliveryError.unavailable(new Error('table unreachable'));
    const broken = { findById: () => errAsync(failure), save: () => okAsync(undefined) };

    expect(await new GetDelivery(broken).execute(delivery.id)).toEqual(err(failure));
  });
});

describe('InMemoryDeliveryRepository', () => {
  it('saves a delivery and finds it by id', async () => {
    const repository = new InMemoryDeliveryRepository();

    expect(await repository.save(delivery)).toEqual(ok(undefined));
    expect(await repository.findById(delivery.id)).toEqual(ok(delivery));
    expect(await repository.findById('unknown')).toEqual(ok(undefined));
  });
});
