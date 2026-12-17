import { Inject, Injectable } from '@nestjs/common';
import { err, ok, type Result, ResultAsync } from 'neverthrow';
import { APP_CONFIG, type AppConfig, isHttpsUrl } from '../../config.js';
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
      return toAcceptance('end-user policy', data?.presigned_acceptance).andThen((acceptance) =>
        toAcceptance('personal-data authorization', data?.presigned_personal_data_auth).map(
          (personalData) => ({
            publicKey,
            cardTokensUrl: `${apiUrl}/tokens/cards`,
            acceptance,
            personalData,
          }),
        ),
      );
    });
  }
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`The provider answered ${response.status}`);
  return response.json();
}

/** Only https links pass: the page shows them as links the customer opens. */
function toAcceptance(name: string, document: unknown): Result<Acceptance, CheckoutError> {
  const { acceptance_token: token, permalink: url } = (document ?? {}) as Record<string, unknown>;
  const fail = (problem: string) =>
    err(CheckoutError.providerUnavailable(new Error(`The merchant's ${name} has ${problem}`)));
  if (typeof token !== 'string' || token === '') return fail('no acceptance token');
  if (typeof url !== 'string' || !isHttpsUrl(url)) return fail('no https link');
  return ok({ token, url });
}
