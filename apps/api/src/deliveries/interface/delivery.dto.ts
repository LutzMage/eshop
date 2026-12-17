import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import type { Delivery } from '../domain/delivery.js';

// Response schema for Swagger only: the controller returns the domain object as it is.

@ApiSchema({ name: 'Delivery' })
export class DeliveryDto implements Delivery {
  @ApiProperty({ format: 'uuid', example: '0c9e8a1f-5b2d-4e6a-9f3c-7d1e2b4a6c8e' })
  id: string;

  @ApiProperty({ format: 'uuid', example: '3f2a1b4c-6d5e-4f7a-8b9c-0d1e2f3a4b5c' })
  transactionId: string;

  @ApiProperty({ format: 'uuid', example: '1b5abcae-afb2-4198-9ffd-57a3410b2338' })
  productId: string;

  @ApiProperty({ minimum: 1, example: 1 })
  quantity: number;

  @ApiProperty({ format: 'uuid', example: '6f1c2a5e-3b7d-4c8e-9a10-2b3c4d5e6f70' })
  customerId: string;

  @ApiProperty({ example: 'Calle 10 # 43-12' })
  address: string;

  @ApiProperty({ example: 'Apartamento 501', description: 'Empty when left blank' })
  addressNotes: string;

  @ApiProperty({ example: 'Medellín' })
  city: string;

  @ApiProperty({ example: 'Antioquia' })
  department: string;

  @ApiProperty({ enum: ['PREPARING'], example: 'PREPARING' })
  status: 'PREPARING';

  @ApiProperty({ format: 'date-time', example: '2026-12-17T15:04:05.000Z' })
  createdAt: string;
}
