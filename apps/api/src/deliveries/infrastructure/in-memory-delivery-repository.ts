import { okAsync, type ResultAsync } from 'neverthrow';
import type { DeliveryRepository } from '../application/delivery-repository.js';
import type { Delivery } from '../domain/delivery.js';
import type { DeliveryError } from '../domain/delivery-error.js';

// shortcut: deliveries vanish on restart; in AWS the DynamoDB adapters keep them.
export class InMemoryDeliveryRepository implements DeliveryRepository {
  private readonly byId = new Map<string, Delivery>();

  findById(id: string): ResultAsync<Delivery | undefined, DeliveryError> {
    return okAsync(this.byId.get(id));
  }

  /** Not part of the port: the in-memory transaction repository stores deliveries as it settles. */
  add(delivery: Delivery): void {
    this.byId.set(delivery.id, delivery);
  }
}
