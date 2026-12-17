export type CheckoutError = { readonly kind: 'provider_unavailable'; readonly cause: unknown };

export const CheckoutError = {
  providerUnavailable: (cause: unknown): CheckoutError => ({ kind: 'provider_unavailable', cause }),
};
