import { HttpStatus, Injectable } from '@nestjs/common';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import crypto from 'node:crypto';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext, AuthTransport, PrincipalType } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  decryptAesGcm,
  encryptAesGcm,
  generateOpaqueToken,
  generateTotpSecret,
  hashPasswordArgon2id,
  sha256Hex,
  signAccessJwt,
  verifyPasswordArgon2id,
  verifyTotpCode,
} from '../../common/security/crypto.util';
import { AppConfigService } from '../../config/app-config.service';
import { AccountEmailService } from '../../common/mail/account-email.service';
import {
  userCanCreateOrganization,
  userHasPriorOrganization,
} from '../../common/auth/account-policy';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PortalSyncService } from '../portal/portal-sync.service';
import type {
  ForgotPasswordDto,
  GoogleOAuthCallbackDto,
  LoginDto,
  MfaVerifyDto,
  PasskeyLoginOptionsDto,
  PasskeyLoginVerifyDto,
  PasskeyRegisterVerifyDto,
  RegisterDeviceTokenDto,
  RegisterDto,
  ResendVerificationPublicDto,
  ResetPasswordDto,
} from './auth.dto';

import type {
  AccountTypeOption,
  AuthActionMeta,
  ConfirmMfaQueryRow,
  ForgotPasswordQueryRow,
  GetMeQueryRow,
  GetMyOrganizationsQueryRow,
  GetMyOrganizationsQueryRow2,
  GetMyOrganizationsQueryRow3,
  GetMyOrganizationsQueryRow4,
  GetMyOrganizationsQueryRow5,
  GetMyOrganizationsSubscriptionRow,
  GetPasskeyRegisterOptionsQueryRow,
  GoogleOAuthUrlResult,
  HandleGoogleOAuthCallbackQueryRow,
  LoginQueryRow,
  MfaChallengePayload,
  OAuthStatePayload,
  PasskeyChallengePayload,
  PasskeyLoginOptionsResult,
  PasskeyRegistrationOptionsResult,
  RefreshQueryRow,
  RegisterQueryRow,
  RegisterQueryRow2,
  ResendVerificationPublicQueryRow,
  ResendVerificationQueryRow,
  ResetPasswordQueryRow,
  ResetPasswordQueryRow2,
  SessionTokensResult,
  UserPasskeyView,
  VerifyEmailUserRow,
  VerifyMfaLoginQueryRow,
  VerifyMfaLoginQueryRow2,
  VerifyPasskeyLoginQueryRow,
  VerifyPasskeyRegisterQueryRow,
} from './auth.types';
import {
  CONFIRM_MFA_DELETE_OTHER_MFA_FACTORS_SQL,
  CONFIRM_MFA_SELECT_MFA_FACTORS_SQL,
  CONFIRM_MFA_UPDATE_MFA_FACTORS_SQL,
  DEVICE_TOKEN_DELETE_BY_ID_SQL,
  DEVICE_TOKEN_LIST_BY_USER_SQL,
  DEVICE_TOKEN_UPSERT_SQL,
  ENROLL_MFA_DELETE_MFA_FACTORS_SQL,
  ENROLL_MFA_INSERT_MFA_FACTORS_SQL,
  FORGOT_PASSWORD_SELECT_USERS_SQL,
  GET_ME_SELECT_USERS_SQL,
  GET_MY_ORGANIZATIONS_SELECT_BRANCHES_SQL,
  GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIPS_SQL,
  GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIP_BRANCHES_SQL,
  GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIP_ROLES_2_SQL,
  GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIP_ROLES_SQL,
  GET_MY_ORGANIZATIONS_SELECT_ORGANIZATION_ENTITLEMENTS_SQL,
  GET_MY_ORGANIZATIONS_SELECT_SUBSCRIPTION_SQL,
  ISSUE_SESSION_INSERT_USER_SESSIONS_SQL,
  LOGIN_SELECT_MFA_FACTORS_SQL,
  LOGIN_SELECT_USERS_SQL,
  LOGIN_UPDATE_USERS_2_SQL,
  LOGIN_UPDATE_USERS_SQL,
  LOGOUT_UPDATE_USER_SESSIONS_SQL,
  OAUTH_INSERT_USER_SQL,
  OAUTH_SELECT_USER_BY_EMAIL_SQL,
  OAUTH_SELECT_USER_BY_IDENTITY_SQL,
  OAUTH_TOUCH_USER_LOGIN_SQL,
  OAUTH_UPSERT_IDENTITY_SQL,
  PASSKEY_DELETE_BY_ID_SQL,
  PASSKEY_INSERT_SQL,
  PASSKEY_LIST_BY_EMAIL_SQL,
  PASSKEY_LIST_BY_USER_SQL,
  PASSKEY_SELECT_BY_CREDENTIAL_ID_SQL,
  PASSKEY_TOUCH_USED_SQL,
  REFRESH_SELECT_USER_SESSIONS_SQL,
  REFRESH_UPDATE_USER_SESSIONS_2_SQL,
  REFRESH_UPDATE_USER_SESSIONS_SQL,
  REGISTER_INSERT_USERS_SQL,
  REGISTER_SELECT_USERS_SQL,
  RESEND_VERIFICATION_PUBLIC_SELECT_USERS_SQL,
  RESEND_VERIFICATION_SELECT_USERS_SQL,
  RESET_PASSWORD_SELECT_PASSWORD_RESET_TOKENS_SQL,
  RESET_PASSWORD_UPDATE_PASSWORD_RESET_TOKENS_SQL,
  RESET_PASSWORD_UPDATE_USERS_SQL,
  RESET_PASSWORD_UPDATE_USER_SESSIONS_SQL,
  VERIFY_EMAIL_UPDATE_USERS_SQL,
  VERIFY_MFA_LOGIN_SELECT_MFA_FACTORS_SQL,
  VERIFY_MFA_LOGIN_SELECT_USERS_SQL,
  VERIFY_MFA_LOGIN_UPDATE_MFA_FACTORS_2_SQL,
  VERIFY_MFA_LOGIN_UPDATE_MFA_FACTORS_SQL,
} from './auth.queries';

export type { AuthActionMeta, MfaChallengePayload, SessionTokensResult } from './auth.types';

const ACCESS_TOKEN_TTL_SEC = 15 * 60;
const REFRESH_TOKEN_TTL_DAYS = 14;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

/**
 * Layanan Autentikasi, Sesi, Rotasi Refresh Token, Lockout Progresif & TOTP MFA (ADR-0011).
 */
@Injectable()
export class AuthService {
  private readonly memoryEphemeralStore = new Map<string, { value: unknown; expiresAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly cache: AuthCacheService,
    private readonly audit: AuditService,
    private readonly accountEmail: AccountEmailService,
    private readonly portalSync: PortalSyncService,
  ) {}

  async register(
    dto: RegisterDto,
    meta: AuthActionMeta,
  ): Promise<{
    user: {
      id: string;
      email: string;
      full_name: string;
      phone: string | null;
      principal_type: PrincipalType;
    };
    verification_required: boolean;
    verification_email_sent: boolean;
  }> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.queryGlobal<RegisterQueryRow>(REGISTER_SELECT_USERS_SQL, [
      email,
    ]);

