import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../shared/error-response.dto.js';
import { respond } from '../../shared/to-http-exception.js';
import { GetDelivery } from '../application/get-delivery.js';
import { DeliveryDto } from './delivery.dto.js';

@ApiTags('deliveries')
@Controller({ path: 'deliveries', version: '1' })
export class DeliveriesController {
  constructor(private readonly getDelivery: GetDelivery) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get the delivery of an approved order' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: DeliveryDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'The id is not a UUID v4' })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'No delivery has this id' })
  @ApiServiceUnavailableResponse({ type: ErrorResponseDto, description: 'Deliveries unavailable' })
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return respond(this.getDelivery.execute(id));
  }
}
