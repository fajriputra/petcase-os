import { Module } from '@nestjs/common';
import { HospitalAdvancedController } from './hospital-advanced.controller';
import { HospitalAdvancedService } from './hospital-advanced.service';

@Module({
  controllers: [HospitalAdvancedController],
  providers: [HospitalAdvancedService],
  exports: [HospitalAdvancedService],
})
export class HospitalAdvancedModule {}
