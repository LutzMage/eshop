import { DEPARTMENTS } from './departments.js';
import { newReference, orderAmounts } from './transaction.js';

describe('orderAmounts', () => {
  it('adds the product times the quantity and both fees, in cents', () => {
    expect(
      orderAmounts(4_000_000, 2, { baseInCents: 300_000, deliveryInCents: 1_200_000 }),
    ).toEqual({
      productInCents: 8_000_000,
      baseFeeInCents: 300_000,
      deliveryFeeInCents: 1_200_000,
      totalInCents: 9_500_000,
    });
  });
});

describe('newReference', () => {
  it('is YUNO- plus 8 Crockford base32 characters, different each time', () => {
    const references = Array.from({ length: 50 }, newReference);
    for (const reference of references) expect(reference).toMatch(/^YUNO-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(new Set(references).size).toBe(50);
  });
});

describe('DEPARTMENTS', () => {
  it("has Colombia's 32 departments and Bogotá D.C.", () => {
    expect(DEPARTMENTS).toHaveLength(33);
    expect(DEPARTMENTS).toContain('Bogotá D.C.');
  });
});
