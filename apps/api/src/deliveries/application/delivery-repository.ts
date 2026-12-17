import type { ResultAsync } from 'neverthrow';
import type { Delivery } from '../domain/delivery.js';
import type { DeliveryError } from '../domain/delivery-error.js';

/** Port: where deliveries are kept. The in-memory adapter now, DynamoDB in spec 004. */
export interface DeliveryRepository {
  findById(id: string): ResultAsync<Delivery | undefined, DeliveryError>;
  save(delivery: Delivery): ResultAsync<void, DeliveryError>;
}

export const DELIVERY_REPOSITORY = Symbol('DeliveryRepository');
