import { Global, Module } from '@nestjs/common';
import { AutoNotificationService } from './auto-notification.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, AutoNotificationService],
  exports: [NotificationsService, AutoNotificationService],
})
export class NotificationsModule {}
