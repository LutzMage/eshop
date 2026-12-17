export type TransactionError =
  | { readonly kind: 'unknown_product'; readonly id: string }
  | { readonly kind: 'unknown_customer'; readonly id: string }
  | { readonly kind: 'idempotency_conflict' }
  | { readonly kind: 'transaction_not_found'; readonly id: string }
  | { readonly kind: 'transactions_unavailable'; readonly cause: unknown };

export const TransactionError = {
  unknownProduct: (id: string): TransactionError => ({ kind: 'unknown_product', id }),
  unknownCustomer: (id: string): TransactionError => ({ kind: 'unknown_customer', id }),
  idempotencyConflict: (): TransactionError => ({ kind: 'idempotency_conflict' }),
  notFound: (id: string): TransactionError => ({ kind: 'transaction_not_found', id }),
  unavailable: (cause: unknown): TransactionError => ({ kind: 'transactions_unavailable', cause }),
};