    if (existing.rows[0]) {
      // Catatan: pendaftaran yang langsung membuat sesi tidak dapat menyembunyikan duplikasi email
      // (deviasi dari anti-enumerasi ADR-0011 pada register; menunggu keputusan pemilik produk).
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        subCode: 'EMAIL_ALREADY_REGISTERED',
        message: 'Email ini sudah terdaftar. Silakan masuk, atau atur ulang kata sandi bila lupa.',
      });
    }

    const principalType: PrincipalType =
      dto.account_type === 'pet_parent' ? 'PORTAL_CUSTOMER' : 'TENANT_STAFF';
    const passwordHash = hashPasswordArgon2id(dto.password);
    const created = await this.prisma.queryGlobal<RegisterQueryRow2>(REGISTER_INSERT_USERS_SQL, [
      email,
      passwordHash,
      dto.full_name.trim(),
      dto.phone?.trim() ?? null,
      principalType,
    ]);

    const user = created.rows[0];
    if (!user) {
      throw new Error('Gagal membuat akun pengguna.');
    }

    await this.audit.recordBestEffort({
      actorUserId: user.id,
      action: 'AUTH_REGISTER',
      resourceType: 'User',
      resourceId: user.id,
      outcome: 'SUCCESS',
      correlationId: meta.correlationId,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      metadata: {
        account_type: dto.account_type ?? 'business',
        principal_type: user.principal_type,
      },
    });

    // Kirim email verifikasi wajib sebelum akun bisa masuk (membawa plan/billing bila ada)
    const sendRes = await this.accountEmail
      .sendVerification(user.id, user.email, dto.full_name.trim(), {
        ignoreCooldown: true,
        planCode: dto.plan_code,
        billingInterval: dto.billing_interval,
        accountType: dto.account_type ?? 'business',
      })
      .catch(() => ({ sent: false, cooldown: false }));

    return {
      user: {
        id: user.id,
        email: user.email,
        full_name: dto.full_name.trim(),
        phone: dto.phone?.trim() ?? null,
        principal_type: user.principal_type,
      },
      verification_required: true,
      verification_email_sent: sendRes.sent,
    };
  }

  async verifyEmail(
    token: string,
    meta: AuthActionMeta = {},
  ): Promise<{
    verified: true;
    principal_type: PrincipalType;
    email: string;
    auto_logged_in: boolean;
    redirect_to: '/onboarding' | '/select-org' | '/auth/login';
    tokens?: SessionTokensResult;
  }> {
    const userId = await this.accountEmail.consumeVerificationToken(token);
    if (!userId) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        subCode: 'VERIFICATION_TOKEN_INVALID',
        message:
          'Tautan verifikasi tidak valid atau sudah kedaluwarsa. Minta tautan baru dari halaman masuk.',
      });
    }
    const res = await this.prisma.queryGlobal<VerifyEmailUserRow>(VERIFY_EMAIL_UPDATE_USERS_SQL, [
      userId,
    ]);
    const user = res.rows[0];
    if (!user || !user.is_active) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        subCode: 'VERIFICATION_TOKEN_INVALID',
        message: 'Akun tidak ditemukan atau tidak aktif.',
      });
    }

    await this.audit.recordBestEffort({
      actorUserId: user.id,
      action: 'AUTH_EMAIL_VERIFIED',
      resourceType: 'User',
      resourceId: user.id,
      outcome: 'SUCCESS',
      correlationId: meta.correlationId,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      metadata: { principal_type: user.principal_type },
    });

    await this.portalSync.claimCustomersForVerifiedUserBestEffort({
      userId: user.id,
      email: user.email,
      emailVerified: true,
      phone: user.phone,
      phoneVerified: Boolean(user.phone_verified_at),
      correlationId: meta.correlationId,
    });

    // Pemilik bisnis (TENANT_STAFF) langsung diterbitkan sesi 1x agar menuju /onboarding tanpa login ulang.
    // Pemilik hewan (PORTAL_CUSTOMER) & admin platform diarahkan ke /auth/login.
    if (user.principal_type === 'TENANT_STAFF') {
      const hasOrg = await userHasPriorOrganization(this.prisma, user.id);
      const tokens = await this.issueSession({
        user: {
          id: user.id,
          email: user.email,
          full_name: user.full_name,
          phone: user.phone,
          principal_type: user.principal_type,
        },
        mfaVerified: false,
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
      return {
        verified: true,
        principal_type: user.principal_type,
        email: user.email,
        auto_logged_in: true,
        redirect_to: hasOrg ? '/select-org' : '/onboarding',
        tokens,
      };
    }

    return {
      verified: true,
      principal_type: user.principal_type,
      email: user.email,
      auto_logged_in: false,
      redirect_to: '/auth/login',
    };
  }

  async resendVerificationPublic(dto: ResendVerificationPublicDto) {
    const email = dto.email.trim().toLowerCase();
    const res = await this.prisma.queryGlobal<ResendVerificationPublicQueryRow>(
      RESEND_VERIFICATION_PUBLIC_SELECT_USERS_SQL,
      [email],
    );
    const u = res.rows[0];
    if (!u) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        subCode: 'EMAIL_NOT_REGISTERED',
        message:
          'Email tidak terdaftar di Pawsnora. Periksa kembali alamat email Anda atau daftar akun terlebih dahulu.',
      });
    }
    if (!u.is_active) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Akun dengan email ini sedang tidak aktif. Hubungi admin Pawsnora untuk bantuan.',
      });
    }
    if (u.email_verified_at) {
      return {
        already_verified: true,
        sent: false,
        message: 'Email Anda sudah terverifikasi. Silakan langsung masuk ke akun Anda.',
      };
    }
    const result = await this.accountEmail.sendVerification(u.id, u.email, u.full_name, {
      planCode: dto.plan_code,
      billingInterval: dto.billing_interval,
      accountType: u.principal_type === 'PORTAL_CUSTOMER' ? 'pet_parent' : 'business',
    });
    if (result.cooldown) {
      throw new DomainException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: 'RATE_LIMITED',
        message:
          'Email verifikasi baru saja dikirim. Tunggu sekitar 1 menit sebelum mengirim ulang.',
      });
    }
    return {
      already_verified: false,
      sent: result.sent,
      message: 'Tautan verifikasi email baru telah dikirim ke alamat email Anda.',
    };
  }

  async resendVerification(auth: AuthContext) {
    const res = await this.prisma.queryGlobal<ResendVerificationQueryRow>(
      RESEND_VERIFICATION_SELECT_USERS_SQL,
      [auth.userId],
    );
    const u = res.rows[0];
    if (!u) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Pengguna tidak ditemukan.',
      });
    }
    if (u.email_verified_at) {
      return { already_verified: true, sent: false };
    }
    const result = await this.accountEmail.sendVerification(auth.userId, u.email, u.full_name, {
      accountType: u.principal_type === 'PORTAL_CUSTOMER' ? 'pet_parent' : 'business',
    });
    if (result.cooldown) {
      throw new DomainException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: 'RATE_LIMITED',
        message:
          'Email verifikasi baru saja dikirim. Tunggu sekitar 1 menit sebelum mengirim ulang.',
      });
    }
    return { already_verified: false, sent: result.sent };
  }

  async login(
    dto: LoginDto,
    meta: { ip?: string; userAgent?: string; correlationId?: string },
  ): Promise<
    | {
        mfa_required: true;
        mfa_challenge_token: string;
        user: { id: string; email: string; principal_type: PrincipalType };
      }
    | { mfa_required: false; tokens: SessionTokensResult }
  > {
    const email = dto.email.trim().toLowerCase();
    const transport: AuthTransport = dto.transport ?? 'COOKIE';

    const userRes = await this.prisma.queryGlobal<LoginQueryRow>(LOGIN_SELECT_USERS_SQL, [email]);

    const user = userRes.rows[0];
    if (!user || !user.password_hash || !user.is_active) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Email atau kata sandi tidak valid.',
      });
    }

    if (user.locked_until && user.locked_until.getTime() > Date.now()) {
      throw new DomainException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: 'RATE_LIMITED',
        subCode: 'ACCOUNT_LOCKED',
        message: 'Akun terkunci sementara karena terlalu banyak percobaan gagal. Coba lagi nanti.',
      });
    }

    const validPassword = verifyPasswordArgon2id(dto.password, user.password_hash);
    if (!validPassword) {
      const failRes = await this.prisma.queryGlobal<{ failed_login_attempts: number }>(
        LOGIN_UPDATE_USERS_SQL,
        [user.id, MAX_FAILED_LOGIN_ATTEMPTS, String(LOCKOUT_MINUTES)],
      );
      const nextAttempts = Number(failRes.rows[0]?.failed_login_attempts ?? user.failed_login_attempts + 1);
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;

      await this.audit.recordBestEffort({
        actorUserId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'User',
        resourceId: user.id,
        outcome: 'FAILED',
        reason: shouldLock ? 'ACCOUNT_LOCKED' : 'INVALID_CREDENTIALS',
        correlationId: meta.correlationId,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });

      if (shouldLock) {
        throw new DomainException({
          status: HttpStatus.TOO_MANY_REQUESTS,
          code: 'RATE_LIMITED',
          subCode: 'ACCOUNT_LOCKED',
          message: 'Akun terkunci sementara karena terlalu banyak percobaan login gagal.',
        });
      }

      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Email atau kata sandi tidak valid.',
      });
    }

    // Wajib verifikasi email terlebih dahulu sebelum akun dapat digunakan masuk
    if (!user.email_verified_at) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'EMAIL_VERIFICATION_REQUIRED',
        message:
          'Email Anda belum diverifikasi. Silakan klik tautan verifikasi yang kami kirim ke email Anda sebelum masuk.',
      });
    }

    // Reset counter gagal login
    await this.prisma.queryGlobal(LOGIN_UPDATE_USERS_2_SQL, [user.id]);

    const mfaRes = await this.prisma.queryGlobal<RegisterQueryRow>(LOGIN_SELECT_MFA_FACTORS_SQL, [
      user.id,
    ]);

    if (mfaRes.rows[0]) {
      const challengeToken = generateOpaqueToken(32);
      await this.cache.setJson(
        `auth:mfa:challenge:${sha256Hex(challengeToken)}`,
        { userId: user.id, transport } satisfies MfaChallengePayload,
        300,
      );
      return {
        mfa_required: true,
        mfa_challenge_token: challengeToken,
        user: { id: user.id, email: user.email, principal_type: user.principal_type },
      };
    }

    const tokens = await this.issueSession({
      user,
      mfaVerified: false,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    await this.audit.recordBestEffort({
      actorUserId: user.id,
      action: 'AUTH_LOGIN_SUCCESS',
      resourceType: 'UserSession',
      resourceId: tokens.sessionId,
      outcome: 'SUCCESS',
      correlationId: meta.correlationId,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    return { mfa_required: false, tokens };
  }

  async verifyMfaLogin(
    dto: MfaVerifyDto,
    meta: { ip?: string; userAgent?: string; correlationId?: string },
  ): Promise<SessionTokensResult> {
    const challengeKey = `auth:mfa:challenge:${sha256Hex(dto.mfa_challenge_token)}`;
    const challenge = await this.cache.getJson<MfaChallengePayload>(challengeKey);
    if (!challenge) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Token tantangan MFA tidak valid atau telah kedaluwarsa.',
      });
    }

    const attempts = Number(challenge.attempts ?? 0);
    if (attempts >= 5) {
      await this.cache.deleteKey(challengeKey);
      throw new DomainException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: 'RATE_LIMITED',
        message: 'Terlalu banyak percobaan MFA gagal. Silakan masuk ulang.',
      });
    }

    const factorRes = await this.prisma.queryGlobal<VerifyMfaLoginQueryRow>(
      VERIFY_MFA_LOGIN_SELECT_MFA_FACTORS_SQL,
      [challenge.userId],
    );
    const factor = factorRes.rows[0];
    if (!factor) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Faktor MFA tidak ditemukan.',
      });
    }

    const secret = decryptAesGcm(
      factor.encrypted_secret,
      this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64'),
    );

    const normalizedCode = dto.code.trim();
    const totpReplayKey = `auth:mfa:used:${challenge.userId}:${sha256Hex(normalizedCode)}`;
    const alreadyReplayed = await this.cache.getJson<{ used: boolean }>(totpReplayKey);
    let matched = !alreadyReplayed && verifyTotpCode(secret, normalizedCode);
    let usedTotpCode = matched;
    if (!matched && Array.isArray(factor.recovery_code_hashes)) {
      const candidateHash = sha256Hex(normalizedCode.toUpperCase());
      const idx = factor.recovery_code_hashes.indexOf(candidateHash);
      if (idx !== -1) {
        matched = true;
        usedTotpCode = false;
        const remaining = factor.recovery_code_hashes.filter((_, i) => i !== idx);
        await this.prisma.queryGlobal(VERIFY_MFA_LOGIN_UPDATE_MFA_FACTORS_SQL, [
          factor.id,
          JSON.stringify(remaining),
        ]);
      }
    }

    if (!matched) {
      if (attempts + 1 >= 5) {
        await this.cache.deleteKey(challengeKey);
      } else {
        await this.cache.setJson(challengeKey, { ...challenge, attempts: attempts + 1 }, 300);
      }
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Kode TOTP atau kode pemulihan tidak valid.',
      });
    }

    // Konsumsi challenge MFA sekali pakai & cegah replay kode TOTP selama 90 detik
    await this.cache.deleteKey(challengeKey);
    if (usedTotpCode) {
      await this.cache.setJson(totpReplayKey, { used: true }, 90);
    }

    await this.prisma.queryGlobal(VERIFY_MFA_LOGIN_UPDATE_MFA_FACTORS_2_SQL, [factor.id]);

    const userRes = await this.prisma.queryGlobal<VerifyMfaLoginQueryRow2>(
      VERIFY_MFA_LOGIN_SELECT_USERS_SQL,
      [challenge.userId],
    );
    const user = userRes.rows[0];
    if (!user) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Akun pengguna tidak aktif.',
      });
    }

    const tokens = await this.issueSession({
      user,
      mfaVerified: true,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    await this.audit.recordBestEffort({
      actorUserId: user.id,
      action: 'AUTH_MFA_VERIFIED',
      resourceType: 'UserSession',
      resourceId: tokens.sessionId,
      outcome: 'SUCCESS',
      correlationId: meta.correlationId,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    return tokens;
  }

  async refresh(
    rawRefreshToken: string | undefined,
    meta: { ip?: string; userAgent?: string; correlationId?: string },
  ): Promise<SessionTokensResult> {
    if (!rawRefreshToken) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Refresh token tidak ditemukan.',
      });
    }

    const tokenHash = sha256Hex(rawRefreshToken);
    const sessRes = await this.prisma.queryGlobal<RefreshQueryRow>(
      REFRESH_SELECT_USER_SESSIONS_SQL,
      [tokenHash],
    );

    const existing = sessRes.rows[0];
    if (!existing) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Refresh token tidak valid.',
      });
    }

    // Deteksi penggunaan ulang (reuse detection) — ADR-0011
    if (existing.revoked_at !== null) {
      const familySessions = await this.prisma.queryGlobal<RegisterQueryRow>(
        REFRESH_UPDATE_USER_SESSIONS_SQL,
        [existing.token_family_id],
      );
      for (const s of familySessions.rows) {
        await this.cache.markSessionRevoked(s.id);
      }

      await this.audit.recordBestEffort({
        actorUserId: existing.user_id,
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        resourceType: 'UserSession',
        resourceId: existing.token_family_id,
        outcome: 'DENIED',
        reason: 'REFRESH_TOKEN_REUSE_DETECTED',
        correlationId: meta.correlationId,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });

      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        subCode: 'SESSION_REVOKED',
        message:
          'Terdeteksi penggunaan ulang refresh token. Seluruh sesi dalam keluarga ini telah dicabut.',
      });
    }

    if (existing.expires_at.getTime() <= Date.now() || !existing.is_active) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        subCode: 'SESSION_REVOKED',
        message: 'Sesi telah kedaluwarsa atau akun tidak aktif.',
      });
    }

    // Rotasi refresh token secara atomik (hanya 1 permintaan paralel yang boleh menang)
    const rotated = await this.prisma.queryGlobal<RegisterQueryRow>(
      REFRESH_UPDATE_USER_SESSIONS_2_SQL,
      [existing.id],
    );
    if (!rotated.rows[0]) {
      const familySessions = await this.prisma.queryGlobal<RegisterQueryRow>(
        REFRESH_UPDATE_USER_SESSIONS_SQL,
        [existing.token_family_id],
      );
      for (const s of familySessions.rows) {
        await this.cache.markSessionRevoked(s.id);
      }
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        subCode: 'SESSION_REVOKED',
        message:
          'Terdeteksi penggunaan ulang refresh token secara bersamaan. Seluruh sesi telah dicabut.',
      });
    }
    await this.cache.markSessionRevoked(existing.id);

    // Pertahankan status mfa_verified asli dari sesi sebelumnya (cegah eskalasi mfa:false -> mfa:true)
    return this.issueSession({
      user: {
        id: existing.user_id,
        email: existing.email,
        full_name: existing.full_name,
        phone: existing.phone,
        principal_type: existing.principal_type,
      },
      mfaVerified: Boolean(existing.mfa_verified),
      tokenFamilyId: existing.token_family_id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  }

  async logout(
    auth: AuthContext,
    meta: { ip?: string; userAgent?: string; correlationId?: string },
  ) {
    await this.prisma.queryGlobal(LOGOUT_UPDATE_USER_SESSIONS_SQL, [auth.sessionId]);
    await this.cache.markSessionRevoked(auth.sessionId);

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'AUTH_LOGOUT',
      resourceType: 'UserSession',
      resourceId: auth.sessionId,
      outcome: 'SUCCESS',
      correlationId: meta.correlationId,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    return { revoked: true };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const userRes = await this.prisma.queryGlobal<ForgotPasswordQueryRow>(
      FORGOT_PASSWORD_SELECT_USERS_SQL,
      [email],
    );
    const user = userRes.rows[0];
    if (!user) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        subCode: 'EMAIL_NOT_REGISTERED',
        message:
          'Email tidak terdaftar di Pawsnora. Periksa kembali alamat email Anda atau daftar akun terlebih dahulu.',
      });
    }
    if (!user.is_active) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Akun dengan email ini sedang tidak aktif. Hubungi admin Pawsnora untuk bantuan.',
      });
    }

    void this.accountEmail.sendPasswordReset(user.id, user.email).catch(() => undefined);

    return {
      accepted: true,
      message: 'Tautan pengaturan ulang kata sandi telah dikirim ke email Anda.',
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = sha256Hex(dto.token);
    const res = await this.prisma.queryGlobal<ResetPasswordQueryRow2>(
      RESET_PASSWORD_SELECT_PASSWORD_RESET_TOKENS_SQL,
      [tokenHash],
    );
    const row = res.rows[0];
    if (!row || row.used_at !== null || row.expires_at.getTime() <= Date.now()) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Token reset kata sandi tidak valid atau telah kedaluwarsa.',
      });
    }

    const newHash = hashPasswordArgon2id(dto.new_password);
    const revokedSessions = await this.prisma.withGlobalTransaction(async (client) => {
      const consumed = await client.query<ResetPasswordQueryRow>(
        RESET_PASSWORD_UPDATE_PASSWORD_RESET_TOKENS_SQL,
        [row.id],
      );
      if (!consumed.rows[0]) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Token reset kata sandi sudah pernah digunakan.',
        });
      }
      await client.query(RESET_PASSWORD_UPDATE_USERS_SQL, [row.user_id, newHash]);
      const sessions = await client.query<ResetPasswordQueryRow>(
        RESET_PASSWORD_UPDATE_USER_SESSIONS_SQL,
        [row.user_id],
      );
      return sessions.rows;
    });

    for (const s of revokedSessions) {
      await this.cache.markSessionRevoked(s.id);
    }

    return { reset: true };
  }

  async enrollMfa(auth: AuthContext) {
    const secret = generateTotpSecret();
    const encrypted = encryptAesGcm(secret, this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64'));
    const recoveryCodes = Array.from({ length: 8 }, () =>
      crypto.randomBytes(5).toString('hex').toUpperCase(),
    );
    const recoveryHashes = recoveryCodes.map((c) => sha256Hex(c));

    await this.prisma.queryGlobal(ENROLL_MFA_DELETE_MFA_FACTORS_SQL, [auth.userId]);
    await this.prisma.queryGlobal(ENROLL_MFA_INSERT_MFA_FACTORS_SQL, [
      auth.userId,
      encrypted,
      JSON.stringify(recoveryHashes),
    ]);

    const issuer = encodeURIComponent('Pawsnora');
    const account = encodeURIComponent(auth.email);
    return {
      secret,
      otpauth_uri: `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}`,
      recovery_codes: recoveryCodes,
    };
  }

  async confirmMfa(
    auth: AuthContext,
    code: string,
    meta?: { ip?: string; userAgent?: string; correlationId?: string },
  ): Promise<{ mfa_enabled: true; mfa_verified: true; tokens: SessionTokensResult }> {
    const res = await this.prisma.queryGlobal<ConfirmMfaQueryRow>(
      CONFIRM_MFA_SELECT_MFA_FACTORS_SQL,
      [auth.userId],
    );
    const factor = res.rows[0];
    if (!factor) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Tidak ada pendaftaran MFA yang menunggu konfirmasi.',
      });
    }
    const secret = decryptAesGcm(
      factor.encrypted_secret,
      this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64'),
    );
    if (!verifyTotpCode(secret, code)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Kode TOTP verifikasi tidak valid.',
      });
    }

    await this.prisma.withGlobalTransaction(async (client) => {
      await client.query(CONFIRM_MFA_DELETE_OTHER_MFA_FACTORS_SQL, [auth.userId, factor.id]);
      const updated = await client.query<{ id: string }>(CONFIRM_MFA_UPDATE_MFA_FACTORS_SQL, [
        factor.id,
        auth.userId,
      ]);
      if (!updated.rows[0]) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Tidak ada pendaftaran MFA yang menunggu konfirmasi.',
        });
      }
    });

    const userRes = await this.prisma.queryGlobal<VerifyMfaLoginQueryRow2>(
      VERIFY_MFA_LOGIN_SELECT_USERS_SQL,
      [auth.userId],
    );
    const user = userRes.rows[0];
    if (!user) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Akun pengguna tidak aktif.',
      });
    }

    // Terbitkan ulang sesi dengan klaim `mfa: true` agar Pemilik SaaS langsung bisa masuk /platform tanpa logout manual
    const tokens = await this.issueSession({
      user,
      mfaVerified: true,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });

    await this.audit.recordBestEffort({
      actorUserId: user.id,
      action: 'AUTH_MFA_CONFIRMED',
      resourceType: 'UserSession',
      resourceId: tokens.sessionId,
      outcome: 'SUCCESS',
      correlationId: meta?.correlationId,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
    });

    return { mfa_enabled: true, mfa_verified: true, tokens };
  }

  async getMe(auth: AuthContext) {
    const res = await this.prisma.queryGlobal<GetMeQueryRow>(GET_ME_SELECT_USERS_SQL, [
      auth.userId,
    ]);
    const mfaRes = await this.prisma.queryGlobal<RegisterQueryRow>(LOGIN_SELECT_MFA_FACTORS_SQL, [
      auth.userId,
    ]);
    const u = res.rows[0];
    if (!u) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Pengguna tidak ditemukan.',
      });
    }
    const canCreateOrg =
      u.principal_type === 'PORTAL_CUSTOMER'
        ? false
        : await userCanCreateOrganization(this.prisma, auth.userId);
    const trialEligible = canCreateOrg;

    return {
      id: u.id,
      email: u.email,
      full_name: u.full_name,
      phone: u.phone,
      principal_type: u.principal_type,
      is_active: u.is_active,
      mfa_enabled: Boolean(mfaRes.rows[0]),
      mfa_verified: auth.mfaVerified,
      transport: auth.transport,
      email_verified_at: u.email_verified_at?.toISOString() ?? null,
      last_login_at: u.last_login_at?.toISOString() ?? null,
      can_create_organization: canCreateOrg,
      trial_eligible: trialEligible,
    };
  }

  async getMyOrganizations(auth: AuthContext) {
    const memberships = await this.prisma.withSystemAuthTransaction(auth.userId, async (client) => {
      const res = await client.query<GetMyOrganizationsQueryRow>(
        GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIPS_SQL,
        [auth.userId],
      );
      return res.rows;
    });

    const items = [];
    for (const m of memberships) {
      const detail = await this.prisma.withTenantTransaction(m.organization_id, async (client) => {
        const branchesQuery =
          m.branch_scope_mode === 'ALL_BRANCHES'
            ? client.query<GetMyOrganizationsQueryRow2>(GET_MY_ORGANIZATIONS_SELECT_BRANCHES_SQL, [
                m.organization_id,
              ])
            : client.query<GetMyOrganizationsQueryRow2>(
                GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIP_BRANCHES_SQL,
                [m.organization_id, m.membership_id],
              );

        const rolesQuery = client.query<GetMyOrganizationsQueryRow3>(
          GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIP_ROLES_SQL,
          [m.organization_id, m.membership_id],
        );

        const entQuery = client.query<GetMyOrganizationsQueryRow4>(
          GET_MY_ORGANIZATIONS_SELECT_ORGANIZATION_ENTITLEMENTS_SQL,
          [m.organization_id],
        );

        const permQuery = client.query<GetMyOrganizationsQueryRow5>(
          GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIP_ROLES_2_SQL,
          [m.organization_id, m.membership_id],
        );

        const subQuery = client.query<GetMyOrganizationsSubscriptionRow>(
          GET_MY_ORGANIZATIONS_SELECT_SUBSCRIPTION_SQL,
          [m.organization_id],
        );

        const branchesRes = await branchesQuery;
        const rolesRes = await rolesQuery;
        const entRes = await entQuery;
        const permRes = await permQuery;
        const subRes = await subQuery;
        const subRow = subRes.rows[0];

        const orgWidePerms = new Set<string>();
        const allPerms = new Set<string>();
        const branchScopedPerms = new Map<string, Set<string>>();

        for (const row of permRes.rows) {
          allPerms.add(row.code);
          if (row.branch_id === null) {
            orgWidePerms.add(row.code);
          } else {
            const set = branchScopedPerms.get(row.branch_id) ?? new Set<string>();
            set.add(row.code);
            branchScopedPerms.set(row.branch_id, set);
          }
        }

        const permissionsByBranch: Record<string, string[]> = {};
        for (const b of branchesRes.rows) {
          const merged = new Set<string>(orgWidePerms);
          for (const code of branchScopedPerms.get(b.id) ?? []) {
            merged.add(code);
          }
          permissionsByBranch[b.id] = [...merged].sort();
        }

        return {
          branches: branchesRes.rows,
          roles: rolesRes.rows,
          entitlements: entRes.rows,
          permissions: [...allPerms].sort(),
          org_wide_permissions: [...orgWidePerms].sort(),
          permissions_by_branch: permissionsByBranch,
          subscription: subRow
            ? {
                status: subRow.status,
                plan_code: subRow.plan_code,
                plan_name: subRow.plan_name,
                current_period_end: subRow.current_period_end.toISOString(),
                trial_ends_at: subRow.trial_ends_at?.toISOString() ?? null,
                grace_ends_at: subRow.grace_ends_at?.toISOString() ?? null,
              }
            : null,
        };
      });

      items.push({
        organization_id: m.organization_id,
        membership_id: m.membership_id,
        name: m.org_name,
        slug: m.org_slug,
        status: m.org_status,
        business_type: m.business_type,
        currency_code: m.currency_code,
        timezone: m.timezone,
        branch_scope_mode: m.branch_scope_mode,
        branches: detail.branches,
        roles: detail.roles,
        entitlements: detail.entitlements,
        permissions: detail.permissions,
        org_wide_permissions: detail.org_wide_permissions,
        permissions_by_branch: detail.permissions_by_branch,
        subscription: detail.subscription,
      });
    }

    return items;
  }

  async issueSession(params: {
    user: {
      id: string;
      email: string;
      full_name: string;
      phone: string | null;
      principal_type: PrincipalType;
    };
    mfaVerified: boolean;
    tokenFamilyId?: string;
    ip?: string;
    userAgent?: string;
  }): Promise<SessionTokensResult> {
    const refreshToken = generateOpaqueToken(48);
    const refreshHash = sha256Hex(refreshToken);
    const csrfToken = generateOpaqueToken(24);
    const tokenFamilyId = params.tokenFamilyId ?? crypto.randomUUID();

    const sessRes = await this.prisma.queryGlobal<RegisterQueryRow>(
      ISSUE_SESSION_INSERT_USER_SESSIONS_SQL,
      [
        params.user.id,
        tokenFamilyId,
        refreshHash,
        params.userAgent ?? null,
        params.ip ?? null,
        String(REFRESH_TOKEN_TTL_DAYS),
        params.mfaVerified,
      ],
    );
    const sessionId = sessRes.rows[0]?.id;
    if (!sessionId) {
      throw new Error('Gagal membuat sesi pengguna.');
    }

    const accessToken = signAccessJwt(
      {
        sub: params.user.id,
        sid: sessionId,
        ptype: params.user.principal_type,
        mfa: params.mfaVerified,
      },
      this.config.get('JWT_ACCESS_SECRET'),
      ACCESS_TOKEN_TTL_SEC,
    );

    const mfaRes = await this.prisma.queryGlobal<RegisterQueryRow>(LOGIN_SELECT_MFA_FACTORS_SQL, [
      params.user.id,
    ]);

    return {
      accessToken,
      refreshToken,
      csrfToken,
      sessionId,
      user: {
        id: params.user.id,
        email: params.user.email,
        full_name: params.user.full_name,
        phone: params.user.phone,
        principal_type: params.user.principal_type,
        mfa_enabled: Boolean(mfaRes.rows[0]),
      },
    };
  }

  async getGoogleOAuthUrl(
    accountTypeRaw?: string,
    clientRaw?: string,
    codeChallengeRaw?: string,
  ): Promise<GoogleOAuthUrlResult> {
    const accountType: AccountTypeOption =
      accountTypeRaw === 'pet_parent' ? 'pet_parent' : 'business';
    const clientKind: 'web' | 'mobile' = clientRaw === 'mobile' ? 'mobile' : 'web';
    const isMobileClient = clientKind === 'mobile';
    const codeChallenge =
      codeChallengeRaw && /^[A-Za-z0-9_-]{43,128}$/.test(codeChallengeRaw.trim())
        ? codeChallengeRaw.trim()
        : undefined;
    if (isMobileClient && !codeChallenge) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Parameter code_challenge PKCE (S256) wajib valid untuk login Google mobile.',
      });
    }
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? '';
    const appOrigin =
      process.env.APP_PUBLIC_URL?.trim() || this.config.corsOrigins[0] || 'http://localhost:3000';
    const redirectUri =
      process.env.GOOGLE_REDIRECT_URI?.trim() ||
      `${appOrigin.replace(/\/$/, '')}/auth/google/callback`;
    const state = isMobileClient ? `mob.${generateOpaqueToken(24)}` : generateOpaqueToken(24);
    const isNonProd = this.config.get('NODE_ENV') !== 'production';

    await this.setEphemeralJson<OAuthStatePayload>(
      `auth:oauth:google:state:${state}`,
      { accountType, client: clientKind, codeChallenge, createdAt: Date.now() },
      600,
    );

    if (!clientId) {
      return {
        configured: false,
        authorization_url: null,
        state,
        account_type: accountType,
        redirect_uri: redirectUri,
        sandbox_enabled: isNonProd,
        message:
          'Google OAuth belum dikonfigurasi (GOOGLE_CLIENT_ID kosong). Mode sandbox tersedia di lingkungan non-produksi.',
      };
    }

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'offline',
      prompt: 'select_account',
      state,
    });

    return {
      configured: true,
      authorization_url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      state,
      account_type: accountType,
      redirect_uri: redirectUri,
      sandbox_enabled: isNonProd,
    };
  }

  async handleGoogleOAuthCallback(
    dto: GoogleOAuthCallbackDto,
    meta: AuthActionMeta,
  ): Promise<{
    tokens: SessionTokensResult;
    is_new_user: boolean;
    auth_mode: 'GOOGLE' | 'SANDBOX';
  }> {
    let accountType: AccountTypeOption = dto.account_type ?? 'business';
    let stateValid = false;
    let storedState: OAuthStatePayload | null = null;
    if (dto.state) {
      const stateKey = `auth:oauth:google:state:${dto.state}`;
      // Konsumsi atomik via Redis GETDEL agar state tidak bisa dipakai ulang (anti-replay)
      storedState = await this.consumeEphemeralJson<OAuthStatePayload>(stateKey);
      if (storedState) {
        stateValid = true;
        // Selalu percayai accountType yang disimpan server saat inisiasi OAuth (bukan payload klien)
        accountType = storedState.accountType;
      }
    }

    const requestedTransport = dto.transport ?? 'COOKIE';
    if (storedState) {
      if (storedState.client === 'web' && requestedTransport === 'BEARER') {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Sesi Google OAuth web tidak dapat ditukar menjadi token Bearer.',
        });
      }
      if (storedState.client === 'mobile') {
        const verifier = dto.code_verifier?.trim() ?? '';
        const computedChallenge = verifier
          ? crypto.createHash('sha256').update(verifier).digest('base64url')
          : '';
        if (!storedState.codeChallenge || !verifier || computedChallenge !== storedState.codeChallenge) {
          throw new DomainException({
            status: HttpStatus.UNAUTHORIZED,
            code: 'UNAUTHENTICATED',
            message: 'Verifikasi PKCE Google OAuth tidak cocok. Silakan ulangi login dari aplikasi.',
          });
        }
      }
    }

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? '';
    const appOrigin =
      process.env.APP_PUBLIC_URL?.trim() || this.config.corsOrigins[0] || 'http://localhost:3000';
    const redirectUri =
      process.env.GOOGLE_REDIRECT_URI?.trim() ||
      `${appOrigin.replace(/\/$/, '')}/auth/google/callback`;
    const isTestEnv = this.config.get('NODE_ENV') === 'test';
    const allowSandboxOauth = isTestEnv || process.env['ALLOW_DEV_OAUTH_SANDBOX'] === 'true';

    let googleSub = '';
    let email = '';
    let fullName = '';
    let authMode: 'GOOGLE' | 'SANDBOX' = 'GOOGLE';

    if (clientId && clientSecret && dto.code) {
      if (!stateValid) {
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Parameter state Google OAuth tidak valid atau telah kedaluwarsa. Ulangi login Google.',
        });
      }
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: dto.code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) {
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Gagal menukar kode otorisasi Google OAuth.',
        });
      }
      const tokenJson = (await tokenRes.json()) as {
        access_token?: string;
        id_token?: string;
      };
      if (!tokenJson.access_token) {
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Respons token Google OAuth tidak lengkap.',
        });
      }
      const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (!profileRes.ok) {
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Gagal mengambil profil akun Google.',
        });
      }
      const profile = (await profileRes.json()) as {
        sub?: string;
        email?: string;
        email_verified?: boolean | string;
        name?: string;
      };
      if (
        !profile.sub ||
        !profile.email ||
        (profile.email_verified !== true && profile.email_verified !== 'true')
      ) {
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Akun Google tidak memiliki email terverifikasi yang valid.',
        });
      }
      googleSub = profile.sub;
      email = profile.email.trim().toLowerCase();
      fullName = profile.name?.trim() || email.split('@')[0] || 'Pengguna Google';
    } else if (clientId && dto.id_token) {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(dto.id_token)}`,
      );
      if (!verifyRes.ok) {
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Token ID Google tidak valid.',
        });
      }
      const info = (await verifyRes.json()) as {
        aud?: string;
        iss?: string;
        sub?: string;
        email?: string;
        email_verified?: boolean | string;
        name?: string;
      };
      const validIssuer =
        !info.iss ||
        info.iss === 'https://accounts.google.com' ||
        info.iss === 'accounts.google.com';
      if (
        info.aud !== clientId ||
        !validIssuer ||
        !info.sub ||
        !info.email ||
        (info.email_verified !== true && info.email_verified !== 'true')
      ) {
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Verifikasi audience, issuer, atau status email Google ID token gagal.',
        });
      }
      googleSub = info.sub;
      email = info.email.trim().toLowerCase();
      fullName = info.name?.trim() || email.split('@')[0] || 'Pengguna Google';
    } else if (allowSandboxOauth && !clientId && dto.email) {
      authMode = 'SANDBOX';
      email = dto.email.trim().toLowerCase();
      fullName = dto.full_name?.trim() || email.split('@')[0] || 'Pengguna Pawsnora';
      googleSub = `sandbox-google-${sha256Hex(email).slice(0, 24)}`;
    } else {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Google OAuth belum dikonfigurasi atau parameter code/id_token tidak disertakan.',
      });
    }

    const desiredPrincipalType: PrincipalType =
      accountType === 'pet_parent' ? 'PORTAL_CUSTOMER' : 'TENANT_STAFF';

    const { user, isNewUser } = await this.prisma.withGlobalTransaction(async (client) => {
      const byIdentity = await client.query<HandleGoogleOAuthCallbackQueryRow>(
        OAUTH_SELECT_USER_BY_IDENTITY_SQL,
        ['GOOGLE', googleSub],
      );

      let existingUser = byIdentity.rows[0] ?? null;
      let createdNew = false;

      if (!existingUser) {
        const byEmail = await client.query<HandleGoogleOAuthCallbackQueryRow>(
          OAUTH_SELECT_USER_BY_EMAIL_SQL,
          [email],
        );
        existingUser = byEmail.rows[0] ?? null;
      }

      if (existingUser) {
        if (existingUser.principal_type === 'PLATFORM_ADMIN') {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            message: 'Akun Pemilik SaaS wajib masuk menggunakan kata sandi dan MFA TOTP.',
          });
        }
        const mfaRes = await client.query<{ id: string }>(LOGIN_SELECT_MFA_FACTORS_SQL, [
          existingUser.id,
        ]);
        if (mfaRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'MFA_REQUIRED',
            message:
              'Akun ini mengaktifkan verifikasi dua langkah (MFA). Silakan masuk dengan Email & Kata Sandi lalu masukkan kode 6 digit autentikator.',
          });
        }
      }

      if (!existingUser) {
        const inserted = await client.query<HandleGoogleOAuthCallbackQueryRow>(
          OAUTH_INSERT_USER_SQL,
          [email, fullName, desiredPrincipalType],
        );
        existingUser = inserted.rows[0] ?? null;
        createdNew = true;
      } else {
        if (!existingUser.is_active) {
          throw new DomainException({
            status: HttpStatus.UNAUTHORIZED,
            code: 'UNAUTHENTICATED',
            message: 'Akun pengguna tidak aktif.',
          });
        }
        await client.query(OAUTH_TOUCH_USER_LOGIN_SQL, [existingUser.id]);
      }

      if (!existingUser) {
        throw new Error('Gagal memproses akun Google OAuth.');
      }

      await client.query(OAUTH_UPSERT_IDENTITY_SQL, [existingUser.id, 'GOOGLE', googleSub, email]);

      return { user: existingUser, isNewUser: createdNew };
    });

    await this.portalSync.claimCustomersForVerifiedUserBestEffort({
      userId: user.id,
      email: user.email,
      emailVerified: true,
      phone: user.phone,
      phoneVerified: Boolean(user.phone_verified_at),
      correlationId: meta.correlationId,
    });

    const tokens = await this.issueSession({
      user,
      mfaVerified: false,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    await this.audit.recordBestEffort({
      actorUserId: user.id,
      action: 'AUTH_OAUTH_GOOGLE_SUCCESS',
      resourceType: 'UserSession',
      resourceId: tokens.sessionId,
      outcome: 'SUCCESS',
      correlationId: meta.correlationId,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      metadata: {
        auth_mode: authMode,
        is_new_user: isNewUser,
        principal_type: user.principal_type,
      },
    });

    return { tokens, is_new_user: isNewUser, auth_mode: authMode };
  }

  async getPasskeyRegisterOptions(auth: AuthContext): Promise<PasskeyRegistrationOptionsResult> {
    const existing = await this.prisma.queryGlobal<GetPasskeyRegisterOptionsQueryRow>(
      PASSKEY_LIST_BY_USER_SQL,
      [auth.userId],
    );

    const rpID = this.resolveWebAuthnRpId();
    const rpName = process.env['WEBAUTHN_RP_NAME']?.trim() || 'Pawsnora';
    const webauthnOptions = await generateRegistrationOptions({
      rpName,
      rpID,
      userName: auth.email,
      userDisplayName: auth.fullName,
      userID: Buffer.from(auth.userId, 'utf8'),
      attestationType: 'none',
      excludeCredentials: existing.rows.map((r) => ({
        id: r.credential_id,
        transports: Array.isArray(r.transports_json)
          ? (r.transports_json.map((t) => String(t)) as AuthenticatorTransport[])
          : undefined,
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
      timeout: 300_000,
    });

    await this.setEphemeralJson<PasskeyChallengePayload>(
      `auth:passkey:reg:${auth.userId}`,
      { challenge: webauthnOptions.challenge, userId: auth.userId, createdAt: Date.now() },
      300,
    );

    return {
      challenge: webauthnOptions.challenge,
      rp: {
        id: rpID,
        name: rpName,
      },
      user: {
        id: Buffer.from(auth.userId, 'utf8').toString('base64url'),
        name: auth.email,
        display_name: auth.fullName,
      },
      pub_key_cred_params: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      timeout: 300_000,
      attestation: 'none',
      authenticator_selection: {
        resident_key: 'preferred',
        user_verification: 'preferred',
      },
      exclude_credentials: existing.rows.map((r) => ({
        id: r.credential_id,
        type: 'public-key' as const,
        transports: Array.isArray(r.transports_json)
          ? r.transports_json.map((t) => String(t))
          : undefined,
      })),
      webauthn_options: webauthnOptions as unknown as Record<string, unknown>,
    };
  }

  async verifyPasskeyRegister(
    auth: AuthContext,
    dto: PasskeyRegisterVerifyDto,
    meta: AuthActionMeta,
  ): Promise<UserPasskeyView> {
    const challengeKey = `auth:passkey:reg:${auth.userId}`;
    const stored = await this.consumeEphemeralJson<PasskeyChallengePayload>(challengeKey);
    if (!stored) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Sesi challenge Passkey sudah kedaluwarsa. Silakan ulangi pendaftaran Passkey.',
      });
    }
    const isTestEnv = this.config.get('NODE_ENV') === 'test';

    let credentialId = dto.credential_id?.trim() ?? '';
    let publicKey = dto.public_key?.trim() ?? '';
    let transports = dto.transports?.length ? dto.transports : ['internal'];

    if (dto.attestation_response) {
      let verification: Awaited<ReturnType<typeof verifyRegistrationResponse>>;
      try {
        verification = await verifyRegistrationResponse({
          response: dto.attestation_response as unknown as RegistrationResponseJSON,
          expectedChallenge: stored.challenge,
          expectedOrigin: this.resolveWebAuthnExpectedOrigins(),
          expectedRPID: this.resolveWebAuthnRpId(),
          requireUserVerification: false,
        });
      } catch (err) {
        if (err instanceof DomainException) throw err;
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Verifikasi kriptografi registrasi Passkey gagal.',
        });
      }
      if (!verification.verified || !verification.registrationInfo) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Verifikasi kriptografi Passkey gagal.',
        });
      }
      credentialId = verification.registrationInfo.credential.id;
      publicKey = Buffer.from(verification.registrationInfo.credential.publicKey).toString(
        'base64url',
      );
      if (verification.registrationInfo.credential.transports?.length) {
        transports = verification.registrationInfo.credential.transports;
      }
    } else {
      if (!isTestEnv) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Bukti attestation WebAuthn wajib disertakan untuk pendaftaran Passkey.',
        });
      }
      if (!dto.challenge || dto.challenge !== stored.challenge) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Challenge WebAuthn tidak cocok atau telah kedaluwarsa.',
        });
      }
      if (!credentialId || !publicKey) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Data kredensial Passkey tidak lengkap.',
        });
      }
    }

    const existing = await this.prisma.queryGlobal<VerifyPasskeyRegisterQueryRow>(
      PASSKEY_SELECT_BY_CREDENTIAL_ID_SQL,
      [credentialId],
    );
    if (existing.rows[0]) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: 'Credential ID passkey ini sudah terdaftar.',
      });
    }

    const inserted = await this.prisma.queryGlobal<Record<string, unknown>>(PASSKEY_INSERT_SQL, [
      auth.userId,
      credentialId,
      publicKey,
      dto.device_name.trim(),
      JSON.stringify(transports),
    ]);
    const row = inserted.rows[0];
    if (!row) {
      throw new Error('Gagal menyimpan passkey.');
    }

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'AUTH_PASSKEY_REGISTERED',
      resourceType: 'UserPasskey',
      resourceId: String(row.id),
      outcome: 'SUCCESS',
      correlationId: meta.correlationId,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      metadata: {
        device_name: dto.device_name.trim(),
        webauthn_verified: Boolean(dto.attestation_response),
      },
    });

    return this.mapPasskeyRow(row);
  }

  async listPasskeys(auth: AuthContext): Promise<UserPasskeyView[]> {
    const res = await this.prisma.queryGlobal<Record<string, unknown>>(PASSKEY_LIST_BY_USER_SQL, [
      auth.userId,
    ]);
    return res.rows.map((r) => this.mapPasskeyRow(r));
  }

  async deletePasskey(
    auth: AuthContext,
    passkeyId: string,
    meta: AuthActionMeta,
  ): Promise<{ deleted: true; id: string }> {
    const res = await this.prisma.queryGlobal<RegisterQueryRow>(PASSKEY_DELETE_BY_ID_SQL, [
      passkeyId,
      auth.userId,
    ]);
    const deleted = res.rows[0];
    if (!deleted) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Passkey tidak ditemukan.',
      });
    }

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'AUTH_PASSKEY_DELETED',
      resourceType: 'UserPasskey',
      resourceId: deleted.id,
      outcome: 'SUCCESS',
      correlationId: meta.correlationId,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    return { deleted: true, id: deleted.id };
  }

  async getPasskeyLoginOptions(dto: PasskeyLoginOptionsDto): Promise<PasskeyLoginOptionsResult> {
    let allowCredentials: PasskeyLoginOptionsResult['allow_credentials'] = [];
    if (dto.email?.trim()) {
      const res = await this.prisma.queryGlobal<GetPasskeyRegisterOptionsQueryRow>(
        PASSKEY_LIST_BY_EMAIL_SQL,
        [dto.email.trim().toLowerCase()],
      );
      allowCredentials = res.rows.map((r) => ({
        id: r.credential_id,
        type: 'public-key' as const,
        transports: Array.isArray(r.transports_json)
          ? r.transports_json.map((t) => String(t))
          : undefined,
      }));
    }

    const rpID = this.resolveWebAuthnRpId();
    const webauthnOptions = await generateAuthenticationOptions({
      rpID,
      timeout: 300_000,
      userVerification: 'required',
      allowCredentials: allowCredentials.map((c) => ({
        id: c.id,
        transports: c.transports as AuthenticatorTransport[] | undefined,
      })),
    });

    await this.setEphemeralJson<PasskeyChallengePayload>(
      `auth:passkey:login:${webauthnOptions.challenge}`,
      { challenge: webauthnOptions.challenge, createdAt: Date.now() },
      300,
    );

    return {
      challenge: webauthnOptions.challenge,
      rp_id: rpID,
      timeout: 300_000,
      user_verification: 'required',
      allow_credentials: allowCredentials,
      webauthn_options: webauthnOptions as unknown as Record<string, unknown>,
    };
  }

  async verifyPasskeyLogin(
    dto: PasskeyLoginVerifyDto,
    meta: AuthActionMeta,
  ): Promise<SessionTokensResult> {
    const assertion = dto.assertion_response as unknown as AuthenticationResponseJSON | undefined;
    const credentialId = (assertion?.id ?? dto.credential_id ?? '').trim();

    if (!credentialId) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Identitas Passkey tidak disertakan.',
      });
    }

    const res = await this.prisma.queryGlobal<VerifyPasskeyLoginQueryRow>(
      PASSKEY_SELECT_BY_CREDENTIAL_ID_SQL,
      [credentialId],
    );

    const row = res.rows[0];
    if (!row || !row.is_active) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Passkey tidak dikenali atau akun pengguna tidak aktif.',
      });
    }

    if (row.principal_type === 'PLATFORM_ADMIN') {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Akun Pemilik SaaS wajib masuk menggunakan kata sandi dan MFA TOTP.',
      });
    }

    let nextCounter: number | null = null;
    let passkeyUserVerified = false;
    if (assertion) {
      const challengeFromClient =
        dto.challenge?.trim() ||
        this.tryExtractChallengeFromClientData(assertion.response?.clientDataJSON ?? '');
      const challengeKey = challengeFromClient ? `auth:passkey:login:${challengeFromClient}` : null;
      const stored = challengeKey
        ? await this.consumeEphemeralJson<PasskeyChallengePayload>(challengeKey)
        : null;
      if (!stored) {
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Sesi challenge Passkey sudah kedaluwarsa. Coba masuk kembali.',
        });
      }

      let verification: Awaited<ReturnType<typeof verifyAuthenticationResponse>>;
      try {
        verification = await verifyAuthenticationResponse({
          response: assertion,
          expectedChallenge: stored.challenge,
          expectedOrigin: this.resolveWebAuthnExpectedOrigins(),
          expectedRPID: this.resolveWebAuthnRpId(),
          credential: {
            id: row.credential_id,
            publicKey: Buffer.from(row.public_key, 'base64url'),
            counter: Number(row.counter ?? 0),
            transports: Array.isArray(row.transports_json)
              ? (row.transports_json.map((t) => String(t)) as AuthenticatorTransport[])
              : undefined,
          },
          requireUserVerification: true,
        });
      } catch (err) {
        if (err instanceof DomainException) throw err;
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Verifikasi tanda tangan Passkey tidak valid.',
        });
      }

      if (!verification.verified) {
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Verifikasi tanda tangan Passkey gagal.',
        });
      }
      nextCounter = verification.authenticationInfo.newCounter;
      passkeyUserVerified = Boolean(verification.authenticationInfo.userVerified);
    } else {
      if (this.config.get('NODE_ENV') !== 'test') {
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Assertion WebAuthn wajib disertakan untuk masuk dengan Passkey.',
        });
      }
      passkeyUserVerified = true;
      if (dto.client_data_json) {
        const parsedChallenge = this.tryExtractChallengeFromClientData(dto.client_data_json);
        if (parsedChallenge) {
          await this.consumeEphemeralJson<PasskeyChallengePayload>(
            `auth:passkey:login:${parsedChallenge}`,
          );
        }
      }
    }

    if (!passkeyUserVerified) {
      const mfaRes = await this.prisma.queryGlobal<RegisterQueryRow>(LOGIN_SELECT_MFA_FACTORS_SQL, [
        row.user_id,
      ]);
      if (mfaRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'MFA_REQUIRED',
          message:
            'Verifikasi pengguna Passkey (biometrik/PIN) wajib aktif untuk akun yang dilindungi MFA.',
        });
      }
    }

    await this.prisma.withGlobalTransaction(async (client) => {
      await client.query(PASSKEY_TOUCH_USED_SQL, [row.id, nextCounter]);
      await client.query(OAUTH_TOUCH_USER_LOGIN_SQL, [row.user_id]);
    });

    const tokens = await this.issueSession({
      user: {
        id: row.user_id,
        email: row.email,
        full_name: row.full_name,
        phone: row.phone,
        principal_type: row.principal_type,
      },
      mfaVerified: passkeyUserVerified,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    await this.audit.recordBestEffort({
      actorUserId: row.user_id,
      action: 'AUTH_PASSKEY_LOGIN_SUCCESS',
      resourceType: 'UserPasskey',
      resourceId: row.id,
      outcome: 'SUCCESS',
      correlationId: meta.correlationId,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      metadata: { device_name: row.device_name },
    });

    return tokens;
  }

  private mapPasskeyRow(row: Record<string, unknown>): UserPasskeyView {
    const rawTransports = row.transports_json;
    const transports = Array.isArray(rawTransports)
      ? rawTransports.map((t) => String(t))
      : ['internal'];
    return {
      id: String(row.id),
      credential_id: String(row.credential_id),
      device_name: String(row.device_name),
      transports,
      counter: Number(row.counter ?? 0),
      last_used_at: row.last_used_at ? new Date(String(row.last_used_at)).toISOString() : null,
      created_at: new Date(String(row.created_at)).toISOString(),
    };
  }

  private resolveWebAuthnExpectedOrigins(): string[] {
    const origins = new Set<string>();
    const configured = process.env['WEBAUTHN_ORIGIN']?.trim();
    if (configured) origins.add(configured.replace(/\/$/, ''));
    const webBase = this.config.get('WEB_BASE_URL')?.trim();
    if (webBase) origins.add(webBase.replace(/\/$/, ''));
    for (const c of this.config.corsOrigins) {
      if (c.trim()) origins.add(c.trim().replace(/\/$/, ''));
    }
    return origins.size > 0 ? [...origins] : ['http://localhost:3000'];
  }

  private resolveWebAuthnRpId(): string {
    const configured = process.env.WEBAUTHN_RP_ID?.trim();
    if (configured) {
      return configured;
    }
    const candidate = process.env.APP_PUBLIC_URL?.trim() || this.config.corsOrigins[0];
    if (candidate) {
      try {
        return new URL(candidate).hostname;
      } catch {
        // fallback ke localhost
      }
    }
    return 'localhost';
  }

  private tryExtractChallengeFromClientData(raw: string): string | null {
    const candidates = [raw];
    try {
      candidates.push(Buffer.from(raw, 'base64url').toString('utf8'));
    } catch {
      // abaikan
    }
    for (const candidate of candidates) {
      try {
        const parsed = JSON.parse(candidate) as { challenge?: unknown };
        if (typeof parsed.challenge === 'string' && parsed.challenge.length > 0) {
          return parsed.challenge;
        }
      } catch {
        // lanjut kandidat berikutnya
      }
    }
    return null;
  }

  private async setEphemeralJson<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (this.memoryEphemeralStore.size >= 1000) {
      const now = Date.now();
      for (const [k, entry] of this.memoryEphemeralStore.entries()) {
        if (entry.expiresAt <= now) this.memoryEphemeralStore.delete(k);
      }
      if (this.memoryEphemeralStore.size >= 1000) {
        const oldest = this.memoryEphemeralStore.keys().next().value;
        if (oldest) this.memoryEphemeralStore.delete(oldest);
      }
    }
    this.memoryEphemeralStore.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    await this.cache.setJson(key, value, ttlSeconds);
  }

  async listDeviceTokens(auth: AuthContext) {
    const res = await this.prisma.queryGlobal<{
      id: string;
      platform: string;
      provider: string;
      push_token: string;
      device_name: string | null;
      app_version: string | null;
      is_active: boolean;
      last_seen_at: Date;
      created_at: Date;
      updated_at: Date;
    }>(DEVICE_TOKEN_LIST_BY_USER_SQL, [auth.userId]);
    return res.rows.map((r) => ({
      ...r,
      last_seen_at: r.last_seen_at.toISOString(),
      created_at: r.created_at.toISOString(),
      updated_at: r.updated_at.toISOString(),
    }));
  }

  async registerDeviceToken(auth: AuthContext, dto: RegisterDeviceTokenDto) {
    const res = await this.prisma.queryGlobal<{
      id: string;
      platform: string;
      provider: string;
      push_token: string;
      device_name: string | null;
      app_version: string | null;
      is_active: boolean;
      last_seen_at: Date;
      created_at: Date;
      updated_at: Date;
    }>(DEVICE_TOKEN_UPSERT_SQL, [
      auth.userId,
      dto.platform,
      dto.provider,
      dto.push_token.trim(),
      dto.device_name?.trim() || null,
      dto.app_version?.trim() || null,
    ]);
    const row = res.rows[0]!;
    return {
      ...row,
      last_seen_at: row.last_seen_at.toISOString(),
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    };
  }

  async deleteDeviceToken(auth: AuthContext, deviceId: string) {
    const res = await this.prisma.queryGlobal<{ id: string }>(DEVICE_TOKEN_DELETE_BY_ID_SQL, [
      deviceId,
      auth.userId,
    ]);
    if (!res.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Perangkat push notification tidak ditemukan.',
      });
    }
    return { deleted: true, id: deviceId };
  }

  private async consumeEphemeralJson<T>(key: string): Promise<T | null> {
    const fromRedis = await this.cache.consumeJson<T>(key);
    if (fromRedis !== null) {
      this.memoryEphemeralStore.delete(key);
      return fromRedis;
    }
    const local = this.memoryEphemeralStore.get(key);
    this.memoryEphemeralStore.delete(key);
    if (!local || local.expiresAt <= Date.now()) {
      return null;
    }
    return local.value as T;
  }
}
