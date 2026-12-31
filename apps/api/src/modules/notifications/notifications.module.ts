import { Global, Module } from '@nestjs/common';
import { AutoNotificationService } from './auto-notification.service';
import { ExpoPushService } from './expo-push.service';
import { MeNotificationsController } from './me-notifications.controller';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { SocialNotificationsService } from './social-notifications.service';

@Global()
@Module({
  controllers: [NotificationsController, MeNotificationsController],
  providers: [
    NotificationsService,
    AutoNotificationService,
    ExpoPushService,
    SocialNotificationsService,
  ],
  exports: [
    NotificationsService,
    AutoNotificationService,
    ExpoPushService,
    SocialNotificationsService,
  ],
})
export class NotificationsModule {}
