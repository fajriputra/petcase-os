import { Module } from '@nestjs/common';
import { BoardingService } from './boarding.service';
import { PetServicesController } from './pet-services.controller';
import { PetServicesService } from './pet-services.service';

@Module({
  controllers: [PetServicesController],
  providers: [BoardingService, PetServicesService],
  exports: [BoardingService, PetServicesService],
})
export class PetServicesModule {}
