import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { DEPARTMENTS } from '../domain/departments.js';
import type { OrderAmounts, PublicTransaction, TransactionStatus } from '../domain/transaction.js';
import { PROVIDER_TRANSACTION_STATUSES } from '../../checkout/domain/provider-transaction.js';

const trim = Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

@ApiSchema({ name: 'ShippingAddress' })
export class ShippingAddressDto {
  @ApiProperty({ minLength: 5, maxLength: 120, example: 'Calle 10 # 43-12' })
  @trim
  @IsString()
  @Length(5, 120)
  address: string;

  @ApiPropertyOptional({ maxLength: 120, example: 'Apartamento 501' })
  @trim
  @IsOptional()
  @IsString()
  @MaxLength(120)
  addressNotes?: string;

  @ApiProperty({ minLength: 2, maxLength: 60, example: 'Medellín' })
  @trim
  @IsString()
  @Length(2, 60)
  city: string;

  @ApiProperty({ enum: DEPARTMENTS, example: 'Antioquia' })
  @trim
  @IsIn(DEPARTMENTS)
  department: string;
}

/** The trust boundary for an order: amounts are never taken from here. */
@ApiSchema({ name: 'CreateTransaction' })
export class CreateTransactionDto {
  @ApiProperty({ format: 'uuid', example: '825d58e5-e390-421c-9dc9-35c3999bcc8c' })
  @IsUUID('4')
  productId: string;

  @ApiProperty({ minimum: 1, example: 1, description: 'Checked against the stock' })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiProperty({ format: 'uuid', description: 'From POST /api/v1/customers' })
  @IsUUID('4')
  customerId: string;

  @ApiProperty({ description: "The card's token from the payments provider" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  cardToken: string;

  @ApiProperty({ description: 'End-user policy token, from GET /api/v1/checkout/settings' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  acceptanceToken: string;

  @ApiProperty({ description: 'Personal-data authorization token, from the settings' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  personalDataToken: string;

  @ApiProperty({ type: ShippingAddressDto })
  @IsObject()
  @ValidateNested()
  @Type(() => ShippingAddressDto)
  shippingAddress: ShippingAddressDto;
}

@ApiSchema({ name: 'OrderAmounts' })
export class AmountsDto implements OrderAmounts {
  @ApiProperty({ example: 16_000_000 })
  productInCents: number;

  @ApiProperty({ example: 300_000 })
  baseFeeInCents: number;

  @ApiProperty({ example: 1_200_000 })
  deliveryFeeInCents: number;

  @ApiProperty({ example: 17_500_000 })
  totalInCents: number;
}

// Response schema for Swagger only: the controller returns the domain object.
@ApiSchema({ name: 'Transaction' })
export class TransactionDto implements PublicTransaction {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'YUNO-7F3K9Q2M', description: 'The order number' })
  reference: string;

  @ApiProperty({ enum: PROVIDER_TRANSACTION_STATUSES, example: 'APPROVED' })
  status: TransactionStatus;

  @ApiProperty({ format: 'uuid' })
  productId: string;

  @ApiProperty({ minimum: 1, example: 1 })
  quantity: number;

  @ApiProperty({ format: 'uuid' })
  customerId: string;

  @ApiProperty({ enum: ['COP'], example: 'COP' })
  currency: 'COP';

  @ApiProperty({ type: AmountsDto })
  amounts: AmountsDto;

  @ApiProperty({ type: String, format: 'uuid', nullable: true, description: 'Set when APPROVED' })
  deliveryId: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt: string;
}
