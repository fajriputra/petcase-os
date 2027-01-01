import { Body, Controller, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { PublicEndpoint } from '../../common/auth/auth.decorators';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { EcommerceService } from './ecommerce.service';
import type { BiteshipWebhookPayload } from './ecommerce.types';

/**
 * Endpoint kanonis webhook kurir pengiriman (selaras dengan `/api/v1/webhooks/payments/:provider`).
 * Alias lama `/api/v1/public/webhooks/shipping/biteship` tetap aktif di `PublicDirectoryController`.
 */
@Controller('webhooks/shipping')
export class ShippingWebhooksController {
  constructor(private readonly ecommerce: EcommerceService) {}

  @Post('biteship')
  @PublicEndpoint()
  @HttpCode(HttpStatus.OK)
  handleBiteshipWebhook(
    @Body() body: BiteshipWebhookPayload | undefined,
    @RequestMeta() meta: RequestMetaContext,
    @Query('token') token?: string,
  ) {
    return this.ecommerce.handleBiteshipWebhook(body, meta, token);
  }
}
