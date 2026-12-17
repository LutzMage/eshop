import { api } from '../../app/api';
import type { DeliveryDetails } from './checkoutSlice';

export type TransactionStatus = 'PENDING' | 'APPROVED' | 'DECLINED' | 'VOIDED' | 'ERROR';

/** An order as our API returns it. Amounts are integer COP cents. */
export type Transaction = {
  id: string;
  /** The order number the customer sees, like `YUNO-7F3K9Q2M`. */
  reference: string;
  status: TransactionStatus;
  productId: string;
  quantity: number;
  customerId: string;
  currency: 'COP';
  amounts: {
    productInCents: number;
    baseFeeInCents: number;
    deliveryFeeInCents: number;
    totalInCents: number;
  };
  deliveryId: string | null;
  createdAt: string;
  updatedAt: string;
};

/** What placing an order sends: the card goes as the provider's token, never as card data. */
export type NewOrder = {
  idempotencyKey: string;
  productId: string;
  quantity: number;
  customerId: string;
  cardToken: string;
  acceptanceToken: string;
  personalDataToken: string;
  shippingAddress: Pick<DeliveryDetails, 'address' | 'addressNotes' | 'city' | 'department'>;
};

export const transactionsApi = api.injectEndpoints({
  endpoints: (build) => ({
    // The key makes a resend (retry, refresh) return the same order instead of charging again.
    createTransaction: build.mutation<Transaction, NewOrder>({
      query: ({ idempotencyKey, ...body }) => ({
        url: 'transactions',
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body,
        // Above the API's 15 s charge limit: a stalled connection ends in "Try again", not "Paying…" forever.
        timeout: 30_000,
      }),
      // Each acceptance token works for one charge, so the next order needs fresh ones.
      invalidatesTags: ['CheckoutSettings'],
    }),
    getTransaction: build.query<Transaction, string>({ query: (id) => `transactions/${id}` }),
  }),
});

export const { useCreateTransactionMutation, useGetTransactionQuery } = transactionsApi;
