import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentAuth, RequirePermission, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import {
  ListNotificationsQueryDto,
  SendInAppNotificationDto,
  UpdateNotificationPreferencesDto,
} from './notifications.dto';
import { NotificationsService } from './notifications.service';

@Controller()
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('notifications')
  @RouteScope('ORG_WIDE')
  @RequirePermission('notifications.read')
  listNotifications(@CurrentAuth() auth: AuthContext, @Query() query: ListNotificationsQueryDto) {
    return this.notificationsService.listInAppNotifications(auth, query);
  }

  @Patch('notifications/:id/read')
  @RouteScope('ORG_WIDE')
  @RequirePermission('notifications.read')
  markRead(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.notificationsService.markAsRead(auth, id, meta.correlationId || undefined);
  }

  @Post('notifications/read-all')
  @RouteScope('ORG_WIDE')
  @RequirePermission('notifications.read')
  @HttpCode(HttpStatus.OK)
  markAllRead(@CurrentAuth() auth: AuthContext, @RequestMeta() meta: RequestMetaContext) {
    return this.notificationsService.markAllAsRead(auth, meta.correlationId || undefined);
  }

  @Post('notifications/send-in-app')
  @RouteScope('ORG_WIDE')
  @RequirePermission('notifications.read')
  sendInApp(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: SendInAppNotificationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.notificationsService.sendInAppNotification(
      auth,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Get(['notifications/preferences', 'notification-preferences'])
  @RouteScope('ORG_WIDE')
  @RequirePermission('notifications.read')
  getPreferences(@CurrentAuth() auth: AuthContext) {
    return this.notificationsService.listPreferences(auth);
  }

  @Patch(['notifications/preferences', 'notification-preferences'])
  @RouteScope('ORG_WIDE')
  @RequirePermission('notifications.read')
  updatePreferences(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UpdateNotificationPreferencesDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.notificationsService.updatePreferences(auth, dto, meta.correlationId || undefined);
  }
}
