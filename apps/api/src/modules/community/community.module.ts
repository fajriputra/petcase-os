import { Module } from '@nestjs/common';
import { EcommerceModule } from '../ecommerce/ecommerce.module';
import {
  CommunityController,
  PlatformCommunityModerationController,
  PublicCommunityController,
} from './community.controller';
import { CommunityIdentityService } from './community.identity.service';
import { CommunityService } from './community.service';

@Module({
  imports: [EcommerceModule],
  controllers: [
    PublicCommunityController,
    CommunityController,
    PlatformCommunityModerationController,
  ],
  providers: [CommunityIdentityService, CommunityService],
  exports: [CommunityIdentityService, CommunityService],
})
export class CommunityModule {}
