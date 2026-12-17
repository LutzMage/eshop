import { api } from '../../app/api';

export type Acceptance = { token: string; url: string };

export type CheckoutSettings = {
  currency: 'COP';
  /** Integer COP cents. */
  baseFeeInCents: number;
  /** Integer COP cents. */
  deliveryFeeInCents: number;
  paymentsProvider: {
    publicKey: string;
    /** Where the browser sends the card, straight to the payments provider. */
    cardTokensUrl: string;
    acceptance: Acceptance;
    personalData: Acceptance;
  };
};

export type Customer = { id: string; fullName: string; email: string; phone: string };

// Neither endpoint ever carries card data: tokenizing is a plain fetch from the card form.
export const checkoutApi = api.injectEndpoints({
  endpoints: (build) => ({
    getCheckoutSettings: build.query<CheckoutSettings, void>({
      query: () => 'checkout/settings',
      providesTags: ['CheckoutSettings'],
    }),
    saveCustomer: build.mutation<Customer, Omit<Customer, 'id'>>({
      query: (body) => ({ url: 'customers', method: 'POST', body }),
    }),
  }),
});

export const { useGetCheckoutSettingsQuery, useSaveCustomerMutation } = checkoutApi;
