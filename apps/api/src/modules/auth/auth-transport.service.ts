import { HttpStatus, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { parseCookieHeader } from '../../common/security/crypto.util';
import { AppConfigService } from '../../config/app-config.service';
import type {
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
import { AuthService } from './auth.service';
import type { SessionTokensResult } from './auth.types';

/**
 * Lapisan layanan transport HTTP untuk autentikasi (Cookie, CSRF, Origin, dan Bearer)
 * agar AuthController murni hanya memanggil service tanpa logika apapun.
 */
@Injectable()
export class AuthTransportService {
  constructor(
    private readonly authService: AuthService,
    private readonly config: AppConfigService,
  ) {}

  async register(dto: RegisterDto, meta: RequestMetaContext) {
    return this.authService.register(dto, {
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId || undefined,
    });
  }

  async verifyEmail(dto: VerifyEmailDto, meta: RequestMetaContext, res: Response) {
    const result = await this.authService.verifyEmail(dto.token, {
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId || undefined,
    });

    if (result.auto_logged_in && result.tokens) {
      if ((dto.transport ?? 'COOKIE') === 'COOKIE') {
        this.setAuthCookies(res, result.tokens);
        return {
          verified: result.verified,
          principal_type: result.principal_type,
          email: result.email,
          auto_logged_in: true,
          redirect_to: result.redirect_to,
          user: result.tokens.user,
          csrf_token: result.tokens.csrfToken,
        };
      }
      return {
        verified: result.verified,
        principal_type: result.principal_type,
        email: result.email,
        auto_logged_in: true,
        redirect_to: result.redirect_to,
        user: result.tokens.user,
        access_token: result.tokens.accessToken,
        refresh_token: result.tokens.refreshToken,
      };
    }

    return {
      verified: result.verified,
      principal_type: result.principal_type,
      email: result.email,
      auto_logged_in: false,
      redirect_to: result.redirect_to,
    };
  }

  resendVerificationPublic(dto: ResendVerificationPublicDto) {
    return this.authService.resendVerificationPublic(dto);
  }

  resendVerification(auth: AuthContext) {
    return this.authService.resendVerification(auth);
  }

  async login(dto: LoginDto, meta: RequestMetaContext, res: Response) {
    const result = await this.authService.login(dto, {
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId || undefined,
    });

    if (result.mfa_required) {
      return {
        user: result.user,
        mfa_required: true,
        mfa_challenge_token: result.mfa_challenge_token,
      };
    }

    if ((dto.transport ?? 'COOKIE') === 'COOKIE') {
      this.setAuthCookies(res, result.tokens);
      return {
        user: result.tokens.user,
        mfa_required: false,
        csrf_token: result.tokens.csrfToken,
      };
    }

    return {
      user: result.tokens.user,
      mfa_required: false,
      access_token: result.tokens.accessToken,
      refresh_token: result.tokens.refreshToken,
    };
  }

  async verifyMfa(dto: MfaVerifyDto, meta: RequestMetaContext, res: Response) {
    const tokens = await this.authService.verifyMfaLogin(dto, {
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId || undefined,
    });

    if ((dto.transport ?? 'COOKIE') === 'COOKIE') {
      this.setAuthCookies(res, tokens);
      return { user: tokens.user, csrf_token: tokens.csrfToken };
    }

    return {
      user: tokens.user,
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
    };
  }

  async refresh(dto: RefreshTokenDto, meta: RequestMetaContext, res: Response) {
    const cookies = parseCookieHeader(meta.cookieHeader);
    const isBearerBody = Boolean(dto.refresh_token);

    if (!isBearerBody) {
      const csrfHeader = meta.csrfToken?.trim();
      const csrfCookie = cookies['pc_csrf']?.trim();
      if (!csrfHeader || !csrfCookie || csrfHeader !== csrfCookie) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'CSRF_TOKEN_INVALID',
          message: 'Header X-CSRF-Token wajib valid untuk rotasi sesi cookie.',
        });
      }
      if (meta.origin && !this.config.corsOrigins.includes(meta.origin)) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'CSRF_TOKEN_INVALID',
          message: 'Origin permintaan refresh tidak diizinkan.',
        });
      }
    }

    const rawRefresh = dto.refresh_token ?? cookies['pc_refresh'];
    const tokens = await this.authService.refresh(rawRefresh, {
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId || undefined,
    });

    if (!isBearerBody) {
      this.setAuthCookies(res, tokens);
      return { user: tokens.user, csrf_token: tokens.csrfToken };
    }

    return {
      user: tokens.user,
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
    };
  }

  async logout(auth: AuthContext, meta: RequestMetaContext, res: Response) {
    const data = await this.authService.logout(auth, {
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId || undefined,
    });
    const isSecure = this.resolveCookieSecure();
    res.clearCookie('pc_access', {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      path: '/',
    });
    res.clearCookie('pc_refresh', {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      path: '/api/v1/auth',
    });
    res.clearCookie('pc_csrf', {
      httpOnly: false,
      secure: isSecure,
      sameSite: 'lax',
      path: '/',
    });
    return data;
  }

  forgotPassword(dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  resetPassword(dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  getMe(auth: AuthContext) {
    return this.authService.getMe(auth);
  }

  enrollMfa(auth: AuthContext) {
    return this.authService.enrollMfa(auth);
  }

  async confirmMfa(auth: AuthContext, dto: MfaConfirmDto, meta: RequestMetaContext, res: Response) {
    const result = await this.authService.confirmMfa(auth, dto.code, {
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId || undefined,
    });

    if (auth.transport === 'COOKIE') {
      this.setAuthCookies(res, result.tokens);
      return {
        mfa_enabled: result.mfa_enabled,
        mfa_verified: result.mfa_verified,
        csrf_token: result.tokens.csrfToken,
      };
    }

    return {
      mfa_enabled: result.mfa_enabled,
      mfa_verified: result.mfa_verified,
      access_token: result.tokens.accessToken,
      refresh_token: result.tokens.refreshToken,
    };
  }

  getMyOrganizations(auth: AuthContext) {
    return this.authService.getMyOrganizations(auth);
  }

  listDeviceTokens(auth: AuthContext) {
    return this.authService.listDeviceTokens(auth);
  }

  registerDeviceToken(auth: AuthContext, dto: RegisterDeviceTokenDto) {
    return this.authService.registerDeviceToken(auth, dto);
  }

  deleteDeviceToken(auth: AuthContext, deviceId: string) {
    return this.authService.deleteDeviceToken(auth, deviceId);
  }

  getGoogleOAuthUrl(accountType?: string, client?: string, codeChallenge?: string) {
    return this.authService.getGoogleOAuthUrl(accountType, client, codeChallenge);
  }

  async handleGoogleOAuthCallback(
    dto: GoogleOAuthCallbackDto,
    meta: RequestMetaContext,
    res: Response,
  ) {
    const result = await this.authService.handleGoogleOAuthCallback(dto, {
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId || undefined,
    });

    if ((dto.transport ?? 'COOKIE') === 'COOKIE') {
      this.setAuthCookies(res, result.tokens);
      return {
        user: result.tokens.user,
        is_new_user: result.is_new_user,
        auth_mode: result.auth_mode,
        csrf_token: result.tokens.csrfToken,
      };
    }

    return {
      user: result.tokens.user,
      is_new_user: result.is_new_user,
      auth_mode: result.auth_mode,
      access_token: result.tokens.accessToken,
      refresh_token: result.tokens.refreshToken,
    };
  }

  getPasskeyRegisterOptions(auth: AuthContext) {
    return this.authService.getPasskeyRegisterOptions(auth);
  }

  verifyPasskeyRegister(
    auth: AuthContext,
    dto: PasskeyRegisterVerifyDto,
    meta: RequestMetaContext,
  ) {
    return this.authService.verifyPasskeyRegister(auth, dto, {
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId || undefined,
    });
  }

  listPasskeys(auth: AuthContext) {
    return this.authService.listPasskeys(auth);
  }

  deletePasskey(auth: AuthContext, passkeyId: string, meta: RequestMetaContext) {
    return this.authService.deletePasskey(auth, passkeyId, {
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId || undefined,
    });
  }

  getPasskeyLoginOptions(dto: PasskeyLoginOptionsDto) {
    return this.authService.getPasskeyLoginOptions(dto);
  }

  async verifyPasskeyLogin(dto: PasskeyLoginVerifyDto, meta: RequestMetaContext, res: Response) {
    const tokens = await this.authService.verifyPasskeyLogin(dto, {
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId || undefined,
    });

    if ((dto.transport ?? 'COOKIE') === 'COOKIE') {
      this.setAuthCookies(res, tokens);
      return {
        user: tokens.user,
        csrf_token: tokens.csrfToken,
      };
    }

    return {
      user: tokens.user,
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
    };
  }

  private resolveCookieSecure(): boolean {
    const cookieSecureOverride = this.config.get('COOKIE_SECURE');
    return cookieSecureOverride !== undefined
      ? cookieSecureOverride
      : this.config.get('WEB_BASE_URL').startsWith('https://');
  }

  setAuthCookies(res: Response, tokens: SessionTokensResult): void {
    const isSecure = this.resolveCookieSecure();
    res.cookie('pc_access', tokens.accessToken, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      path: '/',
      maxAge: 15 * 60 * 1000,
    });
    res.cookie('pc_refresh', tokens.refreshToken, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      path: '/api/v1/auth',
      maxAge: 14 * 24 * 60 * 60 * 1000,
    });
    res.cookie('pc_csrf', tokens.csrfToken, {
      httpOnly: false,
      secure: isSecure,
      sameSite: 'lax',
      path: '/',
      maxAge: 14 * 24 * 60 * 60 * 1000,
    });
  }
}
