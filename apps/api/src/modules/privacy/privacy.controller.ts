import { Body, Controller, Delete, Get, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentAuth, PublicEndpoint, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { RequestAccountDeletionDto, RequestEmailOtpDto, VerifyEmailOtpDto } from './privacy.dto';
import { PrivacyAccountService } from './privacy.service';

@Controller()
export class PrivacyAccountController {
  constructor(private readonly privacy: PrivacyAccountService) {}

  @Post('auth/email-otp/request')
  @PublicEndpoint()
  requestEmailOtp(@Body() dto: RequestEmailOtpDto) {
    return this.privacy.requestEmailOtp(dto);
  }

  @Post('auth/email-otp/verify')
  @PublicEndpoint()
  verifyEmailOtp(
    @Body() dto: VerifyEmailOtpDto,
    @RequestMeta() meta: RequestMetaContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.privacy.verifyEmailOtp(dto, meta, res);
  }

  @Get('me/account-deletion')
  @RouteScope('AUTH_ONLY')
  getAccountDeletion(@CurrentAuth() auth: AuthContext) {
    return this.privacy.getAccountDeletionStatus(auth);
  }

  @Post('me/account-deletion')
  @RouteScope('AUTH_ONLY')
  requestAccountDeletion(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: RequestAccountDeletionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.privacy.requestAccountDeletion(auth, dto, meta.correlationId);
  }

  @Delete('me/account-deletion')
  @RouteScope('AUTH_ONLY')
  cancelAccountDeletion(@CurrentAuth() auth: AuthContext, @RequestMeta() meta: RequestMetaContext) {
    return this.privacy.cancelAccountDeletion(auth, meta.correlationId);
  }
}
