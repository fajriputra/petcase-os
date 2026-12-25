import { Module } from '@nestjs/common';
import { WorkersModule } from '../../queue/workers/workers.module';
import { EcommerceModule } from '../ecommerce/ecommerce.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { PlatformCmsService } from './platform-cms.service';
import { PlatformController } from './platform.controller';
import { PlatformService } from './platform.service';
import { PublicCmsController } from './public-cms.controller';

@Module({
  imports: [WorkersModule, SubscriptionsModule, EcommerceModule],
  controllers: [PlatformController, PublicCmsController],
  providers: [PlatformService, PlatformCmsService],
  exports: [PlatformService, PlatformCmsService],
})
export class PlatformModule {}
