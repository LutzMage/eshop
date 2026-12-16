import {
  type HttpException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import type { ProductError } from '../products/domain/product-error.js';

const logger = new Logger('HttpErrors');

export function toHttpException(error: ProductError): HttpException {
  switch (error.kind) {
    case 'not_found':
      return new NotFoundException(`No product has the id ${error.id}.`);
    case 'repository_failure':
      // The cause stays in the server log; the client only gets a generic message.
      logger.error('Product repository failed', error.cause);
      return new ServiceUnavailableException(
        'The catalog is unavailable right now. Try again in a moment.',
      );
  }
}

/** Leaves the railway: resolves with the value, or rejects with the matching HTTP exception. */
export function respond<T>(result: ResultAsync<T, ProductError>): Promise<T> {
  return result.match(
    (value) => value,
    (error) => {
      throw toHttpException(error);
    },
  );
}
