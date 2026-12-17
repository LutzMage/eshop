import { Inject, Injectable } from '@nestjs/common';
import { err, ok, ResultAsync } from 'neverthrow';
import { APP_CONFIG, type AppConfig } from '../../config.js';
import type { PaymentsProvider } from '../application/payments-provider.js';
import { CheckoutError } from '../domain/checkout-error.js';
import type { Acceptance, ProviderCheckout } from '../domain/checkout-settings.js';

const TIMEOUT_MS = 5000;

/** Adapter: the payments provider's REST API. */
@Injectable()
export class HttpPaymentsProvider implements PaymentsProvider {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  // fetch the merchant → read its two documents. Network errors, error statuses and
  // unexpected bodies all end on the error track as provider_unavailable.
  getCheckout(): ResultAsync<ProviderCheckout, CheckoutError> {
    const { apiUrl, publicKey } = this.config.paymentsProvider;
    return ResultAsync.fromPromise(
      getJson(`${apiUrl}/merchants/${encodeURIComponent(publicKey)}`),
      CheckoutError.providerUnavailable,
    ).andThen((body) => {
      const data = (body as { data?: Record<string, unknown> } | null)?.data;
      const acceptance = toAcceptance(data?.presigned_acceptance);
      const personalData = toAcceptance(data?.presigned_personal_data_auth);
      return acceptance && personalData
        ? ok({ publicKey, cardTokensUrl: `${apiUrl}/tokens/cards`, acceptance, personalData })
        : err(CheckoutError.providerUnavailable(new Error('The merchant has no documents')));
    });
  }
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`The provider answered ${response.status}`);
  return response.json();
}

/** Only https links pass: the page shows them as links the customer opens. */
function toAcceptance(document: unknown): Acceptance | undefined {
  const { acceptance_token: token, permalink: url } = (document ?? {}) as Record<string, unknown>;
  return typeof token === 'string' &&
    token !== '' &&
    typeof url === 'string' &&
    url.startsWith('https://')
    ? { token, url }
    : undefined;
}
