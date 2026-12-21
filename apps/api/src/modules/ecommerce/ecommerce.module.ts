import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { CourierGatewayAdapterService } from './courier-gateway-adapter.service';
import { EcommerceController } from './ecommerce.controller';
import { EcommerceService } from './ecommerce.service';
import { GoogleReviewsSyncService } from './google-reviews-sync.service';
import { PublicDirectoryController } from './public-directory.controller';

@Module({
  imports: [InventoryModule, SubscriptionsModule],
  controllers: [PublicDirectoryController, EcommerceController],
  providers: [EcommerceService, CourierGatewayAdapterService, GoogleReviewsSyncService],
  exports: [EcommerceService, CourierGatewayAdapterService, GoogleReviewsSyncService],
})
export class EcommerceModule {}
