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
  Put,
  Query,
} from '@nestjs/common';
import { CurrentAuth, PrincipalSurface, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import {
  ListMeNotificationsQueryDto,
  UpdateSocialNotificationPreferencesDto,
} from './social-notifications.dto';
import { SocialNotificationsService } from './social-notifications.service';

@Controller('me')
@PrincipalSurface('ANY')
@RouteScope('AUTH_ONLY')
export class MeNotificationsController {
  constructor(private readonly socialNotifications: SocialNotificationsService) {}

  @Get('notifications')
  listMyNotifications(
    @CurrentAuth() auth: AuthContext,
    @Query() query: ListMeNotificationsQueryDto,
  ) {
    return this.socialNotifications.listMyNotifications(auth, query);
  }

  @Patch('notifications/:id/read')
  markOneRead(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.socialNotifications.markOneRead(auth, id);
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.OK)
  markAllRead(@CurrentAuth() auth: AuthContext) {
    return this.socialNotifications.markAllRead(auth);
  }

  @Get('notification-preferences')
  getPreferences(@CurrentAuth() auth: AuthContext) {
    return this.socialNotifications.getPreferences(auth);
  }

  @Put('notification-preferences')
  updatePreferences(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UpdateSocialNotificationPreferencesDto,
  ) {
    return this.socialNotifications.updatePreferences(auth, dto);
  }
}
