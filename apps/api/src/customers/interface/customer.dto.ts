import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';
import type { Customer, CustomerDetails } from '../domain/customer.js';

const trim = Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** The trust boundary: the web app checks the same rules, but only this check counts. */
@ApiSchema({ name: 'CreateCustomer' })
export class CreateCustomerDto implements CustomerDetails {
  @ApiProperty({ minLength: 3, maxLength: 80, example: 'Ana María Rojas' })
  @trim
  @IsString()
  @Length(3, 80)
  fullName: string;

  @ApiProperty({
    format: 'email',
    maxLength: 254,
    example: 'ana.rojas@example.com',
    description: 'Identifies the customer; compared without case',
  })
  @trim
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({
    pattern: '^3\\d{9}$',
    example: '3001234567',
    description: 'Colombian mobile: 10 digits starting with 3, no spaces',
  })
  @IsString()
  @Matches(/^3\d{9}$/, { message: 'phone must be a Colombian mobile: 10 digits starting with 3' })
  phone: string;
}

@ApiSchema({ name: 'Customer' })
export class CustomerDto implements Customer {
  @ApiProperty({ format: 'uuid', example: '6f1c2a5e-3b7d-4c8e-9a10-2b3c4d5e6f70' })
  id: string;

  @ApiProperty({ example: 'Ana María Rojas' })
  fullName: string;

  @ApiProperty({ format: 'email', example: 'ana.rojas@example.com', description: 'Lowercased' })
  email: string;

  @ApiProperty({ example: '3001234567' })
  phone: string;
}
