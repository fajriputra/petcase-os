import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { MailService } from '../../common/mail/mail.service';
import { sha256Hex } from '../../common/security/crypto.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthTransportService } from '../auth/auth-transport.service';
import { AuthService } from '../auth/auth.service';
import type {
  RequestAccountDeletionDto,
  RequestEmailOtpDto,
  VerifyEmailOtpDto,
} from './privacy.dto';
import type {
  AccountDeletionRequestView,
  AccountDeletionStatus,
  CancelAccountDeletionQueryRow,
  RequestEmailOtpQueryRow,
  VerifyEmailOtpQueryRow,
  VerifyEmailOtpQueryRow2,
} from './privacy.types';
import {
  CANCEL_ACCOUNT_DELETION_UPDATE_ACCOUNT_DELETION_REQUESTS_SQL,
  GET_ACCOUNT_DELETION_STATUS_SELECT_ACCOUNT_DELETION_REQUESTS_SQL,
  REQUEST_ACCOUNT_DELETION_INSERT_ACCOUNT_DELETION_REQUESTS_SQL,
  REQUEST_EMAIL_OTP_INSERT_EMAIL_OTP_CHALLENGES_SQL,
  REQUEST_EMAIL_OTP_SELECT_USERS_SQL,
  VERIFY_EMAIL_OTP_SELECT_EMAIL_OTP_CHALLENGES_SQL,
  VERIFY_EMAIL_OTP_SELECT_USERS_SQL,
  VERIFY_EMAIL_OTP_UPDATE_EMAIL_OTP_CHALLENGES_2_SQL,
  VERIFY_EMAIL_OTP_UPDATE_EMAIL_OTP_CHALLENGES_SQL,
} from './privacy.queries';

const OTP_TTL_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const ACCOUNT_DELETION_GRACE_DAYS = 14;

