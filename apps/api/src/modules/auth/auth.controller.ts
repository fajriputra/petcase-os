import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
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
import { AuthTransportService } from './auth-transport.service';
import {
  ForgotPasswordDto,
  GoogleOAuthCallbackDto,
  LoginDto,
  MfaConfirmDto,
  MfaVerifyDto,
  PasskeyLoginOptionsDto,
  PasskeyLoginVerifyDto,
  PasskeyRegisterVerifyDto,
  RefreshTokenDto,
  RegisterDeviceTokenDto,
  RegisterDto,
  ResendVerificationPublicDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './auth.dto';

@Controller()
export class AuthController {
  constructor(private readonly authTransport: AuthTransportService) {}

  @Post('auth/register')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-register', limit: 10, windowSeconds: 300 })
  register(@Body() dto: RegisterDto, @RequestMeta() meta: RequestMetaContext) {
    return this.authTransport.register(dto, meta);
  }

  @Post('auth/verify-email')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-verify-email', limit: 20, windowSeconds: 300 })
  @HttpCode(HttpStatus.OK)
  verifyEmail(
    @Body() dto: VerifyEmailDto,
    @RequestMeta() meta: RequestMetaContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authTransport.verifyEmail(dto, meta, res);
  }

  @Post('auth/resend-verification-public')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-resend-verify', limit: 5, windowSeconds: 300 })
  @HttpCode(HttpStatus.OK)
  resendVerificationPublic(@Body() dto: ResendVerificationPublicDto) {
    return this.authTransport.resendVerificationPublic(dto);
  }

  @Post('auth/resend-verification')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  @HttpCode(HttpStatus.OK)
  resendVerification(@CurrentAuth() auth: AuthContext) {
    return this.authTransport.resendVerification(auth);
  }

  @Post('auth/login')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-login', limit: 20, windowSeconds: 300 })
  @HttpCode(HttpStatus.OK)
  login(
    @Body() dto: LoginDto,
    @RequestMeta() meta: RequestMetaContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authTransport.login(dto, meta, res);
  }

  @Post('auth/mfa/verify')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-mfa-verify', limit: 10, windowSeconds: 300 })
  @HttpCode(HttpStatus.OK)
  verifyMfa(
    @Body() dto: MfaVerifyDto,
    @RequestMeta() meta: RequestMetaContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authTransport.verifyMfa(dto, meta, res);
  }

  @Post('auth/refresh')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-refresh', limit: 60, windowSeconds: 300 })
  @HttpCode(HttpStatus.OK)
  refresh(
    @Body() dto: RefreshTokenDto,
    @RequestMeta() meta: RequestMetaContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authTransport.refresh(dto, meta, res);
  }

  @Post('auth/logout')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  @HttpCode(HttpStatus.OK)
  logout(
    @CurrentAuth() auth: AuthContext,
    @RequestMeta() meta: RequestMetaContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authTransport.logout(auth, meta, res);
  }

  @Post('auth/forgot-password')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-forgot-password', limit: 8, windowSeconds: 300 })
  @HttpCode(HttpStatus.OK)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authTransport.forgotPassword(dto);
  }

  @Post('auth/reset-password')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-reset-password', limit: 10, windowSeconds: 300 })
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authTransport.resetPassword(dto);
  }

  @Get('me')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  getMe(@CurrentAuth() auth: AuthContext) {
    return this.authTransport.getMe(auth);
  }

  @Get('auth/me')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  getAuthMe(@CurrentAuth() auth: AuthContext) {
    return this.authTransport.getMe(auth);
  }

  @Get('auth/oauth/google/url')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-oauth-url', limit: 30, windowSeconds: 300 })
  getGoogleOAuthUrl(
    @Query('account_type') accountType?: string,
    @Query('client') client?: string,
    @Query('code_challenge') codeChallenge?: string,
  ) {
    return this.authTransport.getGoogleOAuthUrl(accountType, client, codeChallenge);
  }

  @Post('auth/oauth/google/callback')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-oauth-cb', limit: 20, windowSeconds: 300 })
  @HttpCode(HttpStatus.OK)
  googleOAuthCallback(
    @Body() dto: GoogleOAuthCallbackDto,
    @RequestMeta() meta: RequestMetaContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authTransport.handleGoogleOAuthCallback(dto, meta, res);
  }

  @Post('auth/passkeys/register/options')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  @HttpCode(HttpStatus.OK)
  getPasskeyRegisterOptions(@CurrentAuth() auth: AuthContext) {
    return this.authTransport.getPasskeyRegisterOptions(auth);
  }

  @Post('auth/passkeys/register/verify')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  verifyPasskeyRegister(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: PasskeyRegisterVerifyDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.authTransport.verifyPasskeyRegister(auth, dto, meta);
  }

  @Get('auth/passkeys')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  listPasskeys(@CurrentAuth() auth: AuthContext) {
    return this.authTransport.listPasskeys(auth);
  }

  @Delete('auth/passkeys/:id')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  deletePasskey(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.authTransport.deletePasskey(auth, id, meta);
  }

  @Post('auth/passkeys/login/options')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-passkey-opt', limit: 20, windowSeconds: 300 })
  @HttpCode(HttpStatus.OK)
  getPasskeyLoginOptions(@Body() dto: PasskeyLoginOptionsDto) {
    return this.authTransport.getPasskeyLoginOptions(dto);
  }

  @Post('auth/passkeys/login/verify')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'auth-passkey-verify', limit: 20, windowSeconds: 300 })
  @HttpCode(HttpStatus.OK)
  verifyPasskeyLogin(
    @Body() dto: PasskeyLoginVerifyDto,
    @RequestMeta() meta: RequestMetaContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authTransport.verifyPasskeyLogin(dto, meta, res);
  }

  @Post('me/mfa/enroll')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  enrollMfa(@CurrentAuth() auth: AuthContext) {
    return this.authTransport.enrollMfa(auth);
  }

  @Post('me/mfa/confirm')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  @HttpCode(HttpStatus.OK)
  confirmMfa(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: MfaConfirmDto,
    @RequestMeta() meta: RequestMetaContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authTransport.confirmMfa(auth, dto, meta, res);
  }

  @Get('me/organizations')
  @RouteScope('AUTH_ONLY')
  getMyOrganizations(@CurrentAuth() auth: AuthContext) {
    return this.authTransport.getMyOrganizations(auth);
  }

  @Get('me/devices')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  listMyDevices(@CurrentAuth() auth: AuthContext) {
    return this.authTransport.listDeviceTokens(auth);
  }

  @Post('me/devices')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  @HttpCode(HttpStatus.OK)
  registerMyDevice(@CurrentAuth() auth: AuthContext, @Body() dto: RegisterDeviceTokenDto) {
    return this.authTransport.registerDeviceToken(auth, dto);
  }

  @Delete('me/devices/:id')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  @HttpCode(HttpStatus.OK)
  deleteMyDevice(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.authTransport.deleteDeviceToken(auth, id);
  }
}
