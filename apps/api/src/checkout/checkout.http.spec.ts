import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { errAsync, okAsync } from 'neverthrow';
import request from 'supertest';
import { TEST_CONFIG } from '../../test/test-config.js';
import { AppModule } from '../app.module.js';
import { configureApp } from '../configure-app.js';
import { PAYMENTS_PROVIDER, type PaymentsProvider } from './application/payments-provider.js';
import { CheckoutError } from './domain/checkout-error.js';
import type { ProviderCheckout } from './domain/checkout-settings.js';

async function createApp(
  provider: Pick<PaymentsProvider, 'getCheckout'>,
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(TEST_CONFIG)] })
    .overrideProvider(PAYMENTS_PROVIDER)
    .useValue(provider)
    .compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return app;
}

const checkout: ProviderCheckout = {
  publicKey: 'pub_test_abc123',
  cardTokensUrl: 'https://provider.test/v1/tokens/cards',
  acceptance: { token: 'acc-token', url: 'https://provider.test/policy.pdf' },
  personalData: { token: 'pd-token', url: 'https://provider.test/data.pdf' },
};

describe('GET /api/v1/checkout/settings', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp({ getCheckout: () => okAsync(checkout) });
  });
  afterAll(() => app.close());

  it('returns the fees and what the browser needs from the provider', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/checkout/settings').expect(200);
    expect(res.body).toEqual({
      currency: 'COP',
      baseFeeInCents: 300_000,
      deliveryFeeInCents: 1_200_000,
      paymentsProvider: checkout,
    });
  });

  it('is documented in Swagger with its schema and its 503', async () => {
    const { body: doc } = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const responses = doc.paths['/api/v1/checkout/settings'].get.responses;
    expect(Object.keys(responses)).toEqual(expect.arrayContaining(['200', '503']));
    expect(doc.components.schemas.CheckoutSettings.required).toEqual(
      expect.arrayContaining(['baseFeeInCents', 'deliveryFeeInCents', 'paymentsProvider']),
    );
  });
});

describe('GET /api/v1/checkout/settings with the provider down', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const failure = CheckoutError.providerUnavailable(new Error('connect ECONNREFUSED'));
    app = await createApp({ getCheckout: () => errAsync(failure) });
  });
  afterAll(() => app.close());

  it('answers 503 with a generic message and no internals', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/checkout/settings').expect(503);
    expect(res.body).toEqual({
      statusCode: 503,
      error: 'Service Unavailable',
      message: 'The payments provider is not responding. Try again in a moment.',
    });
  });
});
