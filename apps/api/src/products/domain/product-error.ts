export type ProductError =
  | { readonly kind: 'not_found'; readonly id: string }
  | { readonly kind: 'repository_failure'; readonly cause: unknown };

export const ProductError = {
  notFound: (id: string): ProductError => ({ kind: 'not_found', id }),
  repositoryFailure: (cause: unknown): ProductError => ({ kind: 'repository_failure', cause }),
};
