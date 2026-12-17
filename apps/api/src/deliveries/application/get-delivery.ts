import { Inject, Injectable } from '@nestjs/common';
import { err, ok, type ResultAsync } from 'neverthrow';
import type { Delivery } from '../domain/delivery.js';
import { DeliveryError } from '../domain/delivery-error.js';
import { DELIVERY_REPOSITORY, type DeliveryRepository } from './delivery-repository.js';

@Injectable()
export class GetDelivery {
  constructor(@Inject(DELIVERY_REPOSITORY) private readonly deliveries: DeliveryRepository) {}

  // find → ensure it exists.
  execute(id: string): ResultAsync<Delivery, DeliveryError> {
    return this.deliveries
      .findById(id)
      .andThen((delivery) => (delivery ? ok(delivery) : err(DeliveryError.notFound(id))));
  }
}
