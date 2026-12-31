import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { PortalModule } from '../portal/portal.module';
import { PatientsCheckinQrController } from './patients-checkin-qr.controller';
import { PatientsController } from './patients.controller';
import { PatientsService } from './patients.service';

@Module({
  imports: [FilesModule, PortalModule],
  controllers: [PatientsController, PatientsCheckinQrController],
  providers: [PatientsService],
  exports: [PatientsService],
})
export class PatientsModule {}
