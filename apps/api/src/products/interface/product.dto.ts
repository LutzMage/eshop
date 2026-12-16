import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import type { Product, ProductStock } from '../domain/product.js';

// Response schemas for Swagger only: controllers return domain objects as they are.

@ApiSchema({ name: 'Product' })
export class ProductDto implements Product {
  @ApiProperty({ format: 'uuid', example: 'e3bcfdaa-8a5e-4392-940b-37617202a881' })
  id: string;

  @ApiProperty({ example: 'moon-mug', description: 'Unique kebab-case name; also names the image' })
  slug: string;

  @ApiProperty({ example: 'Moon mug' })
  name: string;

  @ApiProperty({ example: 'Thrown by hand and glazed under a full moon.' })
  description: string;

  @ApiProperty({ example: 4_800_000, description: 'Integer COP cents: 4800000 is $ 48.000' })
  priceInCents: number;

  @ApiProperty({ enum: ['COP'], example: 'COP' })
  currency: 'COP';

  @ApiProperty({ minimum: 0, example: 7, description: 'Units available' })
  stock: number;
}

@ApiSchema({ name: 'ProductStock' })
export class ProductStockDto implements ProductStock {
  @ApiProperty({ format: 'uuid', example: 'e3bcfdaa-8a5e-4392-940b-37617202a881' })
  productId: string;

  @ApiProperty({ minimum: 0, example: 7 })
  available: number;
}

@ApiSchema({ name: 'Error' })
export class ErrorResponseDto {
  @ApiProperty({ example: 404 })
  statusCode: number;

  @ApiProperty({ example: 'Not Found' })
  error: string;

  @ApiProperty({ example: 'No product has the id e3bcfdaa-8a5e-4392-940b-37617202a881.' })
  message: string;
}
