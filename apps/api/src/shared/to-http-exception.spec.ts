import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { CheckoutError } from '../checkout/domain/checkout-error.js';
import { CustomerError } from '../customers/domain/customer-error.js';
import { DeliveryError } from '../deliveries/domain/delivery-error.js';
import { TransactionError } from '../transactions/domain/transaction-error.js';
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

  it('maps insufficient_stock to 409', () => {
    const exception = toHttpException(ProductError.insufficientStock('some-id', 1));
    expect(exception.getStatus()).toBe(409);
    expect(exception.getResponse()).toEqual({
      statusCode: 409,
      error: 'Conflict',
      message: "There aren't enough units of this product left.",
    });
  });

  it.each([
    [TransactionError.unknownProduct('p1'), 422, 'No product has the id p1.'],
    [TransactionError.unknownCustomer('c1'), 422, 'No customer has the id c1.'],
    [
      TransactionError.idempotencyConflict(),
      422,
      'This Idempotency-Key was already used for a different order.',
    ],
    [TransactionError.notFound('t1'), 404, 'No transaction has the id t1.'],
  ])('maps %o to its status and message', (error, status, message) => {
    const exception = toHttpException(error);
    expect(exception.getStatus()).toBe(status);
    expect(exception.getResponse()).toMatchObject({ statusCode: status, message });
  });

  it('maps transactions_unavailable to 503, logs the cause and keeps it out of the response', () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const cause = new Error('table unreachable');

    const exception = toHttpException(TransactionError.unavailable(cause));

    expect(exception.getStatus()).toBe(503);
    expect(exception.getResponse()).toMatchObject({
      message: 'Orders are unavailable right now. Try again in a moment.',
    });
    expect(log).toHaveBeenCalledWith('Transaction repository failed', cause);
    log.mockRestore();
  });

  it('maps delivery_not_found to 404 with the id', () => {
    const exception = toHttpException(DeliveryError.notFound('some-id'));
    expect(exception.getStatus()).toBe(404);
    expect(exception.getResponse()).toEqual({
      statusCode: 404,
      error: 'Not Found',
      message: 'No delivery has the id some-id.',
    });
  });

  it('maps deliveries_unavailable to 503, logs the cause and keeps it out of the response', () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const cause = new Error('table unreachable');

    const exception = toHttpException(DeliveryError.unavailable(cause));

    expect(exception.getStatus()).toBe(503);
    expect(exception.getResponse()).toEqual({
      statusCode: 503,
      error: 'Service Unavailable',
      message: 'Deliveries are unavailable right now. Try again in a moment.',
    });
    expect(log).toHaveBeenCalledWith('Delivery repository failed', cause);
    log.mockRestore();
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
