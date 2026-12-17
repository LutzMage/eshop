import { ApiProperty, ApiSchema } from '@nestjs/swagger';

/** The JSON shape of every error response, for Swagger. */
@ApiSchema({ name: 'Error' })
export class ErrorResponseDto {
  @ApiProperty({ example: 404 })
  statusCode: number;

  @ApiProperty({ example: 'Not Found' })
  error: string;

  @ApiProperty({ example: 'No product has the id e3bcfdaa-8a5e-4392-940b-37617202a881.' })
  message: string;
}
