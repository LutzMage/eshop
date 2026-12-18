import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readShopInputs } from '../lib/shop-inputs.ts';
import { buildFolders, PROVIDER } from './helpers.ts';

const context = (values: Record<string, unknown>) => (key: string) => values[key];

describe('readShopInputs', () => {
  it('returns the context values and the build folders', () => {
    const folders = buildFolders();
    assert.deepEqual(readShopInputs(context(PROVIDER), folders), { ...PROVIDER, ...folders });
  });

  it('names every missing piece at once, with how to get it', () => {
    assert.throws(
      () =>
        readShopInputs(context({ paymentsProviderApiUrl: 'http://insecure.test' }), {
          lambdaCode: '/nowhere/dist-lambda',
          webBuild: '/nowhere/dist',
        }),
      {
        message:
          'Cannot synthesize YunoShop: ' +
          'context paymentsProviderApiUrl must be an https URL (-c paymentsProviderApiUrl=https://…); ' +
          'context paymentsProviderPublicKey must be a public key (-c paymentsProviderPublicKey=pub_…); ' +
          '/nowhere/dist-lambda is missing: run npm run build -w apps/api && npm run bundle -w apps/api; ' +
          '/nowhere/dist is missing: run npm run build -w apps/web',
      },
    );
  });
});
