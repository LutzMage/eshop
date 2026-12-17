import { loadConfig } from './config.js';

const valid = {
  PAYMENTS_PROVIDER_API_URL: 'https://provider.test/v1/',
  PAYMENTS_PROVIDER_PUBLIC_KEY: 'pub_test_abc123',
  PAYMENTS_PROVIDER_PRIVATE_KEY: 'prv_test_secret123',
  PAYMENTS_PROVIDER_INTEGRITY_SECRET: 'test_integrity_abc123',
  BASE_FEE_IN_CENTS: '300000',
  DELIVERY_FEE_IN_CENTS: '1200000',
};

describe('loadConfig', () => {
  it('reads a valid env, without the trailing slash of the URL', () => {
    expect(loadConfig(valid)).toEqual({
      paymentsProvider: {
        apiUrl: 'https://provider.test/v1',
        publicKey: 'pub_test_abc123',
        privateKey: 'prv_test_secret123',
        integritySecret: 'test_integrity_abc123',
      },
      fees: { baseInCents: 300_000, deliveryInCents: 1_200_000 },
    });
  });

  it('names every missing variable at once', () => {
    expect(() => loadConfig({})).toThrow(
      'Invalid configuration: PAYMENTS_PROVIDER_API_URL must be an https URL; ' +
        'PAYMENTS_PROVIDER_PUBLIC_KEY must be a public key (pub_…); ' +
        'PAYMENTS_PROVIDER_PRIVATE_KEY must be a private key (prv_…); ' +
        'PAYMENTS_PROVIDER_INTEGRITY_SECRET must be the integrity secret; ' +
        'BASE_FEE_IN_CENTS must be a whole number of cents, 0 or more; ' +
        'DELIVERY_FEE_IN_CENTS must be a whole number of cents, 0 or more.',
    );
  });

  it.each([
    ['PAYMENTS_PROVIDER_API_URL', 'http://provider.test/v1'],
    ['PAYMENTS_PROVIDER_API_URL', 'not a url'],
    // A private key here would be handed to every browser.
    ['PAYMENTS_PROVIDER_PUBLIC_KEY', 'prv_test_secret'],
    ['PAYMENTS_PROVIDER_PRIVATE_KEY', 'pub_test_abc123'],
    ['PAYMENTS_PROVIDER_INTEGRITY_SECRET', '   '],
    ['BASE_FEE_IN_CENTS', '-1'],
    ['BASE_FEE_IN_CENTS', '3.5'],
    ['DELIVERY_FEE_IN_CENTS', 'free'],
    ['DELIVERY_FEE_IN_CENTS', '99999999999999999999'],
  ])('rejects %s=%s', (name, value) => {
    expect(() => loadConfig({ ...valid, [name]: value })).toThrow(name);
  });
});

describe('loadConfig: DynamoDB', () => {
  const tables = {
    DYNAMODB_TABLE_PRODUCTS: 'yuno-products',
    DYNAMODB_TABLE_CUSTOMERS: 'yuno-customers',
    DYNAMODB_TABLE_TRANSACTIONS: 'yuno-transactions',
    DYNAMODB_TABLE_DELIVERIES: 'yuno-deliveries',
  };

  it('has no DynamoDB block without DynamoDB variables, so the in-memory adapters run', () => {
    expect(loadConfig(valid).dynamodb).toBeUndefined();
  });

  it('reads the four table names, and the endpoint when there is one', () => {
    expect(loadConfig({ ...valid, ...tables }).dynamodb).toEqual({
      endpoint: undefined,
      tables: {
        products: 'yuno-products',
        customers: 'yuno-customers',
        transactions: 'yuno-transactions',
        deliveries: 'yuno-deliveries',
      },
    });
    expect(
      loadConfig({ ...valid, ...tables, DYNAMODB_ENDPOINT: 'http://localhost:8000' }).dynamodb
        ?.endpoint,
    ).toBe('http://localhost:8000');
  });

  it('names the missing tables when only some DynamoDB variables are set', () => {
    expect(() =>
      loadConfig({
        ...valid,
        DYNAMODB_ENDPOINT: 'http://localhost:8000',
        DYNAMODB_TABLE_PRODUCTS: 'p',
      }),
    ).toThrow(
      'Invalid configuration: DYNAMODB_TABLE_CUSTOMERS must be a table name; ' +
        'DYNAMODB_TABLE_TRANSACTIONS must be a table name; ' +
        'DYNAMODB_TABLE_DELIVERIES must be a table name.',
    );
  });

  it('rejects an endpoint that is not a URL', () => {
    expect(() => loadConfig({ ...valid, ...tables, DYNAMODB_ENDPOINT: 'localhost:8000' })).toThrow(
      'DYNAMODB_ENDPOINT must be an http or https URL',
    );
  });
});
