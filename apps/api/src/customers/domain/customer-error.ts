export type CustomerError = { readonly kind: 'customers_unavailable'; readonly cause: unknown };

export const CustomerError = {
  unavailable: (cause: unknown): CustomerError => ({ kind: 'customers_unavailable', cause }),
};
