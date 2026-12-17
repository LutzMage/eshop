import { api } from '../../app/api';

export type Product = {
  id: string;
  slug: string;
  name: string;
  description: string;
  /** Integer COP cents. */
  priceInCents: number;
  currency: 'COP';
  stock: number;
};

export const catalogApi = api.injectEndpoints({
  endpoints: (build) => ({
    getProducts: build.query<Product[], void>({
      query: () => 'products',
      providesTags: ['Products'],
    }),
  }),
});

export const { useGetProductsQuery } = catalogApi;
