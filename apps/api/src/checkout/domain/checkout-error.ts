/**
 * provider_unavailable: no answer we can trust (server error, timeout, malformed body), so a charge
 * may or may not exist. charge_refused: the provider answered 4xx, so no charge exists.
 */
export type CheckoutError =
  | { readonly kind: 'provider_unavailable'; readonly cause: unknown }
  | { readonly kind: 'charge_refused'; readonly cause: unknown };

export const CheckoutError = {
  providerUnavailable: (cause: unknown): CheckoutError => ({ kind: 'provider_unavailable', cause }),
  chargeRefused: (cause: unknown): CheckoutError => ({ kind: 'charge_refused', cause }),
};
