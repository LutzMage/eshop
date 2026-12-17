import { inspect } from 'node:util';
import { jest } from '@jest/globals';
import { err, ok } from 'neverthrow';
import { TEST_CONFIG } from '../../../test/test-config.js';
import type { ProviderCharge } from '../domain/provider-transaction.js';
import { HttpPaymentsProvider } from './http-payments-provider.js';

const acceptance = { acceptance_token: 'acc-token', permalink: 'https://provider.test/policy.pdf' };
const personalData = { acceptance_token: 'pd-token', permalink: 'https://provider.test/data.pdf' };
const merchant = {
  data: { presigned_acceptance: acceptance, presigned_personal_data_auth: personalData },
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const unavailable = err(expect.objectContaining({ kind: 'provider_unavailable' }));
const refused = err(expect.objectContaining({ kind: 'charge_refused' }));

const order: ProviderCharge = {
  reference: 'YUNO-7F3K9Q2M',
  amountInCents: 17_500_000,
  currency: 'COP',
  customerEmail: 'ana@example.com',
  cardToken: 'tok_test_1',
  acceptanceToken: 'acc-token',
  personalDataToken: 'pd-token',
};
const pending = { id: 'tx-1', reference: 'YUNO-7F3K9Q2M', status: 'PENDING' };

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

  describe('charge', () => {
    it('posts the order with the private key, its signature and a 15-second timeout', async () => {
      const timeout = jest.spyOn(AbortSignal, 'timeout');
      fetchMock.mockResolvedValue(json({ data: { ...pending, amount_in_cents: 17_500_000 } }, 201));

      expect(await provider.charge(order)).toEqual(ok(pending));

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://provider.test/v1/transactions');
      expect(init?.method).toBe('POST');
      expect(init?.headers).toEqual({
        'Content-Type': 'application/json',
        Authorization: 'Bearer prv_test_secret123',
      });
      expect(JSON.parse(String(init?.body))).toEqual({
        acceptance_token: 'acc-token',
        accept_personal_auth: 'pd-token',
        amount_in_cents: 17_500_000,
        currency: 'COP',
        // sha256 of "YUNO-7F3K9Q2M" + "17500000" + "COP" + "test_integrity_abc123"
        signature: '102ee684c4f0733c2e72824cb68e6c055e2b206d5823b703dca7de4a30d96f7a',
        customer_email: 'ana@example.com',
        reference: 'YUNO-7F3K9Q2M',
        payment_method: { type: 'CARD', token: 'tok_test_1', installments: 1 },
      });
      expect(timeout).toHaveBeenCalledWith(15_000);
      timeout.mockRestore();
    });

    it.each([422, 401, 400])('reports %i as refused: no charge exists', async (status) => {
      fetchMock.mockResolvedValue(
        json(
          { error: { type: 'INPUT_VALIDATION_ERROR', messages: { acceptance_token: ['used'] } } },
          status,
        ),
      );
      const result = await provider.charge(order);
      expect(result).toEqual(refused);
      expect(String(result._unsafeUnwrapErr().cause)).toBe(
        `Error: The provider refused the charge: ${status} INPUT_VALIDATION_ERROR (acceptance_token)`,
      );
    });

    it('reports a refusal with no error body by its status alone', async () => {
      fetchMock.mockResolvedValue(new Response('', { status: 401 }));
      const result = await provider.charge(order);
      expect(String(result._unsafeUnwrapErr().cause)).toBe(
        'Error: The provider refused the charge: 401',
      );
    });

    it.each([
      ['a server error', () => fetchMock.mockResolvedValue(json({}, 500))],
      [
        'a timeout',
        () => fetchMock.mockRejectedValue(new DOMException('Timed out', 'TimeoutError')),
      ],
      [
        'a malformed transaction',
        () => fetchMock.mockResolvedValue(json({ data: { id: 'tx-1' } }, 201)),
      ],
      [
        'a body that is not JSON',
        () => fetchMock.mockResolvedValue(new Response('<html>', { status: 201 })),
      ],
    ])('reports %s as unavailable: the charge may exist', async (_case, reply) => {
      reply();
      expect(await provider.charge(order)).toEqual(unavailable);
    });

    it('never puts the private key or the integrity secret in an error', async () => {
      const replies = [
        json({ error: { type: 'INPUT_VALIDATION_ERROR' } }, 422),
        json({}, 500),
        new Response('<html>', { status: 201 }),
      ];
      for (const reply of replies) {
        fetchMock.mockResolvedValueOnce(reply);
        const error = (await provider.charge(order))._unsafeUnwrapErr();
        expect(inspect(error, { depth: 5 })).not.toMatch(
          /prv_test_secret123|test_integrity_abc123/,
        );
      }
      fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
      const error = (await provider.charge(order))._unsafeUnwrapErr();
      expect(inspect(error, { depth: 5 })).not.toMatch(/prv_test_secret123|test_integrity_abc123/);
    });
  });

  describe('findTransaction', () => {
    it('reads a charge by id with the private key and a 5-second timeout', async () => {
      const timeout = jest.spyOn(AbortSignal, 'timeout');
      fetchMock.mockResolvedValue(json({ data: { ...pending, status: 'APPROVED' } }));

      expect(await provider.findTransaction({ id: 'tx-1' })).toEqual(
        ok({ ...pending, status: 'APPROVED' }),
      );
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://provider.test/v1/transactions/tx-1');
      expect(init?.headers).toEqual({ Authorization: 'Bearer prv_test_secret123' });
      expect(timeout).toHaveBeenCalledWith(5000);
      timeout.mockRestore();
    });

    it('finds a charge by its reference', async () => {
      fetchMock.mockResolvedValue(json({ data: [{ ...pending, status: 'DECLINED' }] }));

      expect(await provider.findTransaction({ reference: 'YUNO-7F3K9Q2M' })).toEqual(
        ok({ ...pending, status: 'DECLINED' }),
      );
      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://provider.test/v1/transactions?reference=YUNO-7F3K9Q2M',
      );
    });

    it('returns nothing when the provider has no charge with the id', async () => {
      fetchMock.mockResolvedValue(json({ error: { type: 'NOT_FOUND_ERROR' } }, 404));
      expect(await provider.findTransaction({ id: 'tx-1' })).toEqual(ok(undefined));
    });

    it('returns nothing when no charge has the reference', async () => {
      fetchMock.mockResolvedValue(json({ data: [] }));
      expect(await provider.findTransaction({ reference: 'YUNO-UNKNOWN0' })).toEqual(ok(undefined));
    });

    it.each([
      ['an error status', json({}, 503)],
      ['an unknown status', json({ data: { ...pending, status: 'SOMETHING_NEW' } })],
      ['no data', json({})],
    ])('reports %s as unavailable', async (_case, reply) => {
      fetchMock.mockResolvedValue(reply);
      expect(await provider.findTransaction({ id: 'tx-1' })).toEqual(unavailable);
    });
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
