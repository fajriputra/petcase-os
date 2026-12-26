import { Global, Module } from '@nestjs/common';
import { CalendarController } from './calendar.controller';
import { CalendarSyncService } from './calendar-sync.service';
import { CalendarService } from './calendar.service';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service';

@Global()
@Module({
  controllers: [CalendarController],
  providers: [CalendarService, GoogleCalendarOAuthService, CalendarSyncService],
  exports: [CalendarService, GoogleCalendarOAuthService, CalendarSyncService],
})
export class CalendarModule {}
