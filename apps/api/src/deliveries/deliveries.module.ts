import { Module } from '@nestjs/common';
import { DELIVERY_REPOSITORY } from './application/delivery-repository.js';
import { GetDelivery } from './application/get-delivery.js';
import { InMemoryDeliveryRepository } from './infrastructure/in-memory-delivery-repository.js';
import { DeliveriesController } from './interface/deliveries.controller.js';

@Module({
  controllers: [DeliveriesController],
  providers: [GetDelivery, { provide: DELIVERY_REPOSITORY, useClass: InMemoryDeliveryRepository }],
  exports: [DELIVERY_REPOSITORY],
})
export class DeliveriesModule {}
