import type { CheckoutSettings } from './checkoutApi';

type Fees = Pick<CheckoutSettings, 'baseFeeInCents' | 'deliveryFeeInCents'>;

/** What the customer sees on the summary, in integer cents. Spec 003's API recomputes it. */
export function orderAmounts(priceInCents: number, quantity: number, fees: Fees) {
  const product = priceInCents * quantity;
  return {
    product,
    baseFee: fees.baseFeeInCents,
    deliveryFee: fees.deliveryFeeInCents,
    total: product + fees.baseFeeInCents + fees.deliveryFeeInCents,
  };
}
