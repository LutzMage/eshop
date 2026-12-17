import {
  BadRequestException,
  Body,
  Controller,
  createParamDecorator,
  type ExecutionContext,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ErrorResponseDto, ValidationErrorResponseDto } from '../../shared/error-response.dto.js';
import { respond } from '../../shared/to-http-exception.js';
import { CreateTransaction } from '../application/create-transaction.js';
import { GetTransaction } from '../application/get-transaction.js';
import { toPublicTransaction } from '../domain/transaction.js';
import { CreateTransactionDto, TransactionDto } from './transaction.dto.js';

// A list, like ValidationPipe's messages, so this 400 matches the body's documented shape.
const keyPipe = new ParseUUIDPipe({
  version: '4',
  exceptionFactory: () => new BadRequestException(['Idempotency-Key must be a UUID v4.']),
});

/** The raw Idempotency-Key header; unlike @Headers, a custom decorator takes pipes. */
const IdempotencyKey = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<Request>().headers['idempotency-key'],
);

@ApiTags('transactions')
@Controller({ path: 'transactions', version: '1' })
export class TransactionsController {
  constructor(
    private readonly createTransaction: CreateTransaction,
    private readonly getTransaction: GetTransaction,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Place an order: reserve the stock and charge the card' })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'A UUID v4 per order; repeating it returns the same transaction',
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiCreatedResponse({ type: TransactionDto, description: 'Placed; check its status' })
  @ApiOkResponse({ type: TransactionDto, description: 'This key had already placed this order' })
  @ApiBadRequestResponse({
    type: ValidationErrorResponseDto,
    description: 'The key or a field is missing or invalid, or the body has an unknown field',
  })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'Not enough stock' })
  @ApiUnprocessableEntityResponse({
    type: ErrorResponseDto,
    description: 'Unknown product or customer, or the key was used for a different order',
  })
  @ApiServiceUnavailableResponse({ type: ErrorResponseDto, description: 'Storage unavailable' })
  async create(
    @IdempotencyKey(keyPipe) idempotencyKey: string,
    @Body() body: CreateTransactionDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { transaction, created } = await respond(
      this.createTransaction.execute({ ...body, idempotencyKey }),
    );
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return toPublicTransaction(transaction);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a transaction, settled with the payments provider if pending' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: TransactionDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'The id is not a UUID v4' })
  @ApiNotFoundResponse({ type: ErrorResponseDto, description: 'No transaction has this id' })
  @ApiServiceUnavailableResponse({ type: ErrorResponseDto, description: 'Storage unavailable' })
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return respond(this.getTransaction.execute(id).map(toPublicTransaction));
  }
}
