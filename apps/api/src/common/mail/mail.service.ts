import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { AppConfigService } from '../../config/app-config.service';

export interface MailIcalEvent {
  method: 'REQUEST' | 'CANCEL' | 'PUBLISH';
  content: string;
  filename?: string;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  icalEvent?: MailIcalEvent;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Pengirim email transaksional (verifikasi email, reset kata sandi, undangan staf, serta undangan kalender .ics).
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

  /** Templat email sederhana berbahasa Indonesia dengan tombol aksi utama & opsional tombol Google Calendar / .ics. */
  async sendActionEmail(params: {
    to: string;
    subject: string;
    heading: string;
    body: string;
    actionLabel: string;
    actionUrl: string;
    secondaryActionLabel?: string;
    secondaryActionUrl?: string;
    footnote: string;
    icalEvent?: MailIcalEvent;
  }): Promise<boolean> {
    const secondaryHtml =
      params.secondaryActionLabel && params.secondaryActionUrl
        ? `<a href="${escapeHtml(params.secondaryActionUrl)}" style="display:inline-block;margin-left:8px;margin-top:8px;background:#ffffff;color:#0F5C4B;border:1px solid #0F5C4B;text-decoration:none;padding:11px 18px;border-radius:6px;font-size:14px;font-weight:600">${escapeHtml(params.secondaryActionLabel)}</a>`
        : '';

    const html = `<!doctype html><html lang="id"><body style="margin:0;background:#F5F2EA;font-family:Arial,Helvetica,sans-serif;color:#17211D">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#0F5C4B;margin:0 0 16px">Pawsnora</p>
<h1 style="font-size:22px;line-height:1.3;margin:0 0 12px">${escapeHtml(params.heading)}</h1>
<p style="font-size:15px;line-height:1.6;margin:0 0 24px">${escapeHtml(params.body)}</p>
<div>
<a href="${escapeHtml(params.actionUrl)}" style="display:inline-block;margin-top:8px;background:#0F5C4B;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;font-size:15px;font-weight:600">${escapeHtml(params.actionLabel)}</a>${secondaryHtml}
</div>
<p style="font-size:13px;line-height:1.5;color:#5b655f;margin:24px 0 0">Atau salin tautan ini ke peramban Anda:<br><span style="word-break:break-all">${escapeHtml(params.actionUrl)}</span></p>
<p style="font-size:13px;line-height:1.5;color:#5b655f;margin:20px 0 0">${escapeHtml(params.footnote)}</p>
</div></body></html>`;

    const secondaryText =
      params.secondaryActionLabel && params.secondaryActionUrl
        ? `\n${params.secondaryActionLabel}: ${params.secondaryActionUrl}`
        : '';
    const text = `${params.heading}\n\n${params.body}\n\n${params.actionLabel}: ${params.actionUrl}${secondaryText}\n\n${params.footnote}`;

    return this.send({
      to: params.to,
      subject: params.subject,
      text,
      html,
      icalEvent: params.icalEvent,
    });
  }
}
