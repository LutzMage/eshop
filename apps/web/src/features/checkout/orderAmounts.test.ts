import { orderAmounts } from './orderAmounts';

const fees = { baseFeeInCents: 300_000, deliveryFeeInCents: 1_200_000 };

describe('orderAmounts', () => {
  it('adds the product amount and both fees, in integer cents', () => {
    expect(orderAmounts(16_000_000, 2, fees)).toEqual({
      product: 32_000_000,
      baseFee: 300_000,
      deliveryFee: 1_200_000,
      total: 33_500_000,
    });
  });

  it('charges the fees once, whatever the quantity', () => {
    expect(orderAmounts(2_000_000, 1, fees).total).toBe(3_500_000);
    expect(orderAmounts(2_000_000, 3, fees).total).toBe(7_500_000);
  });
});
