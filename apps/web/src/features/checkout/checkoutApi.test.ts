import { createStore } from '../../app/store';
import { checkoutApi, type CheckoutSettings } from './checkoutApi';

const settings: CheckoutSettings = {
  currency: 'COP',
  baseFeeInCents: 300_000,
  deliveryFeeInCents: 1_200_000,
  paymentsProvider: {
    publicKey: 'pub_test_abc123',
    cardTokensUrl: 'https://provider.test/v1/tokens/cards',
    acceptance: { token: 'acc', url: 'https://provider.test/policy.pdf' },
    personalData: { token: 'pd', url: 'https://provider.test/data.pdf' },
  },
};
const ana = { fullName: 'Ana María Rojas', email: 'ana.rojas@example.com', phone: '3001234567' };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: jest.SpiedFunction<typeof fetch>;
afterEach(() => fetchMock.mockRestore());

describe('checkoutApi', () => {
  it('gets the checkout settings from our API', async () => {
    fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(json(settings));

    const result = await createStore().dispatch(
      checkoutApi.endpoints.getCheckoutSettings.initiate(),
    );

    expect(result.data).toEqual(settings);
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(new URL(request.url).pathname).toBe('/api/v1/checkout/settings');
  });

  it('saves the customer with only name, email and mobile', async () => {
    fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(json({ id: 'c1', ...ana }, 201));

    const result = await createStore().dispatch(checkoutApi.endpoints.saveCustomer.initiate(ana));

    expect(result.data).toEqual({ id: 'c1', ...ana });
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.method).toBe('POST');
    expect(new URL(request.url).pathname).toBe('/api/v1/customers');
    expect(await request.json()).toEqual(ana);
  });
});
