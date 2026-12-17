import { okAsync, type ResultAsync } from 'neverthrow';
import type { DeliveryRepository } from '../application/delivery-repository.js';
import type { Delivery } from '../domain/delivery.js';
import type { DeliveryError } from '../domain/delivery-error.js';

// shortcut: deliveries vanish on restart; spec 004 moves them to DynamoDB.
export class InMemoryDeliveryRepository implements DeliveryRepository {
  private readonly byId = new Map<string, Delivery>();

  findById(id: string): ResultAsync<Delivery | undefined, DeliveryError> {
    return okAsync(this.byId.get(id));
  }

  save(delivery: Delivery): ResultAsync<void, DeliveryError> {
    this.byId.set(delivery.id, delivery);
    return okAsync(undefined);
  }
}
