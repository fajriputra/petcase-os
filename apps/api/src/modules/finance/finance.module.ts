import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { LoyaltyService } from './loyalty.service';

@Module({
  imports: [InventoryModule, SubscriptionsModule],
  controllers: [FinanceController],
  providers: [FinanceService, LoyaltyService],
  exports: [FinanceService, LoyaltyService],
})
export class FinanceModule {}
