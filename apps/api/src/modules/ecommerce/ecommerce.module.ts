import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { InventoryModule } from '../inventory/inventory.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { BranchShowcaseService } from './branch-showcase.service';
import { CourierGatewayAdapterService } from './courier-gateway-adapter.service';
import { EcommerceController } from './ecommerce.controller';
import { EcommerceService } from './ecommerce.service';
import { GeocodingService } from './geocoding.service';
import { GoogleReviewsSyncService } from './google-reviews-sync.service';
import { PublicDirectoryController } from './public-directory.controller';
import { PublicOrderPaymentStreamGuard } from './public-order-payment-stream.guard';
import { ShippingWebhooksController } from './shipping-webhooks.controller';

@Module({
  imports: [InventoryModule, SubscriptionsModule, FilesModule],
  controllers: [PublicDirectoryController, ShippingWebhooksController, EcommerceController],
  providers: [
    EcommerceService,
    BranchShowcaseService,
    CourierGatewayAdapterService,
    GeocodingService,
    GoogleReviewsSyncService,
    PublicOrderPaymentStreamGuard,
  ],
  exports: [
    EcommerceService,
    BranchShowcaseService,
    CourierGatewayAdapterService,
    GeocodingService,
    GoogleReviewsSyncService,
    PublicOrderPaymentStreamGuard,
  ],
})
export class EcommerceModule {}
