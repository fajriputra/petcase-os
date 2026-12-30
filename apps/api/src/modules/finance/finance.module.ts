import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { InventoryModule } from '../inventory/inventory.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { BillingIntegrationService } from './billing-integration.service';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { LoyaltyService } from './loyalty.service';

@Module({
  imports: [FilesModule, InventoryModule, SubscriptionsModule],
  controllers: [FinanceController],
  providers: [FinanceService, LoyaltyService, BillingIntegrationService],
  exports: [FinanceService, LoyaltyService, BillingIntegrationService],
})
export class FinanceModule {}
