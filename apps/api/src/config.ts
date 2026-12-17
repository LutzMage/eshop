import { type DynamicModule, Module } from '@nestjs/common';

export interface AppConfig {
  readonly paymentsProvider: {
    readonly apiUrl: string;
    readonly publicKey: string;
    /** Charges and reads transactions; never leaves the API. */
    readonly privateKey: string;
    /** Signs each charge's reference, amount and currency; never leaves the API. */
    readonly integritySecret: string;
  };
  readonly fees: { readonly baseInCents: number; readonly deliveryInCents: number };
  /** Absent locally and in unit tests, where the in-memory adapters run instead. */
  readonly dynamodb?: DynamoDbConfig;
}

export interface DynamoDbConfig {
  /** Only for DynamoDB Local; in AWS the SDK finds the regional endpoint itself. */
  readonly endpoint?: string;
  readonly tables: {
    readonly products: string;
    readonly customers: string;
    readonly transactions: string;
    readonly deliveries: string;
  };
}

export const APP_CONFIG = Symbol('AppConfig');

/** Parsed, so the scheme's letter case doesn't matter. */
export const isHttpsUrl = (value: string) =>
  URL.canParse(value) && new URL(value).protocol === 'https:';

const isHttpUrl = (value: string) =>
  URL.canParse(value) && ['http:', 'https:'].includes(new URL(value).protocol);

/**
 * Reads the env once at startup. Throws naming every missing or invalid variable, so a bad
 * setup stops the API before it serves a request instead of failing on the first checkout.
 */
export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const problems: string[] = [];

  const read = (name: string, valid: (value: string) => boolean, rule: string): string => {
    const value = env[name]?.trim() ?? '';
    if (!valid(value)) problems.push(`${name} must be ${rule}`);
    return value;
  };
  const isCents = (value: string) => /^\d+$/.test(value) && Number.isSafeInteger(Number(value));

  const apiUrl = read('PAYMENTS_PROVIDER_API_URL', isHttpsUrl, 'an https URL');
  const publicKey = read(
    'PAYMENTS_PROVIDER_PUBLIC_KEY',
    (value) => value.startsWith('pub_'),
    'a public key (pub_…)',
  );
  const privateKey = read(
    'PAYMENTS_PROVIDER_PRIVATE_KEY',
    (value) => value.startsWith('prv_'),
    'a private key (prv_…)',
  );
  const integritySecret = read(
    'PAYMENTS_PROVIDER_INTEGRITY_SECRET',
    (value) => value !== '',
    'the integrity secret',
  );
  const cents = 'a whole number of cents, 0 or more';
  const baseFee = read('BASE_FEE_IN_CENTS', isCents, cents);
  const deliveryFee = read('DELIVERY_FEE_IN_CENTS', isCents, cents);

  // Any DynamoDB variable turns DynamoDB on, and then every table must be named.
  const usesDynamoDb = Object.keys(env).some((name) => name.startsWith('DYNAMODB_') && env[name]);
  const table = (name: string) => read(name, (value) => value !== '', 'a table name');
  const dynamodb: DynamoDbConfig | undefined = usesDynamoDb
    ? {
        endpoint: env.DYNAMODB_ENDPOINT
          ? read('DYNAMODB_ENDPOINT', isHttpUrl, 'an http or https URL')
          : undefined,
        tables: {
          products: table('DYNAMODB_TABLE_PRODUCTS'),
          customers: table('DYNAMODB_TABLE_CUSTOMERS'),
          transactions: table('DYNAMODB_TABLE_TRANSACTIONS'),
          deliveries: table('DYNAMODB_TABLE_DELIVERIES'),
        },
      }
    : undefined;

  if (problems.length > 0) throw new Error(`Invalid configuration: ${problems.join('; ')}.`);

  return {
    paymentsProvider: {
      apiUrl: apiUrl.replace(/\/+$/, ''),
      publicKey,
      privateKey,
      integritySecret,
    },
    fees: { baseInCents: Number(baseFee), deliveryInCents: Number(deliveryFee) },
    dynamodb,
  };
}

/** Makes the loaded config injectable everywhere as `APP_CONFIG`. */
@Module({})
export class ConfigModule {
  static register(config: AppConfig): DynamicModule {
    return {
      module: ConfigModule,
      global: true,
      providers: [{ provide: APP_CONFIG, useValue: config }],
      exports: [APP_CONFIG],
    };
  }
}
