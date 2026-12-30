import { Module } from '@nestjs/common';
import { HardwareBridgeController, HardwareDevicesController } from './hardware.controller';
import { HardwareService } from './hardware.service';

@Module({
  controllers: [HardwareDevicesController, HardwareBridgeController],
  providers: [HardwareService],
  exports: [HardwareService],
})
export class HardwareModule {}
