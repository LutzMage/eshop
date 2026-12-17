import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { CheckoutError } from '../checkout/domain/checkout-error.js';
import { CustomerError } from '../customers/domain/customer-error.js';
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

  it('maps provider_unavailable to 503, logs the cause and keeps it out of the response', () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const cause = new Error('connect ECONNREFUSED provider.test');

    const exception = toHttpException(CheckoutError.providerUnavailable(cause));

    expect(exception.getStatus()).toBe(503);
    expect(exception.getResponse()).toEqual({
      statusCode: 503,
      error: 'Service Unavailable',
      message: 'The payments provider is not responding. Try again in a moment.',
    });
    expect(log).toHaveBeenCalledWith('Payments provider failed', cause);
    log.mockRestore();
  });

  it('maps charge_refused to 502, logs the cause and keeps it out of the response', () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const cause = new Error('The provider refused the charge: 422 INPUT_VALIDATION_ERROR');

    const exception = toHttpException(CheckoutError.chargeRefused(cause));

    expect(exception.getStatus()).toBe(502);
    expect(exception.getResponse()).toEqual({
      statusCode: 502,
      error: 'Bad Gateway',
      message: 'The payments provider refused the payment.',
    });
    expect(log).toHaveBeenCalledWith('Payments provider refused a charge', cause);
    log.mockRestore();
  });

  it('maps customers_unavailable to 503, logs the cause and keeps it out of the response', () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const cause = new Error('table unreachable');

    const exception = toHttpException(CustomerError.unavailable(cause));

    expect(exception.getStatus()).toBe(503);
    expect(exception.getResponse()).toEqual({
      statusCode: 503,
      error: 'Service Unavailable',
      message: 'Your details could not be saved right now. Try again in a moment.',
    });
    expect(log).toHaveBeenCalledWith('Customer repository failed', cause);
    log.mockRestore();
  });
});
