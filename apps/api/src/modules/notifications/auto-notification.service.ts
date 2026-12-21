import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { MailService } from '../../common/mail/mail.service';
import {
  ENQUEUE_IN_APP_DELIVERY_SQL,
  ENQUEUE_WHATSAPP_DELIVERY_SQL,
  FIND_CUSTOMER_CONTACT_BY_ID_SQL,
} from './auto-notification.queries';
import type {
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

  sendCustomerEmailBestEffort(params: TransactionalEmailParams): void {
    const email = params.to?.trim();
    if (!email || !email.includes('@')) return;
    void this.mail
      .sendActionEmail({
        to: email,
        subject: params.subject,
        heading: params.heading,
        body: params.body,
        actionLabel: params.actionLabel ?? 'Buka Portal Anabul',
        actionUrl: params.actionUrl ?? `${this.mail.webBaseUrl}/portal`,
        footnote: 'Notifikasi otomatis dari PetCare OS.',
      })
      .catch(() => undefined);
  }

  private normalizeIndonesianPhone(raw: string | null | undefined): string | null {
    if (!raw) return null;
    const digits = raw.replace(/[^\d]/g, '');
    if (digits.length < 8) return null;
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    return digits;
  }
}
