import { Module } from '@nestjs/common';
import { WorkersModule } from '../../queue/workers/workers.module';
import { EcommerceModule } from '../ecommerce/ecommerce.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import {
  GuideInteractionsController,
  OrgArticlesController,
  PortalArticlesController,
} from './articles-editorial.controller';
import { ArticlesEditorialService } from './articles-editorial.service';
import { PlatformCmsService } from './platform-cms.service';
import { PlatformController } from './platform.controller';
import { PlatformService } from './platform.service';
import { PublicCmsController } from './public-cms.controller';

@Module({
  imports: [WorkersModule, SubscriptionsModule, EcommerceModule],
  controllers: [
    PlatformController,
    PublicCmsController,
    OrgArticlesController,
    PortalArticlesController,
    GuideInteractionsController,
  ],
  providers: [PlatformService, PlatformCmsService, ArticlesEditorialService],
  exports: [PlatformService, PlatformCmsService, ArticlesEditorialService],
})
export class PlatformModule {}
