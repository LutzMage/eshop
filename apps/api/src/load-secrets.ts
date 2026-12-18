import {
  GetParametersCommand,
  type GetParametersCommandOutput,
  SSMClient,
} from '@aws-sdk/client-ssm';

type Env = Record<string, string | undefined>;

/** The part of the SSM client this needs, so tests can pass a fake. */
export interface ParameterStore {
  send(command: GetParametersCommand): Promise<GetParametersCommandOutput>;
}

/** Each secret, and the env var holding the name of the SSM parameter it lives in. */
const SECRETS = {
  PAYMENTS_PROVIDER_PRIVATE_KEY: 'PAYMENTS_PROVIDER_PRIVATE_KEY_PARAMETER',
  PAYMENTS_PROVIDER_INTEGRITY_SECRET: 'PAYMENTS_PROVIDER_INTEGRITY_SECRET_PARAMETER',
} as const;

/**
 * In AWS the env only names the secrets' SSM parameters: this reads them, decrypted, in one call
 * and returns the env with the values filled in. Locally, with no names set, the env is returned
 * as is and the secrets come from `.env`. Errors name parameters, never values.
 */
export async function loadSecrets(env: Env, ssm: ParameterStore = new SSMClient({})): Promise<Env> {
  const wanted = Object.entries(SECRETS).filter(([, nameVar]) => env[nameVar]);
  if (wanted.length === 0) return env;
  const { Parameters = [], InvalidParameters = [] } = await ssm.send(
    new GetParametersCommand({
      Names: wanted.map(([, nameVar]) => env[nameVar]!),
      WithDecryption: true,
    }),
  );
  if (InvalidParameters.length > 0) {
    throw new Error(`Missing SSM parameters: ${InvalidParameters.join(', ')}`);
  }
  const values = new Map(Parameters.map(({ Name, Value }) => [Name, Value]));
  return {
    ...env,
    ...Object.fromEntries(wanted.map(([secret, nameVar]) => [secret, values.get(env[nameVar])])),
  };
}
