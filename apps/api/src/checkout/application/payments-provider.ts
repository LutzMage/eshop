import type { ResultAsync } from 'neverthrow';
import type { CheckoutError } from '../domain/checkout-error.js';
import type { ProviderCheckout } from '../domain/checkout-settings.js';
import type { ProviderCharge, ProviderTransaction } from '../domain/provider-transaction.js';

/** Port: the payments provider. */
export interface PaymentsProvider {
  getCheckout(): ResultAsync<ProviderCheckout, CheckoutError>;
  charge(charge: ProviderCharge): ResultAsync<ProviderTransaction, CheckoutError>;
  /** By the provider's id, or by our reference when the charge's reply never arrived. */
  findTransaction(
    by: { readonly id: string } | { readonly reference: string },
  ): ResultAsync<ProviderTransaction | undefined, CheckoutError>;
}

export const PAYMENTS_PROVIDER = Symbol('PaymentsProvider');
