import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { AppConfigService } from '../../config/app-config.service';
import { buildActionEmailTemplate } from './mail-template.builder';
import type { ActionEmailParams, MailIcalEvent, MailMessage } from './mail-template.types';

export type {
  ActionEmailParams,
  MailBadge,
  MailBadgeTone,
  MailDetailRow,
  MailHighlightBox,
  MailIcalEvent,
  MailItemsTable,
  MailMessage,
  MailNoticeBox,
  MailNoticeTone,
} from './mail-template.types';

function buildIcsFilename(brandName?: string): string {
  const slug = (brandName ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug ? `${slug}-jadwal.ics` : 'pawsnora-jadwal.ics';
}

/**
 * Pengirim email transaksional (verifikasi email, reset kata sandi, OTP, undangan staf, tagihan, serta undangan kalender .ics).
 * Kegagalan kirim TIDAK menggagalkan alur utama (dicatat ke log); pengguna dapat meminta kirim ulang.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;

  constructor(private readonly config: AppConfigService) {
    const user = config.get('SMTP_USER');
    const pass = config.get('SMTP_PASSWORD');
    this.transporter = nodemailer.createTransport({
      host: config.get('SMTP_HOST'),
      port: config.get('SMTP_PORT'),
      secure: config.get('SMTP_SECURE'),
      auth: user && pass ? { user, pass } : undefined,
    });
  }

  get webBaseUrl(): string {
    return this.config.get('WEB_BASE_URL').replace(/\/$/, '');
  }

  async send(message: MailMessage): Promise<boolean> {
    if (this.config.get('NODE_ENV') === 'test') {
      return true;
    }
    try {
      await this.transporter.sendMail({
        from: this.config.get('MAIL_FROM'),
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        ...(message.icalEvent
          ? {
              icalEvent: {
                filename: message.icalEvent.filename ?? 'pawsnora-jadwal.ics',
                method: message.icalEvent.method,
                content: message.icalEvent.content,
              },
            }
          : {}),
      });
      return true;
    } catch (err) {
      this.logger.error(
        { err: err instanceof Error ? err.message : String(err), to: message.to },
        'Gagal mengirim email transaksional',
      );
      return false;
    }
  }

  /** Templat email transaksional berbasis tabel berbahasa Indonesia dengan blok terstruktur & opsional tombol aksi / .ics. */
  async sendActionEmail(params: ActionEmailParams): Promise<boolean> {
    const resolvedBrand = params.brandName?.trim() || 'Pawsnora';
    const { html, text } = buildActionEmailTemplate(params);

    const resolvedIcalEvent: MailIcalEvent | undefined = params.icalEvent
      ? {
          ...params.icalEvent,
          filename: params.icalEvent.filename ?? buildIcsFilename(resolvedBrand),
        }
      : undefined;

    return this.send({
      to: params.to,
      subject: params.subject,
      text,
      html,
      icalEvent: resolvedIcalEvent,
    });
  }
}
