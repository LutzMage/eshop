export type DeliveryError =
  | { readonly kind: 'delivery_not_found'; readonly id: string }
  | { readonly kind: 'deliveries_unavailable'; readonly cause: unknown };

export const DeliveryError = {
  notFound: (id: string): DeliveryError => ({ kind: 'delivery_not_found', id }),
  unavailable: (cause: unknown): DeliveryError => ({ kind: 'deliveries_unavailable', cause }),
};
