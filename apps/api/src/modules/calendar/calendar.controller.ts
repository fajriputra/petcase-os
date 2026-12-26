import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  CurrentAuth,
  PrincipalSurface,
  PublicEndpoint,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext, RequestWithAuth } from '../../common/auth/auth.types';
import { PublicRateLimit } from '../../common/rate-limit/public-rate-limit.decorator';
import { GoogleCalendarCallbackDto, UpdateCalendarSettingsDto } from './calendar.dto';
import { CalendarService } from './calendar.service';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service';

@Controller()
export class CalendarController {
  constructor(
    private readonly calendarService: CalendarService,
    private readonly googleOAuth: GoogleCalendarOAuthService,
  ) {}

  @Get('calendar/connection')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  getMyConnection(@CurrentAuth() auth: AuthContext) {
    return this.calendarService.getMyConnectionStatus(auth);
  }

  @Post('calendar/feed/rotate')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  @HttpCode(HttpStatus.OK)
  rotateFeedToken(@CurrentAuth() auth: AuthContext) {
    return this.calendarService.rotateMyFeedToken(auth);
  }

  @Get('calendar/google/url')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  getGoogleConnectUrl(
    @CurrentAuth() auth: AuthContext,
    @Query('return_path') returnPath?: string,
  ) {
    return this.googleOAuth.getConnectUrl(auth, returnPath);
  }

  @Post('calendar/google/callback')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  @HttpCode(HttpStatus.OK)
  handleGoogleCallback(
    @CurrentAuth() auth: AuthContext,
    @Req() req: RequestWithAuth,
    @Body() dto: GoogleCalendarCallbackDto,
  ) {
    return this.googleOAuth.handleCallback(auth, dto, req.correlationId);
  }

  @Patch('calendar/google/settings')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  updateGoogleSettings(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UpdateCalendarSettingsDto,
  ) {
    return this.calendarService.updateGoogleSettings(
      auth,
      dto.sync_enabled,
      dto.google_calendar_id,
    );
  }

  @Delete('calendar/google')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  async disconnectGoogle(@CurrentAuth() auth: AuthContext, @Req() req: RequestWithAuth) {
    await this.googleOAuth.disconnect(auth, req.correlationId);
    return { disconnected: true };
  }

  @Get('public/calendar/feed/:token')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-cal-feed', limit: 60, windowSeconds: 60 })
  async getPublicIcsFeed(@Param('token') token: string, @Res() res: Response) {
    const ics = await this.calendarService.renderPublicIcsFeed(token);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="pawsnora-jadwal.ics"');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(ics);
  }
}
