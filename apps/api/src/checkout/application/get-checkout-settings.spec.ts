import { err, errAsync, ok, okAsync } from 'neverthrow';
import { TEST_CONFIG } from '../../../test/test-config.js';
import { CheckoutError } from '../domain/checkout-error.js';
import type { ProviderCheckout } from '../domain/checkout-settings.js';
import { GetCheckoutSettings } from './get-checkout-settings.js';

const checkout: ProviderCheckout = {
  publicKey: 'pub_test_abc123',
  cardTokensUrl: 'https://provider.test/v1/tokens/cards',
  acceptance: { token: 'acceptance-token', url: 'https://provider.test/policy.pdf' },
  personalData: { token: 'personal-data-token', url: 'https://provider.test/data.pdf' },
};

describe('GetCheckoutSettings', () => {
  it("adds the shop's fees to the provider's checkout", async () => {
    const settings = new GetCheckoutSettings(TEST_CONFIG, { getCheckout: () => okAsync(checkout) });
    expect(await settings.execute()).toEqual(
      ok({
        currency: 'COP',
        baseFeeInCents: 300_000,
        deliveryFeeInCents: 1_200_000,
        paymentsProvider: checkout,
      }),
    );
  });

  it('passes a provider failure along', async () => {
    const failure = CheckoutError.providerUnavailable(new Error('timeout'));
    const settings = new GetCheckoutSettings(TEST_CONFIG, { getCheckout: () => errAsync(failure) });
    expect(await settings.execute()).toEqual(err(failure));
  });
});
