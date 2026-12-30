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
      brandName: 'Pawsnora',
      brandSubtitle: 'Sistem Operasional Klinik & Perawatan Hewan',
      badge: { text: 'VERIFIKASI EMAIL', tone: 'forest' },
      heading: `Halo ${fullName}, verifikasi email Anda`,
      body: isPetParent
        ? 'Klik tombol di bawah untuk memverifikasi alamat email akun Pemilik Hewan Anda agar dapat masuk ke Portal Anabul.'
        : 'Klik tombol di bawah untuk memverifikasi email akun bisnis Pawsnora Anda dan langsung melanjutkan ke halaman persiapan bisnis (onboarding).',
      details: [
        { label: 'Nama Akun', value: fullName },
        { label: 'Alamat Email', value: email },
        {
          label: 'Tipe Akun',
          value: isPetParent ? 'Pemilik Hewan (Portal Anabul)' : 'Akun Bisnis / Klinik',
        },
        { label: 'Masa Berlaku Tautan', value: '24 Jam', emphasize: true },
      ],
      noticeBox: {
        tone: 'info',
        title: 'Catatan Keamanan',
        text: 'Tautan verifikasi ini bersifat rahasia dan berlaku 24 jam. Jangan meneruskan atau membagikan tautan ini kepada pihak lain.',
      },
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
      brandName: 'Pawsnora',
      brandSubtitle: 'Keamanan & Pemulihan Akun',
      badge: { text: 'KEAMANAN AKUN', tone: 'warning' },
      heading: 'Permintaan atur ulang kata sandi',
      body: 'Kami menerima permintaan untuk mengatur ulang kata sandi akun Pawsnora Anda. Klik tombol di bawah untuk menetapkan kata sandi baru.',
      details: [
        { label: 'Email Akun', value: email },
        { label: 'Masa Berlaku', value: '30 Menit', emphasize: true },
        { label: 'Penggunaan Tautan', value: 'Sekali Pakai' },
      ],
      noticeBox: {
        tone: 'warning',
        title: 'Tidak Meminta Reset Kata Sandi?',
        text: 'Jika Anda tidak mengajukan permintaan ini, abaikan email ini. Kata sandi akun Anda tidak akan berubah dan tetap aman.',
      },
      actionLabel: 'Atur Kata Sandi Baru',
      actionUrl: url,
      footnote:
        'Jika Anda tidak memintanya, abaikan email ini. Jangan bagikan tautan ini kepada siapa pun.',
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
        brandName: params.organizationName,
        brandSubtitle: 'Undangan Tim · Pawsnora',
        badge: { text: 'UNDANGAN TIM', tone: 'forest' },
        heading: `${params.inviterName} mengundang Anda ke ${params.organizationName}`,
        body: `Halo ${params.fullName}, Anda telah diundang untuk bergabung sebagai staf di ${params.organizationName}. Buat kata sandi Anda melalui tombol di bawah untuk mengaktifkan akses.`,
        details: [
          { label: 'Organisasi', value: params.organizationName, emphasize: true },
          { label: 'Diundang Oleh', value: params.inviterName },
          { label: 'Email Staf', value: params.email },
          { label: 'Masa Berlaku Tautan', value: '72 Jam' },
        ],
        noticeBox: {
          tone: 'info',
          title: 'Aktivasi Akun Staf',
          text: 'Tautan undangan berlaku selama 72 jam. Jika kedaluwarsa, minta admin organisasi mengirim ulang undangan.',
        },
        actionLabel: 'Aktifkan Akun Staf',
        actionUrl: url,
        footnote: 'Jika Anda tidak mengenal pengundang ini, abaikan email ini.',
      });
    }
    return this.mail.sendActionEmail({
      to: params.email,
      subject: `Anda ditambahkan ke ${params.organizationName}`,
      brandName: params.organizationName,
      brandSubtitle: 'Undangan Tim · Pawsnora',
      badge: { text: 'UNDANGAN TIM', tone: 'forest' },
      heading: `Anda kini bagian dari ${params.organizationName}`,
      body: `Halo ${params.fullName}, ${params.inviterName} menambahkan Anda sebagai staf di ${params.organizationName}. Masuk dengan akun Pawsnora Anda yang sudah ada untuk mulai bekerja.`,
      details: [
        { label: 'Organisasi', value: params.organizationName, emphasize: true },
        { label: 'Diundang Oleh', value: params.inviterName },
        { label: 'Email Staf', value: params.email },
        { label: 'Status Akses', value: 'Aktif — Masuk Langsung' },
      ],
      noticeBox: {
        tone: 'forest',
        title: 'Siap Digunakan',
        text: 'Anda tidak perlu membuat kata sandi baru. Gunakan email dan kata sandi Pawsnora Anda saat ini untuk masuk.',
      },
      actionLabel: 'Masuk ke Pawsnora',
      actionUrl: `${this.mail.webBaseUrl}/auth/login`,
      footnote: 'Jika Anda tidak mengenal pengundang ini, abaikan email ini.',
    });
  }
}