@Injectable()
export class PrivacyAccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly authService: AuthService,
    private readonly authTransport: AuthTransportService,
  ) {}

  async requestEmailOtp(dto: RequestEmailOtpDto): Promise<{
    sent: boolean;
    expires_in_seconds: number;
    dev_otp_code?: string;
  }> {
    const email = dto.email.trim().toLowerCase();
    const userRes = await this.prisma.queryGlobal<RequestEmailOtpQueryRow>(
      REQUEST_EMAIL_OTP_SELECT_USERS_SQL,
      [email],
    );
    const user = userRes.rows[0];

    if (!user) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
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

    if (!user.email_verified_at) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'EMAIL_VERIFICATION_REQUIRED',
        message:
          'Email Anda belum diverifikasi. Silakan klik tautan verifikasi yang telah kami kirim ke email Anda terlebih dahulu.',
      });
    }

    const mfaCheck = await this.prisma.queryGlobal<{ id: string }>(
      `SELECT id FROM mfa_factors WHERE user_id = $1 AND is_verified = true LIMIT 1`,
      [user.id],
    );
    if (mfaCheck.rows[0] || user.principal_type === 'PLATFORM_ADMIN') {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'MFA_REQUIRED',
        message:
          'Akun ini dilindungi MFA TOTP. Silakan masuk menggunakan kata sandi dan kode autentikator.',
      });
    }

    const code = String(crypto.randomInt(100_000, 1_000_000));
    const codeHash = sha256Hex(`${email}:${code}`);

    await this.prisma.queryGlobal(REQUEST_EMAIL_OTP_INSERT_EMAIL_OTP_CHALLENGES_SQL, [
      user.id,
      email,
      codeHash,
      String(OTP_TTL_MINUTES),
    ]);

    await this.mail.send({
      to: user.email,
      subject: `Kode Masuk Pawsnora: ${code}`,
      text: `Halo ${user.full_name},\n\nGunakan kode OTP berikut untuk masuk ke Pawsnora: ${code}\nKode berlaku selama ${OTP_TTL_MINUTES} menit. Jangan bagikan kode ini kepada siapa pun.`,
      html: `<p>Halo <strong>${user.full_name}</strong>,</p><p>Gunakan kode OTP berikut untuk masuk ke Pawsnora:</p><p style="font-size:24px;font-weight:700;letter-spacing:4px;">${code}</p><p>Kode berlaku selama ${OTP_TTL_MINUTES} menit. Jangan bagikan kode ini kepada siapa pun.</p>`,
    });

    const isTestOnly = this.config.get('NODE_ENV') === 'test';
    return {
      sent: true,
      expires_in_seconds: OTP_TTL_MINUTES * 60,
      ...(isTestOnly ? { dev_otp_code: code } : {}),
    };
  }

  async verifyEmailOtp(dto: VerifyEmailOtpDto, meta: RequestMetaContext, res: Response) {
    const email = dto.email.trim().toLowerCase();
    const challengeRes = await this.prisma.queryGlobal<VerifyEmailOtpQueryRow>(
      VERIFY_EMAIL_OTP_SELECT_EMAIL_OTP_CHALLENGES_SQL,
      [email],
    );
    const challenge = challengeRes.rows[0];
    if (
      !challenge ||
      challenge.attempts >= OTP_MAX_ATTEMPTS ||
      new Date(challenge.expires_at).getTime() < Date.now()
    ) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        subCode: 'INVALID_CREDENTIALS',
        message: 'Kode OTP tidak valid atau sudah kedaluwarsa. Minta kode baru.',
      });
    }

    const expectedHash = sha256Hex(`${email}:${dto.code.trim()}`);
    if (expectedHash !== challenge.code_hash) {
      await this.prisma.queryGlobal(VERIFY_EMAIL_OTP_UPDATE_EMAIL_OTP_CHALLENGES_SQL, [
        challenge.id,
      ]);
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        subCode: 'INVALID_CREDENTIALS',
        message: 'Kode OTP tidak cocok. Periksa kembali kode 6 digit Anda.',
      });
    }

    await this.prisma.queryGlobal(VERIFY_EMAIL_OTP_UPDATE_EMAIL_OTP_CHALLENGES_2_SQL, [
      challenge.id,
    ]);

    const userRes = await this.prisma.queryGlobal<VerifyEmailOtpQueryRow2>(
      VERIFY_EMAIL_OTP_SELECT_USERS_SQL,
      [challenge.user_id],
    );
    const user = userRes.rows[0];
    if (!user || !user.is_active) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        subCode: 'INVALID_CREDENTIALS',
        message: 'Akun tidak aktif.',
      });
    }

    // Tolak bypass MFA via Email OTP apabila akun mengaktifkan MFA TOTP atau merupakan PLATFORM_ADMIN
    const mfaCheck = await this.prisma.queryGlobal<{ id: string }>(
      `SELECT id FROM mfa_factors WHERE user_id = $1 AND is_verified = true LIMIT 1`,
      [user.id],
    );
    if (mfaCheck.rows[0] || user.principal_type === 'PLATFORM_ADMIN') {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'MFA_REQUIRED',
        message:
          'Akun ini dilindungi MFA TOTP. Silakan masuk menggunakan kata sandi dan kode autentikator.',
      });
    }

    const tokens = await this.authService.issueSession({
      user,
      mfaVerified: false,
      ip: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await this.prisma.withPlatformSystemTransaction(async (client) => {
      await this.audit.recordInTx(client, {
        organizationId: null,
        actorType: 'USER',
        actorUserId: user.id,
        action: 'AUTH_EMAIL_OTP_LOGIN_SUCCESS',
        resourceType: 'UserSession',
        resourceId: tokens.sessionId,
        outcome: 'SUCCESS',
        correlationId: meta.correlationId,
      });
    });

    if ((dto.transport ?? 'COOKIE') === 'COOKIE') {
      this.authTransport.setAuthCookies(res, tokens);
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

  async getAccountDeletionStatus(auth: AuthContext): Promise<AccountDeletionRequestView | null> {
    const res = await this.prisma.queryGlobal<Record<string, unknown>>(
      GET_ACCOUNT_DELETION_STATUS_SELECT_ACCOUNT_DELETION_REQUESTS_SQL,
      [auth.userId],
    );
    return res.rows[0] ? this.mapDeletionRow(res.rows[0]) : null;
  }

  async requestAccountDeletion(
    auth: AuthContext,
    dto: RequestAccountDeletionDto,
    correlationId: string,
  ): Promise<AccountDeletionRequestView> {
    const existing = await this.getAccountDeletionStatus(auth);
    if (existing) return existing;

    const res = await this.prisma.queryGlobal<Record<string, unknown>>(
      REQUEST_ACCOUNT_DELETION_INSERT_ACCOUNT_DELETION_REQUESTS_SQL,
      [auth.userId, dto.reason?.trim() ?? null, String(ACCOUNT_DELETION_GRACE_DAYS)],
    );
    const created = this.mapDeletionRow(res.rows[0] as Record<string, unknown>);

    await this.prisma.withPlatformSystemTransaction(async (client) => {
      await this.audit.recordInTx(client, {
        organizationId: null,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'ACCOUNT_DELETION_REQUESTED',
        resourceType: 'AccountDeletionRequest',
        resourceId: created.id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { scheduled_purge_at: created.scheduled_purge_at },
      });
    });

    return created;
  }

  async cancelAccountDeletion(
    auth: AuthContext,
    correlationId: string,
  ): Promise<{ cancelled: boolean }> {
    const res = await this.prisma.queryGlobal<CancelAccountDeletionQueryRow>(
      CANCEL_ACCOUNT_DELETION_UPDATE_ACCOUNT_DELETION_REQUESTS_SQL,
      [auth.userId],
    );
    if (res.rows[0]) {
      await this.prisma.withPlatformSystemTransaction(async (client) => {
        await this.audit.recordInTx(client, {
          organizationId: null,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: 'ACCOUNT_DELETION_CANCELLED',
          resourceType: 'AccountDeletionRequest',
          resourceId: res.rows[0]?.id,
          outcome: 'SUCCESS',
          correlationId,
        });
      });
    }
    return { cancelled: Boolean(res.rows[0]) };
  }

  private mapDeletionRow(row: Record<string, unknown>): AccountDeletionRequestView {
    return {
      id: String(row.id),
      user_id: String(row.user_id),
      reason: row.reason ? String(row.reason) : null,
      status: String(row.status) as AccountDeletionStatus,
      scheduled_purge_at: new Date(String(row.scheduled_purge_at)).toISOString(),
      completed_at: row.completed_at ? new Date(String(row.completed_at)).toISOString() : null,
      created_at: new Date(String(row.created_at)).toISOString(),
    };
  }
}
