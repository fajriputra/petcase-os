import { Module } from '@nestjs/common';
import { PortalModule } from '../portal/portal.module';
import { AuthTransportService } from './auth-transport.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  imports: [PortalModule],
  controllers: [AuthController],
  providers: [AuthService, AuthTransportService],
  exports: [AuthService, AuthTransportService],
})
export class AuthModule {}
