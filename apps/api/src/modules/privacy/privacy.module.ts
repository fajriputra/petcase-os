import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrivacyAccountController } from './privacy.controller';
import { PrivacyAccountService } from './privacy.service';

@Module({
  imports: [AuthModule],
  controllers: [PrivacyAccountController],
  providers: [PrivacyAccountService],
  exports: [PrivacyAccountService],
})
export class PrivacyAccountModule {}
