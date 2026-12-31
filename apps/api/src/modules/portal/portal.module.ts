import { Module } from '@nestjs/common';
import { EcommerceModule } from '../ecommerce/ecommerce.module';
import { PortalCheckinQrService } from './portal-checkin-qr.service';
import { PortalPersonalPetsController } from './portal-personal-pets.controller';
import { PortalPersonalPetsService } from './portal-personal-pets.service';
import { PortalSyncService } from './portal-sync.service';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';

@Module({
  imports: [EcommerceModule],
  controllers: [PortalController, PortalPersonalPetsController],
  providers: [
    PortalService,
    PortalSyncService,
    PortalPersonalPetsService,
    PortalCheckinQrService,
  ],
  exports: [
    PortalService,
    PortalSyncService,
    PortalPersonalPetsService,
    PortalCheckinQrService,
  ],
})
export class PortalModule {}
