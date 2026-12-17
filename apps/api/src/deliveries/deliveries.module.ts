import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { documentClient } from '../shared/dynamodb-client.js';
import { DELIVERY_REPOSITORY } from './application/delivery-repository.js';
import { GetDelivery } from './application/get-delivery.js';
import { DynamoDbDeliveryRepository } from './infrastructure/dynamodb-delivery-repository.js';
import { InMemoryDeliveryRepository } from './infrastructure/in-memory-delivery-repository.js';
import { DeliveriesController } from './interface/deliveries.controller.js';

@Module({
  controllers: [DeliveriesController],
  providers: [
    GetDelivery,
    {
      provide: DELIVERY_REPOSITORY,
      inject: [APP_CONFIG],
      useFactory: ({ dynamodb }: AppConfig) =>
        dynamodb
          ? new DynamoDbDeliveryRepository(documentClient(dynamodb), dynamodb.tables.deliveries)
          : new InMemoryDeliveryRepository(),
    },
  ],
  exports: [DELIVERY_REPOSITORY],
})
export class DeliveriesModule {}
