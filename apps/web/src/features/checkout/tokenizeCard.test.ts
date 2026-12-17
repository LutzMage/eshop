import { tokenizeCard } from './tokenizeCard';

const provider = {
  publicKey: 'pub_test_abc123',
  cardTokensUrl: 'https://provider.test/v1/tokens/cards',
};
const fields = {
  number: '4242 4242 4242 4242',
  expiry: '08/28',
  cvc: '123',
  holder: ' Ana María Rojas ',
};
const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// The shape the sandbox returned for its test card, trimmed.
const created = {
  status: 'CREATED',
  data: {
    id: 'tok_test_5113_abc',
    brand: 'VISA',
    name: 'VISA-4242',
    last_four: '4242',
    bin: '424242',
    exp_year: '28',
    exp_month: '08',
    card_holder: 'Ana María Rojas',
  },
};

let fetchMock: jest.SpiedFunction<typeof fetch>;
afterEach(() => fetchMock.mockRestore());

describe('tokenizeCard', () => {
  it('sends the card to the provider with the public key and keeps only token, brand and last four', async () => {
    fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(json(created, 201));

    const result = await tokenizeCard(provider, fields);

    expect(result).toEqual({
      ok: true,
      card: { token: 'tok_test_5113_abc', brand: 'VISA', lastFour: '4242' },
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(provider.cardTokensUrl);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      Authorization: 'Bearer pub_test_abc123',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      number: '4242424242424242',
      cvc: '123',
      exp_month: '08',
      exp_year: '28',
      card_holder: 'Ana María Rojas',
    });
  });

  it.each([400, 402])('reports a card refused with %i as rejected', async (status) => {
    fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(json({ error: {} }, status));
    expect(await tokenizeCard(provider, fields)).toEqual({ ok: false, reason: 'rejected' });
  });

  it('reads the brand in any letter case', async () => {
    fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(json({ data: { id: 'tok_1', brand: 'visa', last_four: '4242' } }, 201));
    expect(await tokenizeCard(provider, fields)).toEqual({
      ok: true,
      card: { token: 'tok_1', brand: 'VISA', lastFour: '4242' },
    });
  });

  it('reports a brand the shop does not take as unsupported', async () => {
    fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(json({ data: { id: 'tok_1', brand: 'AMEX', last_four: '0005' } }, 201));
    expect(await tokenizeCard(provider, fields)).toEqual({ ok: false, reason: 'unsupported' });
  });

  it('reports a card the provider turns away as rejected', async () => {
    fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        json({ error: { type: 'INPUT_VALIDATION_ERROR', messages: { number: ['invalid'] } } }, 422),
      );
    expect(await tokenizeCard(provider, fields)).toEqual({ ok: false, reason: 'rejected' });
  });

  it.each([
    ['the network fails', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the provider fails', () => Promise.resolve(json({}, 503))],
    ['the public key is refused', () => Promise.resolve(json({}, 401))],
    ['the provider rate-limits', () => Promise.resolve(json({}, 429))],
    ['the reply has no token', () => Promise.resolve(json({ data: { brand: 'VISA' } }, 201))],
    ['the reply is not JSON', () => Promise.resolve(new Response('<html>', { status: 201 }))],
  ])('reports the provider as unreachable when %s', async (_case, reply) => {
    fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(reply);
    expect(await tokenizeCard(provider, fields)).toEqual({ ok: false, reason: 'unreachable' });
  });
});
