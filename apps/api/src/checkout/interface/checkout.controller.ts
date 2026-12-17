import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../shared/error-response.dto.js';
import { respond } from '../../shared/to-http-exception.js';
import { GetCheckoutSettings } from '../application/get-checkout-settings.js';
import { CheckoutSettingsDto } from './checkout-settings.dto.js';

@ApiTags('checkout')
@Controller({ path: 'checkout', version: '1' })
export class CheckoutController {
  constructor(private readonly getCheckoutSettings: GetCheckoutSettings) {}

  @Get('settings')
  @ApiOperation({
    summary: 'Fees, plus what the browser needs to tokenize a card and accept the terms',
  })
  @ApiOkResponse({ type: CheckoutSettingsDto })
  @ApiServiceUnavailableResponse({
    type: ErrorResponseDto,
    description: 'The payments provider is unreachable or slower than 5 seconds',
  })
  settings() {
    return respond(this.getCheckoutSettings.execute());
  }
}
