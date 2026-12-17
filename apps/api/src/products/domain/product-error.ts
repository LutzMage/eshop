export type ProductError =
  | { readonly kind: 'not_found'; readonly id: string }
  | { readonly kind: 'insufficient_stock'; readonly productId: string; readonly available: number }
  | { readonly kind: 'repository_failure'; readonly cause: unknown };

export const ProductError = {
  notFound: (id: string): ProductError => ({ kind: 'not_found', id }),
  insufficientStock: (productId: string, available: number): ProductError => ({
    kind: 'insufficient_stock',
    productId,
    available,
  }),
  repositoryFailure: (cause: unknown): ProductError => ({ kind: 'repository_failure', cause }),
};
