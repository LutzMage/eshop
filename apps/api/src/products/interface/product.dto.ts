import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import type { Product, ProductStock } from '../domain/product.js';

// Response schemas for Swagger only: controllers return domain objects as they are.

@ApiSchema({ name: 'Product' })
export class ProductDto implements Product {
  @ApiProperty({ format: 'uuid', example: '1b5abcae-afb2-4198-9ffd-57a3410b2338' })
  id: string;

  @ApiProperty({
    example: 'jimin-bts',
    description: 'Unique kebab-case name; also names the image',
  })
  slug: string;

  @ApiProperty({ example: 'Jimin BTS' })
  name: string;

  @ApiProperty({ example: 'Amigurumi Jimin 13 CM. Hecho con hilo de algodón' })
  description: string;

  @ApiProperty({ example: 13_000_000, description: 'Integer COP cents: 13000000 is $ 130.000' })
  priceInCents: number;

  @ApiProperty({ enum: ['COP'], example: 'COP' })
  currency: 'COP';

  @ApiProperty({ minimum: 0, example: 3, description: 'Units available' })
  stock: number;
}

@ApiSchema({ name: 'ProductStock' })
export class ProductStockDto implements ProductStock {
  @ApiProperty({ format: 'uuid', example: '1b5abcae-afb2-4198-9ffd-57a3410b2338' })
  productId: string;

  @ApiProperty({ minimum: 0, example: 3 })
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
