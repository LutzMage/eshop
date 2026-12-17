import { jest } from '@jest/globals';
import { err, ok } from 'neverthrow';
import { TEST_CONFIG } from '../../../test/test-config.js';
import { HttpPaymentsProvider } from './http-payments-provider.js';

const acceptance = { acceptance_token: 'acc-token', permalink: 'https://provider.test/policy.pdf' };
const personalData = { acceptance_token: 'pd-token', permalink: 'https://provider.test/data.pdf' };
const merchant = {
  data: { presigned_acceptance: acceptance, presigned_personal_data_auth: personalData },
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const unavailable = err(expect.objectContaining({ kind: 'provider_unavailable' }));

describe('HttpPaymentsProvider', () => {
  const provider = new HttpPaymentsProvider(TEST_CONFIG);
  let fetchMock: jest.Spied<typeof fetch>;

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });
  afterEach(() => fetchMock.mockRestore());

  it('reads both documents from the merchant endpoint, with a timeout', async () => {
    fetchMock.mockResolvedValue(json(merchant));

    expect(await provider.getCheckout()).toEqual(
      ok({
        publicKey: 'pub_test_abc123',
        cardTokensUrl: 'https://provider.test/v1/tokens/cards',
        acceptance: { token: 'acc-token', url: 'https://provider.test/policy.pdf' },
        personalData: { token: 'pd-token', url: 'https://provider.test/data.pdf' },
      }),
    );
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://provider.test/v1/merchants/pub_test_abc123');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('fails when the provider answers with an error status', async () => {
    fetchMock.mockResolvedValue(json({ error: 'nope' }, 500));
    expect(await provider.getCheckout()).toEqual(unavailable);
  });

  it('fails when the request times out or the network is down', async () => {
    fetchMock.mockRejectedValue(new DOMException('The operation timed out.', 'TimeoutError'));
    expect(await provider.getCheckout()).toEqual(unavailable);
  });

  it('accepts a link whose scheme is in capitals', async () => {
    const upper = { ...personalData, permalink: 'HTTPS://provider.test/data.pdf' };
    fetchMock.mockResolvedValue(
      json({ data: { presigned_acceptance: acceptance, presigned_personal_data_auth: upper } }),
    );
    const result = await provider.getCheckout();
    expect(result._unsafeUnwrap().personalData).toEqual({
      token: 'pd-token',
      url: 'HTTPS://provider.test/data.pdf',
    });
  });

  it('says which document is wrong and why', async () => {
    fetchMock.mockResolvedValue(
      json({
        data: {
          presigned_acceptance: acceptance,
          presigned_personal_data_auth: { ...personalData, permalink: 'http://provider.test/x' },
        },
      }),
    );
    const result = await provider.getCheckout();
    expect(result._unsafeUnwrapErr().cause).toEqual(
      new Error("The merchant's personal-data authorization has no https link"),
    );
  });

  it.each([
    ['no body', null],
    ['no data', {}],
    ['a missing document', { data: { presigned_acceptance: acceptance } }],
    [
      'a link that is not https',
      {
        data: {
          presigned_acceptance: { ...acceptance, permalink: 'javascript:alert(1)' },
          presigned_personal_data_auth: personalData,
        },
      },
    ],
    [
      'an empty token',
      {
        data: {
          presigned_acceptance: acceptance,
          presigned_personal_data_auth: { ...personalData, acceptance_token: '' },
        },
      },
    ],
  ])('fails on a merchant response with %s', async (_case, body) => {
    fetchMock.mockResolvedValue(json(body));
    expect(await provider.getCheckout()).toEqual(unavailable);
  });
});
