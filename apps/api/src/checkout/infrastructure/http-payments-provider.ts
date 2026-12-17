import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { err, ok, type Result, ResultAsync } from 'neverthrow';
import { APP_CONFIG, type AppConfig, isHttpsUrl } from '../../config.js';
import type { PaymentsProvider } from '../application/payments-provider.js';
import { CheckoutError } from '../domain/checkout-error.js';
import type { Acceptance, ProviderCheckout } from '../domain/checkout-settings.js';
import {
  type ProviderCharge,
  type ProviderTransaction,
  PROVIDER_TRANSACTION_STATUSES,
  type ProviderTransactionStatus,
} from '../domain/provider-transaction.js';

const READ_TIMEOUT_MS = 5000;
// The sandbox answers a charge in 2 to 7 seconds.
const CHARGE_TIMEOUT_MS = 15_000;

/**
 * Adapter: the payments provider's REST API. Every error cause is written here from the status
 * and the provider's error type, never from the request, so the keys can't reach a log line.
 */
@Injectable()
export class HttpPaymentsProvider implements PaymentsProvider {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  // fetch the merchant → read its two documents.
  getCheckout(): ResultAsync<ProviderCheckout, CheckoutError> {
    const { apiUrl, publicKey } = this.config.paymentsProvider;
    return send(`${apiUrl}/merchants/${encodeURIComponent(publicKey)}`, {}, READ_TIMEOUT_MS)
      .andThen(succeeded)
      .andThen((body) => {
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

  // sign → post the charge. A 4xx means no charge exists; anything else unclear means it may.
  charge(charge: ProviderCharge): ResultAsync<ProviderTransaction, CheckoutError> {
    const { apiUrl, privateKey, integritySecret } = this.config.paymentsProvider;
    const signature = createHash('sha256')
      .update(`${charge.reference}${charge.amountInCents}${charge.currency}${integritySecret}`)
      .digest('hex');
    const body = {
      acceptance_token: charge.acceptanceToken,
      accept_personal_auth: charge.personalDataToken,
      amount_in_cents: charge.amountInCents,
      currency: charge.currency,
      signature,
      customer_email: charge.customerEmail,
      reference: charge.reference,
      payment_method: { type: 'CARD', token: charge.cardToken, installments: 1 },
    };
    const init = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${privateKey}` },
      body: JSON.stringify(body),
    };
    return send(`${apiUrl}/transactions`, init, CHARGE_TIMEOUT_MS).andThen((reply) =>
      reply.status >= 400 && reply.status < 500
        ? err(CheckoutError.chargeRefused(new Error(refusal(reply))))
        : succeeded(reply).andThen((json) =>
            toTransaction((json as { data?: unknown } | null)?.data),
          ),
    );
  }

  findTransaction(
    by: { readonly id: string } | { readonly reference: string },
  ): ResultAsync<ProviderTransaction | undefined, CheckoutError> {
    const { apiUrl, privateKey } = this.config.paymentsProvider;
    const path =
      'id' in by
        ? `/transactions/${encodeURIComponent(by.id)}`
        : `/transactions?reference=${encodeURIComponent(by.reference)}`;
    const init = { headers: { Authorization: `Bearer ${privateKey}` } };
    return (
      send(`${apiUrl}${path}`, init, READ_TIMEOUT_MS)
        // An id the provider doesn't know is an answer, not an outage: no charge exists.
        .andThen((reply) => ('id' in by && reply.status === 404 ? ok(null) : succeeded(reply)))
        .andThen((json): Result<ProviderTransaction | undefined, CheckoutError> => {
          if (json === null) return ok(undefined);
          const data = (json as { data?: unknown }).data;
          // By reference the provider answers a list; by id, the transaction itself.
          if (Array.isArray(data))
            return data.length === 0 ? ok(undefined) : toTransaction(data[0]);
          return toTransaction(data);
        })
    );
  }
}

type Reply = { readonly status: number; readonly body: unknown };

/** The request's status and JSON body (null when it isn't JSON); no answer is the error track. */
function send(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): ResultAsync<Reply, CheckoutError> {
  return ResultAsync.fromPromise(
    (async () => {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      const body: unknown = await response.json().catch(() => null);
      return { status: response.status, body };
    })(),
    (error) =>
      CheckoutError.providerUnavailable(
        new Error(`No answer from the provider (${(error as Error).name})`),
      ),
  );
}

function succeeded({ status, body }: Reply): Result<unknown, CheckoutError> {
  return status >= 200 && status < 300
    ? ok(body)
    : err(CheckoutError.providerUnavailable(new Error(`The provider answered ${status}`)));
}

/** "422 INPUT_VALIDATION_ERROR (acceptance_token)": the status, error type and fields. */
function refusal({ status, body }: Reply): string {
  const error = (body as { error?: { type?: unknown; messages?: unknown } } | null)?.error;
  const fields =
    error?.messages && typeof error.messages === 'object' ? Object.keys(error.messages) : [];
  const type = typeof error?.type === 'string' ? ` ${error.type}` : '';
  return `The provider refused the charge: ${status}${type}${fields.length ? ` (${fields.join(', ')})` : ''}`;
}

function toTransaction(data: unknown): Result<ProviderTransaction, CheckoutError> {
  const { id, reference, status } = (data ?? {}) as Record<string, unknown>;
  return typeof id === 'string' &&
    id !== '' &&
    typeof reference === 'string' &&
    PROVIDER_TRANSACTION_STATUSES.includes(status as ProviderTransactionStatus)
    ? ok({ id, reference, status: status as ProviderTransactionStatus })
    : err(
        CheckoutError.providerUnavailable(new Error('The provider sent a malformed transaction')),
      );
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
