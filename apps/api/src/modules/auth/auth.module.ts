import { Module } from '@nestjs/common';
import { AuthTransportService } from './auth-transport.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthTransportService],
  exports: [AuthService, AuthTransportService],
})
export class AuthModule {}
