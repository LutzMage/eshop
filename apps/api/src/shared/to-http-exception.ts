import {
  BadGatewayException,
  type HttpException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import type { CheckoutError } from '../checkout/domain/checkout-error.js';
import type { CustomerError } from '../customers/domain/customer-error.js';
import type { ProductError } from '../products/domain/product-error.js';

/** Every module's domain errors. One mapper turns them all into HTTP. */
export type DomainError = ProductError | CheckoutError | CustomerError;

const logger = new Logger('HttpErrors');

export function toHttpException(error: DomainError): HttpException {
  // Causes stay in the server log; the client only gets a generic message.
  switch (error.kind) {
    case 'not_found':
      return new NotFoundException(`No product has the id ${error.id}.`);
    case 'repository_failure':
      logger.error('Product repository failed', error.cause);
      return new ServiceUnavailableException(
        'The catalog is unavailable right now. Try again in a moment.',
      );
    case 'provider_unavailable':
      logger.error('Payments provider failed', error.cause);
      return new ServiceUnavailableException(
        'The payments provider is not responding. Try again in a moment.',
      );
    case 'charge_refused':
      logger.error('Payments provider refused a charge', error.cause);
      return new BadGatewayException('The payments provider refused the payment.');
    case 'customers_unavailable':
      logger.error('Customer repository failed', error.cause);
      return new ServiceUnavailableException(
        'Your details could not be saved right now. Try again in a moment.',
      );
  }
}

/** Leaves the railway: resolves with the value, or rejects with the matching HTTP exception. */
export function respond<T>(result: ResultAsync<T, DomainError>): Promise<T> {
  return result.match(
    (value) => value,
    (error) => {
      throw toHttpException(error);
    },
  );
}
