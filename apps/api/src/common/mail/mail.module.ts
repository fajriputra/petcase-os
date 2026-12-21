import { Global, Module } from '@nestjs/common';
import { AccountEmailService } from './account-email.service';
import { MailService } from './mail.service';

@Global()
@Module({
  providers: [MailService, AccountEmailService],
  exports: [MailService, AccountEmailService],
})
export class MailModule {}
