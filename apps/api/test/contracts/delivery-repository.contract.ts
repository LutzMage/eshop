import { ok } from 'neverthrow';
import type { DeliveryRepository } from '../../src/deliveries/application/delivery-repository.js';
import type { Delivery } from '../../src/deliveries/domain/delivery.js';
import { DELIVERY } from '../fixtures.js';

/** What every DeliveryRepository must do, whatever stores it. Deliveries are written by settling. */
export function deliveryRepositoryContract(
  name: string,
  make: (deliveries: readonly Delivery[]) => Promise<DeliveryRepository>,
) {
  describe(`${name} (DeliveryRepository contract)`, () => {
    it('finds a stored delivery by id', async () => {
      expect(await (await make([DELIVERY])).findById(DELIVERY.id)).toEqual(ok(DELIVERY));
    });

    it('returns undefined for an unknown id', async () => {
      expect(await (await make([])).findById(DELIVERY.id)).toEqual(ok(undefined));
    });
  });
}
