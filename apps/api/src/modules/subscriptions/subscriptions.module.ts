import { Module } from '@nestjs/common';
import { PaymentGatewayAdapterService } from './payment-gateway-adapter.service';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, PaymentGatewayAdapterService],
  exports: [SubscriptionsService, PaymentGatewayAdapterService],
})
export class SubscriptionsModule {}
