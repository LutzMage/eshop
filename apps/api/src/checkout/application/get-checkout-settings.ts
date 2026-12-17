import { Inject, Injectable } from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import { APP_CONFIG, type AppConfig } from '../../config.js';
import type { CheckoutError } from '../domain/checkout-error.js';
import type { CheckoutSettings } from '../domain/checkout-settings.js';
import { PAYMENTS_PROVIDER, type PaymentsProvider } from './payments-provider.js';

@Injectable()
export class GetCheckoutSettings {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(PAYMENTS_PROVIDER) private readonly provider: Pick<PaymentsProvider, 'getCheckout'>,
  ) {}

  // provider's checkout → add the shop's fees. A provider failure stays on the error track.
  execute(): ResultAsync<CheckoutSettings, CheckoutError> {
    return this.provider.getCheckout().map((paymentsProvider) => ({
      currency: 'COP',
      baseFeeInCents: this.config.fees.baseInCents,
      deliveryFeeInCents: this.config.fees.deliveryInCents,
      paymentsProvider,
    }));
  }
}
