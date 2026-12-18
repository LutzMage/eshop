import type { ResultAsync } from 'neverthrow';
import type { Delivery } from '../domain/delivery.js';
import type { DeliveryError } from '../domain/delivery-error.js';

/** Port: where deliveries are read. They're written only when a transaction settles. */
export interface DeliveryRepository {
  findById(id: string): ResultAsync<Delivery | undefined, DeliveryError>;
}

export const DELIVERY_REPOSITORY = Symbol('DeliveryRepository');
