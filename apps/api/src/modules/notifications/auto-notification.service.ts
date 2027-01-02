import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { MailService } from '../../common/mail/mail.service';
import {
  ENQUEUE_IN_APP_DELIVERY_SQL,
  ENQUEUE_WHATSAPP_DELIVERY_SQL,
  FIND_BRANCH_NOTIFY_TARGET_SQL,
  FIND_CUSTOMER_CONTACT_BY_ID_SQL,
  FIND_PET_PRIMARY_OWNER_CONTACT_SQL,
} from './auto-notification.queries';
import type {
  AutoNotifyBranchTargetRow,
  AutoNotifyCustomerContactRow,
  EnqueueDeliveryRow,
  EnqueueWhatsappParams,
  TransactionalEmailParams,
} from './auto-notification.types';

/**
 * Orkestrasi notifikasi otomatis lintas modul (WhatsApp antrean worker + In-App + Email transaksional).
 * Semua pengiriman WA bersifat idempoten via `notification_deliveries(organization_id, idempotency_key)`
 * dan dieksekusi oleh `QueueWorkersService.dispatchPendingWhatsapp` (mematuhi jam tenang 21:00–08:00 WIB).
 */
@Injectable()
export class AutoNotificationService {
  constructor(private readonly mail: MailService) {}

  async enqueueWhatsappInTx(client: PoolClient, params: EnqueueWhatsappParams): Promise<boolean> {
    const cleanPhone = this.normalizeIndonesianPhone(params.recipientPhone);
    if (!cleanPhone) {
      return false;
    }
    const res = await client.query<EnqueueDeliveryRow>(ENQUEUE_WHATSAPP_DELIVERY_SQL, [
      params.organizationId,
      params.recipientUserId ?? null,
      params.recipientCustomerId ?? null,
      cleanPhone,
      params.subject.slice(0, 140),
      params.body,
      params.idempotencyKey ?? null,
    ]);
    return (res.rowCount ?? res.rows.length) > 0;
  }

  async enqueueInAppInTx(
    client: PoolClient,
    params: {
      organizationId: string;
      recipientUserId: string;
      subject: string;
      body: string;
      idempotencyKey?: string;
    },
  ): Promise<boolean> {
    const res = await client.query<EnqueueDeliveryRow>(ENQUEUE_IN_APP_DELIVERY_SQL, [
      params.organizationId,
      params.recipientUserId,
      params.subject.slice(0, 140),
      params.body,
      params.idempotencyKey ?? null,
    ]);
    return (res.rowCount ?? res.rows.length) > 0;
  }

  async findCustomerContactInTx(
    client: PoolClient,
    params: {
      organizationId: string;
      customerId: string;
      petId?: string | null;
      branchId?: string | null;
    },
  ): Promise<AutoNotifyCustomerContactRow | null> {
    const res = await client.query<AutoNotifyCustomerContactRow>(FIND_CUSTOMER_CONTACT_BY_ID_SQL, [
      params.organizationId,
      params.customerId,
      params.petId ?? null,
      params.branchId ?? null,
    ]);
    return res.rows[0] ?? null;
  }

  async findPetPrimaryOwnerContactInTx(
    client: PoolClient,
    params: {
      organizationId: string;
      petId: string;
      branchId?: string | null;
    },
  ): Promise<AutoNotifyCustomerContactRow | null> {
    const res = await client.query<AutoNotifyCustomerContactRow>(
      FIND_PET_PRIMARY_OWNER_CONTACT_SQL,
      [params.organizationId, params.petId, params.branchId ?? null],
    );
    return res.rows[0] ?? null;
  }

  async findBranchNotifyTargetInTx(
    client: PoolClient,
    organizationId: string,
    branchId?: string | null,
  ): Promise<AutoNotifyBranchTargetRow | null> {
    const res = await client.query<AutoNotifyBranchTargetRow>(FIND_BRANCH_NOTIFY_TARGET_SQL, [
      organizationId,
      branchId ?? null,
    ]);
    return res.rows[0] ?? null;
  }

