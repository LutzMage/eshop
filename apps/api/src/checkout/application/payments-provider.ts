import type { ResultAsync } from 'neverthrow';
import type { CheckoutError } from '../domain/checkout-error.js';
import type { ProviderCheckout } from '../domain/checkout-settings.js';

/** Port: the payments provider. Spec 003 adds charging and reading a transaction. */
export interface PaymentsProvider {
  getCheckout(): ResultAsync<ProviderCheckout, CheckoutError>;
}

export const PAYMENTS_PROVIDER = Symbol('PaymentsProvider');
