import { Injectable } from '@nestjs/common';
import { AuthCacheService } from '../auth/auth-cache.service';
import { generateOpaqueToken, sha256Hex } from '../security/crypto.util';
import { PrismaService } from '../../database/prisma.service';
import { MailService } from './mail.service';
import { ISSUE_PASSWORD_TOKEN_INSERT_PASSWORD_RESET_TOKENS_SQL } from './account-email.queries';

const VERIFY_TTL_SEC = 24 * 60 * 60;
const VERIFY_RESEND_COOLDOWN_SEC = 60;

export const VERIFY_KEY_PREFIX = 'auth:emailverify:';

/**
 * Orkestrasi email akun: verifikasi email, reset kata sandi, dan undangan staf.
 * - Token verifikasi disimpan di Redis cache (TTL 24 jam, hanya hash SHA-256 pada kunci) — tanpa tabel baru.
 * - Token reset/undangan memakai tabel `password_reset_tokens` yang sudah ada (hanya hash yang disimpan).
 */
@Injectable()
export class AccountEmailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: AuthCacheService,
    private readonly mail: MailService,
  ) {}

  /** Kirim email verifikasi. Mengembalikan false bila ditahan jeda kirim ulang atau SMTP gagal. */
  async sendVerification(
    userId: string,
    email: string,
    fullName: string,
    options: {
      ignoreCooldown?: boolean;
      planCode?: string;
      billingInterval?: string;
      accountType?: 'business' | 'pet_parent';
    } = {},
  ): Promise<{ sent: boolean; cooldown: boolean }> {
    const cooldownKey = `${VERIFY_KEY_PREFIX}cooldown:${userId}`;
    if (!options.ignoreCooldown && (await this.cache.getJson<boolean>(cooldownKey))) {
      return { sent: false, cooldown: true };
    }
    const token = generateOpaqueToken(32);
    await this.cache.setJson(`${VERIFY_KEY_PREFIX}${sha256Hex(token)}`, { userId }, VERIFY_TTL_SEC);
    await this.cache.setJson(cooldownKey, true, VERIFY_RESEND_COOLDOWN_SEC);

    const qs = new URLSearchParams({ token });
    if (options.planCode?.trim()) qs.set('plan', options.planCode.trim());
    if (options.billingInterval?.trim()) qs.set('billing', options.billingInterval.trim());
    const url = `${this.mail.webBaseUrl}/auth/verify-email?${qs.toString()}`;
    const isPetParent = options.accountType === 'pet_parent';
    const sent = await this.mail.sendActionEmail({
      to: email,
      subject: 'Verifikasi email akun Pawsnora Anda',
      heading: `Halo ${fullName}, verifikasi email Anda`,
      body: isPetParent
        ? 'Klik tombol di bawah untuk memverifikasi alamat email akun Pemilik Hewan Anda agar dapat masuk ke Portal Anabul. Tautan berlaku 24 jam.'
        : 'Klik tombol di bawah untuk memverifikasi email akun bisnis Pawsnora Anda dan langsung melanjutkan ke halaman persiapan bisnis (onboarding). Tautan berlaku 24 jam.',
      actionLabel: isPetParent ? 'Verifikasi Email & Masuk' : 'Verifikasi Email & Siapkan Bisnis',
      actionUrl: url,
      footnote: 'Jika Anda tidak merasa mendaftar di Pawsnora, abaikan email ini.',
    });
    return { sent, cooldown: false };
  }

  async consumeVerificationToken(token: string): Promise<string | null> {
    const key = `${VERIFY_KEY_PREFIX}${sha256Hex(token)}`;
    const payload = await this.cache.getJson<{ userId: string }>(key);
    if (!payload?.userId) {
      return null;
    }
    await this.cache.deleteKey(key);
    return payload.userId;
  }

  private async issuePasswordToken(userId: string, ttlHours: number): Promise<string> {
    const token = generateOpaqueToken(32);
    await this.prisma.queryGlobal(ISSUE_PASSWORD_TOKEN_INSERT_PASSWORD_RESET_TOKENS_SQL, [
      userId,
      sha256Hex(token),
      String(ttlHours),
    ]);
    return token;
  }

  async sendPasswordReset(userId: string, email: string): Promise<boolean> {
    const token = await this.issuePasswordToken(userId, 0.5);
    const url = `${this.mail.webBaseUrl}/auth/reset-password?token=${encodeURIComponent(token)}`;
    return this.mail.sendActionEmail({
      to: email,
      subject: 'Atur ulang kata sandi Pawsnora',
      heading: 'Atur ulang kata sandi',
      body: 'Kami menerima permintaan untuk mengatur ulang kata sandi akun Anda. Tautan berlaku 30 menit dan hanya dapat dipakai sekali.',
      actionLabel: 'Atur kata sandi baru',
      actionUrl: url,
      footnote:
        'Jika Anda tidak memintanya, abaikan email ini. Kata sandi Anda tidak akan berubah.',
    });
  }

  /** Undangan staf: akun baru diminta menetapkan kata sandi; akun lama cukup diberi tahu. */
  async sendStaffInvitation(params: {
    userId: string;
    email: string;
    fullName: string;
    organizationName: string;
    inviterName: string;
    needsPassword: boolean;
  }): Promise<boolean> {
    if (params.needsPassword) {
      const token = await this.issuePasswordToken(params.userId, 72);
      const url = `${this.mail.webBaseUrl}/auth/reset-password?token=${encodeURIComponent(token)}&undangan=1`;
      return this.mail.sendActionEmail({
        to: params.email,
        subject: `Undangan bergabung ke ${params.organizationName}`,
        heading: `${params.inviterName} mengundang Anda ke ${params.organizationName}`,
        body: 'Buat kata sandi untuk mengaktifkan akun staf Anda. Tautan berlaku 72 jam.',
        actionLabel: 'Aktifkan akun',
        actionUrl: url,
        footnote: 'Jika Anda tidak mengenal pengundang ini, abaikan email ini.',
      });
    }
    return this.mail.sendActionEmail({
      to: params.email,
      subject: `Anda ditambahkan ke ${params.organizationName}`,
      heading: `Anda kini bagian dari ${params.organizationName}`,
      body: `${params.inviterName} menambahkan Anda sebagai staf. Masuk dengan akun yang sudah ada untuk mulai bekerja.`,
      actionLabel: 'Masuk ke Pawsnora',
      actionUrl: `${this.mail.webBaseUrl}/auth/login`,
      footnote: 'Jika Anda tidak mengenal pengundang ini, abaikan email ini.',
    });
  }
}
