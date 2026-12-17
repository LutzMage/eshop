import { ok } from 'neverthrow';
import type { DeliveryRepository } from '../../src/deliveries/application/delivery-repository.js';
import { DELIVERY } from '../fixtures.js';

/** What every DeliveryRepository must do, whatever stores it. */
export function deliveryRepositoryContract(name: string, make: () => Promise<DeliveryRepository>) {
  describe(`${name} (DeliveryRepository contract)`, () => {
    it('finds a saved delivery by id', async () => {
      const repository = await make();
      await repository.save(DELIVERY);
      expect(await repository.findById(DELIVERY.id)).toEqual(ok(DELIVERY));
    });

    it('returns undefined for an unknown id', async () => {
      expect(await (await make()).findById(DELIVERY.id)).toEqual(ok(undefined));
    });
  });
}
