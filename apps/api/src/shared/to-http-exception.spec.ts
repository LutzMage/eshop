import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { ProductError } from '../products/domain/product-error.js';
import { toHttpException } from './to-http-exception.js';

describe('toHttpException', () => {
  it('maps not_found to 404 with the id', () => {
    const exception = toHttpException(ProductError.notFound('some-id'));
    expect(exception.getStatus()).toBe(404);
    expect(exception.getResponse()).toEqual({
      statusCode: 404,
      error: 'Not Found',
      message: 'No product has the id some-id.',
    });
  });

  it('maps repository_failure to 503, logs the cause and keeps it out of the response', () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const cause = new Error('table unreachable');

    const exception = toHttpException(ProductError.repositoryFailure(cause));

    expect(exception.getStatus()).toBe(503);
    expect(JSON.stringify(exception.getResponse())).not.toContain('table unreachable');
    expect(log).toHaveBeenCalledWith('Product repository failed', cause);
    log.mockRestore();
  });
});
