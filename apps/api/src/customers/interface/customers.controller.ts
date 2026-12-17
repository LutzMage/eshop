import { Body, Controller, HttpStatus, Post, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ErrorResponseDto, ValidationErrorResponseDto } from '../../shared/error-response.dto.js';
import { respond } from '../../shared/to-http-exception.js';
import { UpsertCustomer } from '../application/upsert-customer.js';
import { CreateCustomerDto, CustomerDto } from './customer.dto.js';

@ApiTags('customers')
@Controller({ path: 'customers', version: '1' })
export class CustomersController {
  constructor(private readonly upsertCustomer: UpsertCustomer) {}

  @Post()
  @ApiOperation({ summary: 'Save who is buying: creates the customer, or updates it by email' })
  @ApiCreatedResponse({ type: CustomerDto, description: 'A new customer' })
  @ApiOkResponse({
    type: CustomerDto,
    description: 'The email already existed: same id, name and mobile updated',
  })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description: 'A field is missing or invalid, or the body has an unknown field',
  })
  @ApiServiceUnavailableResponse({ type: ErrorResponseDto, description: 'Customers unavailable' })
  async upsert(@Body() body: CreateCustomerDto, @Res({ passthrough: true }) res: Response) {
    const { customer, created } = await respond(this.upsertCustomer.execute(body));
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return customer;
  }
}
