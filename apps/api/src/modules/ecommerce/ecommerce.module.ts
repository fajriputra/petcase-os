import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { InventoryModule } from '../inventory/inventory.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { BranchShowcaseService } from './branch-showcase.service';
import { CourierGatewayAdapterService } from './courier-gateway-adapter.service';
import { EcommerceController } from './ecommerce.controller';
import { EcommerceService } from './ecommerce.service';
import { GoogleReviewsSyncService } from './google-reviews-sync.service';
import { PublicDirectoryController } from './public-directory.controller';

@Module({
  imports: [InventoryModule, SubscriptionsModule, FilesModule],
  controllers: [PublicDirectoryController, EcommerceController],
  providers: [
    EcommerceService,
    BranchShowcaseService,
    CourierGatewayAdapterService,
    GoogleReviewsSyncService,
  ],
  exports: [
    EcommerceService,
    BranchShowcaseService,
    CourierGatewayAdapterService,
    GoogleReviewsSyncService,
  ],
})
export class EcommerceModule {}
