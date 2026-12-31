import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { formatEmailDateTime } from '../../common/mail/mail-template.builder';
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
    message: string;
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
          'Akun ini dilindungi verifikasi dua langkah (MFA). Silakan masuk menggunakan kata sandi dan kode aplikasi autentikator.',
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

    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);
    await this.mail.sendActionEmail({
      to: user.email,
      subject: `Kode Masuk Pawsnora: ${code}`,
      brandName: 'Pawsnora',
      brandSubtitle: 'Autentikasi Masuk Tanpa Kata Sandi',
      badge: { text: 'KODE MASUK SEKALI PAKAI', tone: 'forest' },
      heading: 'Kode verifikasi masuk akun Anda',
      body: `Halo ${user.full_name}, gunakan kode OTP 6 digit di bawah ini pada halaman masuk Pawsnora untuk melanjutkan akses akun Anda.`,
      highlightBox: {
        label: 'Kode Verifikasi (OTP)',
        value: code,
        hint: `Berlaku selama ${OTP_TTL_MINUTES} menit · Jangan bagikan ke siapa pun`,
      },
      details: [
        { label: 'Nama Akun', value: user.full_name },
        { label: 'Email Terdaftar', value: user.email },
        {
          label: 'Berlaku Hingga',
          value: formatEmailDateTime(expiresAt, 'Asia/Jakarta'),
          emphasize: true,
        },
      ],
      noticeBox: {
        tone: 'warning',
        title: 'Peringatan Keamanan',
        text: 'Pawsnora tidak pernah meminta kode OTP Anda melalui telepon, WhatsApp, atau email. Jika Anda tidak meminta kode ini, segera abaikan pesan ini.',
      },
      footnote: 'Email keamanan otomatis dari Pawsnora. Kode OTP hanya berlaku untuk satu kali pakai.',
    });

    const isTestOnly = this.config.get('NODE_ENV') === 'test';
    return {
      sent: true,
      expires_in_seconds: OTP_TTL_MINUTES * 60,
      message: 'Kode OTP 6 digit telah dikirim ke email Anda.',
      ...(isTestOnly ? { dev_otp_code: code } : {}),
    };
  }

  async verifyEmailOtp(dto: VerifyEmailOtpDto, meta: RequestMetaContext, res: Response) {
    const email = dto.email.trim().toLowerCase();
    const candidateHashHex = sha256Hex(`${email}:${dto.code.trim()}`);

    const otpOutcome = await this.prisma.withGlobalTransaction(async (client) => {
      const challengeRes = await client.query<VerifyEmailOtpQueryRow>(
        VERIFY_EMAIL_OTP_SELECT_EMAIL_OTP_CHALLENGES_SQL,
        [email],
      );
      const challenge = challengeRes.rows[0];
      if (
        !challenge ||
        challenge.attempts >= OTP_MAX_ATTEMPTS ||
        new Date(challenge.expires_at).getTime() < Date.now()
      ) {
        return { ok: false as const, reason: 'EXPIRED_OR_INVALID' as const };
      }

      const expectedBuf = Buffer.from(candidateHashHex, 'hex');
      const storedBuf = Buffer.from(challenge.code_hash, 'hex');
      const isMatch =
        expectedBuf.length === storedBuf.length &&
        crypto.timingSafeEqual(expectedBuf, storedBuf);

      if (!isMatch) {
        await client.query(VERIFY_EMAIL_OTP_UPDATE_EMAIL_OTP_CHALLENGES_SQL, [challenge.id]);
        return { ok: false as const, reason: 'MISMATCH' as const };
      }

      const consumed = await client.query<{ id: string }>(
        VERIFY_EMAIL_OTP_UPDATE_EMAIL_OTP_CHALLENGES_2_SQL,
        [challenge.id],
      );
      if (!consumed.rows[0]) {
        return { ok: false as const, reason: 'EXPIRED_OR_INVALID' as const };
      }

      return { ok: true as const, userId: challenge.user_id };
    });

    if (!otpOutcome.ok) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        subCode: 'INVALID_CREDENTIALS',
        message:
          otpOutcome.reason === 'MISMATCH'
            ? 'Kode OTP tidak cocok. Periksa kembali kode 6 digit Anda.'
            : 'Kode OTP tidak valid atau sudah kedaluwarsa. Minta kode baru.',
      });
    }

    const userRes = await this.prisma.queryGlobal<VerifyEmailOtpQueryRow2>(
      VERIFY_EMAIL_OTP_SELECT_USERS_SQL,
      [otpOutcome.userId],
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
