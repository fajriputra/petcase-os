import { Body, Controller, Delete, Get, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  CurrentAuth,
  PrincipalSurface,
  PublicEndpoint,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { PublicRateLimit } from '../../common/rate-limit/public-rate-limit.decorator';
import { RequestAccountDeletionDto, RequestEmailOtpDto, VerifyEmailOtpDto } from './privacy.dto';
import { PrivacyAccountService } from './privacy.service';

@Controller()
export class PrivacyAccountController {
  constructor(private readonly privacy: PrivacyAccountService) {}

  @Post('auth/email-otp/request')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-otp-req', limit: 5, windowSeconds: 300 })
  requestEmailOtp(@Body() dto: RequestEmailOtpDto) {
    return this.privacy.requestEmailOtp(dto);
  }

  @Post('auth/email-otp/verify')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-otp-verify', limit: 10, windowSeconds: 300 })
  verifyEmailOtp(
    @Body() dto: VerifyEmailOtpDto,
    @RequestMeta() meta: RequestMetaContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.privacy.verifyEmailOtp(dto, meta, res);
  }

  @Get('me/account-deletion')
  @RouteScope('AUTH_ONLY')
  @PrincipalSurface('ANY')
  getAccountDeletion(@CurrentAuth() auth: AuthContext) {
    return this.privacy.getAccountDeletionStatus(auth);
  }

  @Post('me/account-deletion')
  @RouteScope('AUTH_ONLY')
  @PrincipalSurface('ANY')
  requestAccountDeletion(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: RequestAccountDeletionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.privacy.requestAccountDeletion(auth, dto, meta.correlationId);
  }

  @Delete('me/account-deletion')
  @RouteScope('AUTH_ONLY')
  @PrincipalSurface('ANY')
  cancelAccountDeletion(@CurrentAuth() auth: AuthContext, @RequestMeta() meta: RequestMetaContext) {
    return this.privacy.cancelAccountDeletion(auth, meta.correlationId);
  }
}
