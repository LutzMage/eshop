import { jest } from '@jest/globals';
import type { GetParametersCommand, GetParametersCommandOutput } from '@aws-sdk/client-ssm';
import { loadSecrets, type ParameterStore } from './load-secrets.js';

const names = {
  PAYMENTS_PROVIDER_PRIVATE_KEY_PARAMETER: '/yuno/payments-provider/private-key',
  PAYMENTS_PROVIDER_INTEGRITY_SECRET_PARAMETER: '/yuno/payments-provider/integrity-secret',
};

function store(output: Partial<GetParametersCommandOutput>) {
  const send = jest.fn((command: GetParametersCommand) =>
    Promise.resolve({ $metadata: {}, ...output, command }),
  );
  return { send } satisfies ParameterStore;
}

describe('loadSecrets', () => {
  it('returns the env unchanged, without asking SSM, when no parameter names are set', async () => {
    const ssm = store({});
    const env = { PAYMENTS_PROVIDER_PRIVATE_KEY: 'prv_test_local' };

    expect(await loadSecrets(env, ssm)).toBe(env);
    expect(ssm.send).not.toHaveBeenCalled();
  });

  it('reads both parameters in one decrypted call and fills in their values', async () => {
    const ssm = store({
      Parameters: [
        { Name: names.PAYMENTS_PROVIDER_PRIVATE_KEY_PARAMETER, Value: 'prv_test_from_ssm' },
        { Name: names.PAYMENTS_PROVIDER_INTEGRITY_SECRET_PARAMETER, Value: 'integrity_from_ssm' },
      ],
    });

    expect(await loadSecrets({ ...names, PORT: '3000' }, ssm)).toEqual({
      ...names,
      PORT: '3000',
      PAYMENTS_PROVIDER_PRIVATE_KEY: 'prv_test_from_ssm',
      PAYMENTS_PROVIDER_INTEGRITY_SECRET: 'integrity_from_ssm',
    });
    expect(ssm.send).toHaveBeenCalledTimes(1);
    expect(ssm.send.mock.calls[0][0].input).toEqual({
      Names: Object.values(names),
      WithDecryption: true,
    });
  });

  it('fails naming the missing parameter, never a value', async () => {
    const ssm = store({
      Parameters: [
        { Name: names.PAYMENTS_PROVIDER_PRIVATE_KEY_PARAMETER, Value: 'prv_test_from_ssm' },
      ],
      InvalidParameters: [names.PAYMENTS_PROVIDER_INTEGRITY_SECRET_PARAMETER],
    });

    const failure = loadSecrets(names, ssm);

    await expect(failure).rejects.toThrow(
      'Missing SSM parameters: /yuno/payments-provider/integrity-secret',
    );
    await expect(failure).rejects.not.toThrow(/prv_test_from_ssm/);
  });
});
