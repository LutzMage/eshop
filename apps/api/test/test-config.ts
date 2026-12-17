import type { AppConfig } from '../src/config.js';

/** What the HTTP tests run with: no env, no real provider. */
export const TEST_CONFIG: AppConfig = {
  paymentsProvider: {
    apiUrl: 'https://provider.test/v1',
    publicKey: 'pub_test_abc123',
    privateKey: 'prv_test_secret123',
    integritySecret: 'test_integrity_abc123',
  },
  fees: { baseInCents: 300_000, deliveryInCents: 1_200_000 },
};
