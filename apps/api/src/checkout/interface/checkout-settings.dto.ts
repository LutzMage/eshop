import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import type {
  Acceptance,
  CheckoutSettings,
  ProviderCheckout,
} from '../domain/checkout-settings.js';

// Response schemas for Swagger only: the controller returns domain objects as they are.

@ApiSchema({ name: 'Acceptance' })
export class AcceptanceDto implements Acceptance {
  @ApiProperty({
    example: 'eyJhbGciOiJIUzI1NiJ9.…',
    description: "The provider's signed proof of the version shown; the charge sends it back",
  })
  token: string;

  @ApiProperty({ format: 'uri', example: 'https://<provider-host>/end-user-policy.pdf' })
  url: string;
}

@ApiSchema({ name: 'ProviderCheckout' })
export class ProviderCheckoutDto implements ProviderCheckout {
  @ApiProperty({
    example: 'pub_test_abc123',
    description: "The provider's public key, which the browser tokenizes the card with",
  })
  publicKey: string;

  @ApiProperty({
    format: 'uri',
    example: 'https://<provider-host>/v1/tokens/cards',
    description: 'Where the browser sends the card. Card data never reaches this API',
  })
  cardTokensUrl: string;

  @ApiProperty({ type: AcceptanceDto, description: 'End-user policy' })
  acceptance: AcceptanceDto;

  @ApiProperty({ type: AcceptanceDto, description: 'Personal-data authorization' })
  personalData: AcceptanceDto;
}

@ApiSchema({ name: 'CheckoutSettings' })
export class CheckoutSettingsDto implements CheckoutSettings {
  @ApiProperty({ enum: ['COP'], example: 'COP' })
  currency: 'COP';

  @ApiProperty({
    minimum: 0,
    example: 300_000,
    description: 'Integer COP cents added to every order: 300000 is $ 3.000',
  })
  baseFeeInCents: number;

  @ApiProperty({
    minimum: 0,
    example: 1_200_000,
    description: 'Integer COP cents, flat for all of Colombia: 1200000 is $ 12.000',
  })
  deliveryFeeInCents: number;

  @ApiProperty({ type: ProviderCheckoutDto })
  paymentsProvider: ProviderCheckoutDto;
}