  sendCustomerEmailBestEffort(params: TransactionalEmailParams): void {
    const email = params.to?.trim();
    if (!email || !email.includes('@')) return;
    const resolvedBrand = params.brandName?.trim() || undefined;
    const resolvedSubtitle = params.brandSubtitle?.trim() || undefined;
    const defaultFootnote = resolvedBrand
      ? `Notifikasi otomatis dari ${resolvedBrand}.`
      : 'Notifikasi otomatis layanan pelanggan.';
    void this.mail
      .sendActionEmail({
        to: email,
        subject: params.subject,
        heading: params.heading,
        body: params.body,
        brandName: resolvedBrand,
        brandSubtitle: resolvedSubtitle,
        badge: params.badge,
        highlightBox: params.highlightBox,
        details: params.details,
        itemsTable: params.itemsTable,
        noticeBox: params.noticeBox,
        actionLabel: params.actionLabel ?? 'Buka Portal Anabul',
        actionUrl: params.actionUrl ?? `${this.mail.webBaseUrl}/portal`,
        secondaryActionLabel: params.secondaryActionLabel,
        secondaryActionUrl: params.secondaryActionUrl,
        icalEvent: params.icalEvent,
        footnote: params.footnote?.trim() || defaultFootnote,
      })
      .catch(() => undefined);
  }

  sendBusinessEmailBestEffort(params: TransactionalEmailParams): void {
    const email = params.to?.trim();
    if (!email || !email.includes('@')) return;
    const resolvedBrand = params.brandName?.trim() || undefined;
    const resolvedSubtitle = params.brandSubtitle?.trim() || undefined;
    const defaultFootnote = resolvedBrand
      ? `Notifikasi operasional otomatis untuk ${resolvedBrand}.`
      : 'Notifikasi operasional otomatis.';
    void this.mail
      .sendActionEmail({
        to: email,
        subject: params.subject,
        heading: params.heading,
        body: params.body,
        brandName: resolvedBrand,
        brandSubtitle: resolvedSubtitle,
        badge: params.badge,
        highlightBox: params.highlightBox,
        details: params.details,
        itemsTable: params.itemsTable,
        noticeBox: params.noticeBox,
        actionLabel: params.actionLabel ?? 'Buka Dashboard Bisnis',
        actionUrl: params.actionUrl ?? `${this.mail.webBaseUrl}/select-org`,
        secondaryActionLabel: params.secondaryActionLabel,
        secondaryActionUrl: params.secondaryActionUrl,
        icalEvent: params.icalEvent,
        footnote: params.footnote?.trim() || defaultFootnote,
      })
      .catch(() => undefined);
  }

  formatDateTimeInTimezone(date: Date, timeZone?: string | null): string {
    if (Number.isNaN(date.getTime())) return '-';
    const tz = this.normalizeTimeZone(timeZone);
    const datePart = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: tz,
    }).format(date);
    const timeParts = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: tz,
    }).formatToParts(date);
    const hour = timeParts.find((p) => p.type === 'hour')?.value ?? '12';
    const minute = timeParts.find((p) => p.type === 'minute')?.value ?? '00';
    const dayPeriod = (timeParts.find((p) => p.type === 'dayPeriod')?.value ?? 'AM').toUpperCase();
    const label = this.resolveTimeZoneLabel(tz);
    return `${datePart}, ${hour}:${minute} ${dayPeriod} ${label}`;
  }

  private normalizeTimeZone(tz?: string | null): string {
    const trimmed = tz?.trim();
    if (!trimmed) return 'Asia/Jakarta';
    try {
      new Intl.DateTimeFormat('id-ID', { timeZone: trimmed }).format(new Date(0));
      return trimmed;
    } catch {
      return 'Asia/Jakarta';
    }
  }

  private resolveTimeZoneLabel(tz: string): string {
    if (tz === 'Asia/Jakarta' || tz === 'Asia/Pontianak') return 'WIB';
    if (tz === 'Asia/Makassar') return 'WITA';
    if (tz === 'Asia/Jayapura') return 'WIT';
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        timeZoneName: 'short',
      }).formatToParts(new Date());
      return parts.find((p) => p.type === 'timeZoneName')?.value ?? tz;
    } catch {
      return 'WIB';
    }
  }

  get webBaseUrl(): string {
    return this.mail.webBaseUrl;
  }

  private normalizeIndonesianPhone(raw: string | null | undefined): string | null {
    if (!raw) return null;
    const digits = raw.replace(/[^\d]/g, '');
    if (digits.length < 8) return null;
    if (digits.startsWith('0062')) return `62${digits.slice(4)}`;
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    if (digits.startsWith('8')) return `62${digits}`;
    return digits;
  }
}
