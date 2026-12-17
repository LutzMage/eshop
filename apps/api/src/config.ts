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
}

export const APP_CONFIG = Symbol('AppConfig');

/** Parsed, so the scheme's letter case doesn't matter. */
export const isHttpsUrl = (value: string) =>
  URL.canParse(value) && new URL(value).protocol === 'https:';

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

  if (problems.length > 0) throw new Error(`Invalid configuration: ${problems.join('; ')}.`);

  return {
    paymentsProvider: {
      apiUrl: apiUrl.replace(/\/+$/, ''),
      publicKey,
      privateKey,
      integritySecret,
    },
    fees: { baseInCents: Number(baseFee), deliveryInCents: Number(deliveryFee) },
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
