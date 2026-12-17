import { Module } from '@nestjs/common';
import { GetCheckoutSettings } from './application/get-checkout-settings.js';
import { PAYMENTS_PROVIDER } from './application/payments-provider.js';
import { HttpPaymentsProvider } from './infrastructure/http-payments-provider.js';
import { CheckoutController } from './interface/checkout.controller.js';

@Module({
  controllers: [CheckoutController],
  providers: [GetCheckoutSettings, { provide: PAYMENTS_PROVIDER, useClass: HttpPaymentsProvider }],
  exports: [PAYMENTS_PROVIDER],
})
export class CheckoutModule {}
