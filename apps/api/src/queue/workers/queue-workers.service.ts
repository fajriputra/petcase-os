import { Injectable, Logger } from '@nestjs/common';
import crypto from 'node:crypto';
import net from 'node:net';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import { MailService } from '../../common/mail/mail.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { decryptAesGcm } from '../../common/security/crypto.util';
import { AppConfigService } from '../../config/app-config.service';
import { AutoNotificationService } from '../../modules/notifications/auto-notification.service';
import {
  ENQUEUE_IN_APP_DELIVERY_SQL,
  ENQUEUE_WHATSAPP_DELIVERY_SQL,
  LIST_UPCOMING_APPOINTMENT_REMINDERS_SQL,
  LIST_UPCOMING_VACCINE_REMINDERS_SQL,
} from '../../modules/notifications/auto-notification.queries';
import type { ScheduledReminderCandidateRow } from '../../modules/notifications/auto-notification.types';
import { PrismaService } from '../../database/prisma.service';
import { StorageService } from '../../storage/storage.service';
import {
  CLAMAV_DEFAULT_PORT,
  CLAMAV_MAX_SCAN_BYTES,
  CLAMAV_TIMEOUT_MS,
  FILE_SCAN_BATCH_LIMIT,
  SAFE_FILE_MIME_TYPES,
  STOREFRONT_ORDER_UNPAID_EXPIRY_MINUTES,
  WEBHOOK_BATCH_LIMIT,
  WEBHOOK_CIRCUIT_BREAKER_THRESHOLD,
  WEBHOOK_HTTP_TIMEOUT_MS,
  WHATSAPP_BATCH_LIMIT,
  WHATSAPP_HTTP_TIMEOUT_MS,
  WHATSAPP_QUIET_END_HOUR_WIB,
  WHATSAPP_QUIET_START_HOUR_WIB,
} from './workers.constants';
import {
  CANCEL_EXPIRED_STOREFRONT_ORDER_SQL,
  CLAIM_SUBSCRIPTION_REMINDER_MARKER_SQL,
  COUNT_ALL_PENDING_WHATSAPP_SQL,
  DELETE_EXPIRED_SESSIONS_SQL,
  ENQUEUE_OUTBOX_WEBHOOK_DELIVERIES_SQL,
  EXPIRE_ORPHAN_PENDING_FILES_SQL,
  EXPIRE_TRIAL_OR_ACTIVE_SUBSCRIPTIONS_SQL,
  FIND_ACTIVE_WHATSAPP_CHANNEL_SQL,
  FIND_SUBSCRIPTION_EXPIRY_REMINDER_CANDIDATE_SQL,
  INSERT_EXPIRED_ORDER_TRACKING_EVENT_SQL,
  LIST_ACTIVE_ORGANIZATION_IDS_SQL,
  LIST_ENABLED_REENGAGEMENT_SCHEDULES_SQL,
  LIST_EXPIRED_UNPAID_STOREFRONT_ORDERS_SQL,
  LIST_INACTIVE_CUSTOMERS_FOR_AUTO_REENGAGEMENT_SQL,
  LIST_PENDING_WEBHOOK_DELIVERIES_SQL,
  LIST_PENDING_WHATSAPP_DELIVERIES_SQL,
  LIST_QUARANTINED_FILES_SQL,
  MARK_FILE_SCAN_CLEAN_SQL,
  MARK_FILE_SCAN_REJECTED_SQL,
  MARK_WHATSAPP_DELIVERY_FAILED_SQL,
  MARK_WHATSAPP_DELIVERY_SENT_SQL,
  RECORD_WEBHOOK_ENDPOINT_FAILURE_SQL,
  RELEASE_EXPIRED_ORDER_RESERVATIONS_SQL,
  RESET_WEBHOOK_ENDPOINT_FAILURES_SQL,
  SUSPEND_OVERDUE_SUBSCRIPTIONS_SQL,
  UPDATE_WEBHOOK_DELIVERY_RESULT_SQL,
} from './workers.queries';
import type {
  ActiveWhatsappChannelRow,
  AutoReengagementCustomerRow,
  AutoReengagementScheduleRow,
  DeliverPendingWebhooksQueryRow,
  DeliverPendingWebhooksQueryRow2,
  DispatchPendingWhatsappQueryRow,
  FileHygieneRunSummary,
  MaintenanceCycleSummary,
  OutboxJobPayload,
  PendingWebhookDeliveryRow,
  PendingWhatsappDeliveryRow,
  QuarantinedFileRow,
  ScanPendingFilesAndCleanupOrphansQueryRow,
  StorefrontOrderExpiryRunSummary,
  SubscriptionExpiryReminderCandidateRow,
  SubscriptionLifecycleRunSummary,
  WebhookDeliveryRunSummary,
  WhatsappDispatchRunSummary,
} from './workers.types';

/**
 * Layanan Worker Deterministik BullMQ & Siklus Pemeliharaan Asinkron (ADR-0010, ADR-0013).
 * Selalu dapat diinjeksi untuk pemicuan manual/terjadwal bahkan saat worker Redis dimatikan di Jest.
 */
@Injectable()
export class QueueWorkersService {
  private readonly logger = new Logger(QueueWorkersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly config: AppConfigService,
    private readonly storage: StorageService,
    private readonly cache: AuthCacheService,
    private readonly autoNotify: AutoNotificationService,
    private readonly mail: MailService,
  ) {}

  async handleDomainEventJob(jobName: string, payload: OutboxJobPayload): Promise<void> {
    this.logger.debug(
      { jobName, eventId: payload.event_id, orgId: payload.organization_id },
      'Memproses job event domain BullMQ',
    );
    await this.deliverPendingWebhooks(payload.organization_id);
  }

  /**
   * 1. Menyelaraskan outbox_events ke webhook_deliveries untuk endpoint aktif yang berlangganan.
   * 2. Menandatangani payload dengan HMAC-SHA256 & mengirim HTTP POST (timeout 5 detik).
   * 3. Menerapkan circuit-breaker jika kegagalan berturut-turut melampaui ambang batas.
   */
  async deliverPendingWebhooks(targetOrgId?: string): Promise<WebhookDeliveryRunSummary> {
    const orgIds = targetOrgId ? [targetOrgId] : await this.listActiveOrganizationIds();
    const summary: WebhookDeliveryRunSummary = {
      enqueued: 0,
      delivered: 0,
      simulated: 0,
      failed: 0,
      circuit_broken: 0,
    };
    const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    const isTestEnv = this.config.get('NODE_ENV') === 'test';

    for (const orgId of orgIds) {
      await this.prisma.withTenantTransaction(orgId, async (client) => {
        const enqueuedRes = await client.query<DeliverPendingWebhooksQueryRow>(
          ENQUEUE_OUTBOX_WEBHOOK_DELIVERIES_SQL,
          [orgId],
        );
        summary.enqueued += enqueuedRes.rowCount ?? enqueuedRes.rows.length;

        const pendingRes = await client.query<PendingWebhookDeliveryRow>(
          LIST_PENDING_WEBHOOK_DELIVERIES_SQL,
          [orgId, WEBHOOK_BATCH_LIMIT],
        );

        for (const row of pendingRes.rows) {
          const signingSecret = this.safeDecryptSecret(row.encrypted_signing_key, masterKey);
          const timestamp = Math.floor(Date.now() / 1000);
          const bodyStr = JSON.stringify({
            delivery_id: row.delivery_id,
            event_id: row.outbox_event_id,
            event_type: row.event_type,
            organization_id: row.organization_id,
            occurred_at: new Date().toISOString(),
            data: row.event_payload ?? {},
          });
          const signature = crypto
            .createHmac('sha256', signingSecret)
            .update(`${timestamp}.${bodyStr}`)
            .digest('hex');

          if (this.shouldSimulateWebhookTarget(row.endpoint_url, isTestEnv)) {
            await client.query(UPDATE_WEBHOOK_DELIVERY_RESULT_SQL, [
              row.delivery_id,
              orgId,
              'DELIVERED',
              200,
              'SIMULATED_SANDBOX_DELIVERY_OK',
              1,
            ]);
            await client.query(RESET_WEBHOOK_ENDPOINT_FAILURES_SQL, [
              row.webhook_endpoint_id,
              orgId,
            ]);
            summary.delivered += 1;
            summary.simulated += 1;
            continue;
          }

          const startedAt = Date.now();
          let httpStatusCode: number | null = null;
          let responseExcerpt = '';
          let ok = false;

          try {
            const resp = await fetch(row.endpoint_url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PetCare-OS-Webhook/1.0',
                'X-PetCare-Event': row.event_type,
                'X-PetCare-Delivery-Id': row.delivery_id,
                'X-PetCare-Signature': `t=${timestamp},v1=${signature}`,
              },
              body: bodyStr,
              signal: AbortSignal.timeout(WEBHOOK_HTTP_TIMEOUT_MS),
            });
            httpStatusCode = resp.status;
            const text = await resp.text().catch(() => '');
            responseExcerpt = text.slice(0, 500);
            ok = resp.ok;
          } catch (err) {
            responseExcerpt =
              err instanceof Error ? err.message.slice(0, 500) : String(err).slice(0, 500);
            ok = false;
          }

          const durationMs = Math.max(1, Date.now() - startedAt);
          if (ok) {
            await client.query(UPDATE_WEBHOOK_DELIVERY_RESULT_SQL, [
              row.delivery_id,
              orgId,
              'DELIVERED',
              httpStatusCode,
              responseExcerpt || 'OK',
              durationMs,
            ]);
            await client.query(RESET_WEBHOOK_ENDPOINT_FAILURES_SQL, [
              row.webhook_endpoint_id,
              orgId,
            ]);
            summary.delivered += 1;
          } else {
            await client.query(UPDATE_WEBHOOK_DELIVERY_RESULT_SQL, [
              row.delivery_id,
              orgId,
              'FAILED',
              httpStatusCode,
              responseExcerpt || 'WEBHOOK_DELIVERY_FAILED',
              durationMs,
            ]);
            const failRes = await client.query<DeliverPendingWebhooksQueryRow2>(
              RECORD_WEBHOOK_ENDPOINT_FAILURE_SQL,
              [row.webhook_endpoint_id, orgId, WEBHOOK_CIRCUIT_BREAKER_THRESHOLD],
            );
            summary.failed += 1;
            if (failRes.rows[0] && !failRes.rows[0].is_active) {
              summary.circuit_broken += 1;
            }
          }
        }
      });
    }

    return summary;
  }

  /**
   * Mengirim antrean notifikasi WHATSAPP yang masih `PENDING`.
   * Menegakkan jam tenang 21:00–08:00 WIB (Asia/Jakarta) sesuai kebijakan komunikasi pasien.
   */
  async dispatchPendingWhatsapp(options?: {
    bypassQuietHours?: boolean;
    now?: Date;
  }): Promise<WhatsappDispatchRunSummary> {
    const orgIds = await this.listActiveOrganizationIds();
    const quiet = !options?.bypassQuietHours && this.isWhatsappQuietHoursWib(options?.now);

    if (quiet) {
      let deferred = 0;
      for (const orgId of orgIds) {
        deferred += await this.prisma.withTenantTransaction(orgId, async (client) => {
          const cnt = await client.query<DispatchPendingWhatsappQueryRow>(
            COUNT_ALL_PENDING_WHATSAPP_SQL,
            [orgId],
          );
          return Number(cnt.rows[0]?.count ?? 0);
        });
      }
      return {
        skipped_quiet_hours: true,
        sent: 0,
        simulated: 0,
        failed: 0,
        deferred,
      };
    }

    const summary: WhatsappDispatchRunSummary = {
      skipped_quiet_hours: false,
      sent: 0,
      simulated: 0,
      failed: 0,
      deferred: 0,
    };
    const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    const isTestEnv = this.config.get('NODE_ENV') === 'test';
    const envMetaToken = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN?.trim() || null;

    for (const orgId of orgIds) {
      await this.prisma.withTenantTransaction(orgId, async (client) => {
        const pendingRes = await client.query<PendingWhatsappDeliveryRow>(
          LIST_PENDING_WHATSAPP_DELIVERIES_SQL,
          [orgId, WHATSAPP_BATCH_LIMIT],
        );
        if (pendingRes.rows.length === 0) {
          return;
        }

        const channelRes = await client.query<ActiveWhatsappChannelRow>(
          FIND_ACTIVE_WHATSAPP_CHANNEL_SQL,
          [orgId],
        );
        const channel = channelRes.rows[0];
        if (!channel) {
          summary.deferred += pendingRes.rows.length;
          return;
        }

        const metaToken =
          this.extractMetaAccessToken(channel.encrypted_config, masterKey) ?? envMetaToken;
        const evoGatewayUrl =
          this.config.get('WHATSAPP_QR_GATEWAY_URL')?.replace(/\/+$/, '') || null;
        const evoApiKey = this.config.get('WHATSAPP_QR_GATEWAY_API_KEY') || null;
        const canSendMetaLive =
          !isTestEnv &&
          Boolean(metaToken) &&
          channel.adapter_type === 'WHATSAPP_CLOUD_OFFICIAL' &&
          channel.connection_status === 'CONNECTED';
        const canSendEvolutionLive =
          !isTestEnv &&
          Boolean(evoGatewayUrl) &&
          channel.connection_status === 'CONNECTED' &&
          !canSendMetaLive;

        for (const msg of pendingRes.rows) {
          const rawDigits = (msg.destination ?? '').replace(/[^\d]/g, '');
          const recipientPhone = rawDigits.startsWith('0') ? `62${rawDigits.slice(1)}` : rawDigits;
          if (!recipientPhone) {
            await client.query(MARK_WHATSAPP_DELIVERY_FAILED_SQL, [
              msg.id,
              orgId,
              'Nomor tujuan WhatsApp kosong atau tidak valid.',
            ]);
            summary.failed += 1;
            continue;
          }

          if (!canSendMetaLive && !canSendEvolutionLive) {
            const sandboxId = `wamid.sandbox.${msg.id.replace(/-/g, '').slice(0, 16)}`;
            await client.query(MARK_WHATSAPP_DELIVERY_SENT_SQL, [msg.id, orgId, sandboxId]);
            summary.sent += 1;
            summary.simulated += 1;
            continue;
          }

          if (canSendEvolutionLive && evoGatewayUrl) {
            try {
              const sessionName = `pawsnora_${orgId.slice(0, 8)}_${channel.id.slice(0, 8)}`;
              const headers: Record<string, string> = { 'Content-Type': 'application/json' };
              if (evoApiKey) headers['apikey'] = evoApiKey;

              const resp = await fetch(
                `${evoGatewayUrl}/message/sendText/${encodeURIComponent(sessionName)}`,
                {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    number: recipientPhone,
                    text: msg.rendered_body,
                  }),
                  signal: AbortSignal.timeout(WHATSAPP_HTTP_TIMEOUT_MS),
                },
              );
              const rawText = await resp.text().catch(() => '');
              if (!resp.ok) {
                await client.query(MARK_WHATSAPP_DELIVERY_FAILED_SQL, [
                  msg.id,
                  orgId,
                  `EVOLUTION_HTTP_${resp.status}: ${rawText.slice(0, 300)}`,
                ]);
                summary.failed += 1;
                continue;
              }
              let providerMsgId = `evo.live.${msg.id.slice(0, 12)}`;
              try {
                const parsed = JSON.parse(rawText) as { key?: { id?: string } };
                if (parsed.key?.id) providerMsgId = parsed.key.id;
              } catch {
                // fallback to generated message id
              }
              await client.query(MARK_WHATSAPP_DELIVERY_SENT_SQL, [msg.id, orgId, providerMsgId]);
              summary.sent += 1;
            } catch (err) {
              await client.query(MARK_WHATSAPP_DELIVERY_FAILED_SQL, [
                msg.id,
                orgId,
                err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300),
              ]);
              summary.failed += 1;
            }
            continue;
          }

          try {
            const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(channel.sender_identifier)}/messages`;
            const resp = await fetch(endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${metaToken}`,
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                recipient_type: 'individual',
                to: recipientPhone,
                type: 'text',
                text: { preview_url: false, body: msg.rendered_body },
              }),
              signal: AbortSignal.timeout(WHATSAPP_HTTP_TIMEOUT_MS),
            });

            const rawText = await resp.text().catch(() => '');
            if (!resp.ok) {
              await client.query(MARK_WHATSAPP_DELIVERY_FAILED_SQL, [
                msg.id,
                orgId,
                `META_HTTP_${resp.status}: ${rawText.slice(0, 300)}`,
              ]);
              summary.failed += 1;
              continue;
            }

            let providerMsgId = `wamid.live.${msg.id.slice(0, 12)}`;
            try {
              const parsed = JSON.parse(rawText) as { messages?: Array<{ id?: string }> };
              if (parsed.messages?.[0]?.id) {
                providerMsgId = parsed.messages[0].id;
              }
            } catch {
              // fallback to generated message id
            }

            await client.query(MARK_WHATSAPP_DELIVERY_SENT_SQL, [msg.id, orgId, providerMsgId]);
            summary.sent += 1;
          } catch (err) {
            await client.query(MARK_WHATSAPP_DELIVERY_FAILED_SQL, [
              msg.id,
              orgId,
              err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300),
            ]);
            summary.failed += 1;
          }
        }
      });
    }

    return summary;
  }

  /**
   * 1. Menandai `file_assets` yatim (`PENDING` > 24 jam) menjadi `DELETED`.
   * 2. Memindai berkas `QUARANTINED` (atau tanpa `verified_mime_type`):
   *    - Jika `CLAMAV_HOST` dikonfigurasi -> memindai melalui protokol TCP `INSTREAM`.
   *    - Jika tidak -> memvalidasi `declared_mime_type` terhadap daftar aman dan menandai `READY`.
   */
  async scanPendingFilesAndCleanupOrphans(): Promise<FileHygieneRunSummary> {
    const orgIds = await this.listActiveOrganizationIds();
    const clamavHost = process.env.CLAMAV_HOST?.trim() || null;
    const clamavPort = Number(process.env.CLAMAV_PORT || CLAMAV_DEFAULT_PORT);

    const summary: FileHygieneRunSummary = {
      orphans_deleted: 0,
      scanned_clean: 0,
      scanned_rejected: 0,
      clamav_enabled: Boolean(clamavHost),
      expired_sessions_removed: 0,
    };

    for (const orgId of orgIds) {
      await this.prisma.withTenantTransaction(orgId, async (client) => {
        const orphanRes = await client.query<DeliverPendingWebhooksQueryRow>(
          EXPIRE_ORPHAN_PENDING_FILES_SQL,
          [orgId],
        );
        summary.orphans_deleted += orphanRes.rowCount ?? orphanRes.rows.length;

        const scanRes = await client.query<QuarantinedFileRow>(LIST_QUARANTINED_FILES_SQL, [
          orgId,
          FILE_SCAN_BATCH_LIMIT,
        ]);

        for (const file of scanRes.rows) {
          const normalizedMime = file.declared_mime_type.trim().toLowerCase();
          if (!SAFE_FILE_MIME_TYPES.has(normalizedMime)) {
            await client.query(MARK_FILE_SCAN_REJECTED_SQL, [file.id, orgId]);
            summary.scanned_rejected += 1;
            continue;
          }

          if (clamavHost) {
            const bytes = await this.storage.readObjectHeadBytes(
              file.object_key,
              CLAMAV_MAX_SCAN_BYTES,
            );
            const verdict = bytes
              ? await this.scanBufferWithClamAv(clamavHost, clamavPort, bytes)
              : 'CLEAN';
            if (verdict === 'INFECTED') {
              await client.query(MARK_FILE_SCAN_REJECTED_SQL, [file.id, orgId]);
              summary.scanned_rejected += 1;
              continue;
            }
          }

          await client.query(MARK_FILE_SCAN_CLEAN_SQL, [file.id, orgId, normalizedMime]);
          summary.scanned_clean += 1;
        }
      });
    }

    const sessRes = await this.prisma.queryGlobal<ScanPendingFilesAndCleanupOrphansQueryRow>(
      DELETE_EXPIRED_SESSIONS_SQL,
    );
    summary.expired_sessions_removed = sessRes.rowCount ?? sessRes.rows.length;

    return summary;
  }

  /**
   * Menegakkan siklus hidup langganan SaaS otomatis + pengingat idempoten H-3 & H-1:
   * - Pengingat Email, In-App & WhatsApp saat sisa masa `TRIALING` / `ACTIVE` tinggal <= 3 hari (H-3) atau <= 1 hari (H-1)
   * - `TRIALING` lewat `trial_ends_at` atau `ACTIVE` lewat `current_period_end` -> `PAST_DUE` (masa tenggang 7 hari)
   * - `PAST_DUE` lewat `grace_ends_at` -> `SUSPENDED` (rekam medis & faktur tetap read-only/ekspor 365 hari)
   */
  async processSubscriptionLifecycle(
    targetOrgId?: string,
  ): Promise<SubscriptionLifecycleRunSummary> {
    const orgIds = targetOrgId ? [targetOrgId] : await this.listActiveOrganizationIds();
    const summary: SubscriptionLifecycleRunSummary = {
      reminders_sent: 0,
      marked_past_due: 0,
      suspended: 0,
    };

    for (const orgId of orgIds) {
      let changed = false;
      let emailReminderJob: {
        to: string;
        subject: string;
        heading: string;
        body: string;
        actionUrl: string;
      } | null = null;

      await this.prisma.withTenantTransaction(orgId, async (client) => {
        // 1. Kirim pengingat H-3 & H-1 sebelum masa uji coba atau langganan aktif berakhir
        const candRes = await client.query<SubscriptionExpiryReminderCandidateRow>(
          FIND_SUBSCRIPTION_EXPIRY_REMINDER_CANDIDATE_SQL,
          [orgId],
        );
        const cand = candRes.rows[0];
        if (cand) {
          const targetExpiry =
            cand.status === 'TRIALING' && cand.trial_ends_at
              ? cand.trial_ends_at
              : cand.current_period_end;
          const remainingMs = targetExpiry.getTime() - Date.now();
          if (remainingMs > 0 && remainingMs <= 3 * 86_400_000) {
            const milestone = remainingMs <= 86_400_000 ? 'H1' : 'H3';
            const milestoneLabel = milestone === 'H1' ? 'H-1 (kurang dari 24 jam)' : 'H-3';
            const markerKey = `${cand.subscription_id}:${cand.status}:${targetExpiry.toISOString().slice(0, 10)}:${milestone}`;
            const claimRes = await client.query<DeliverPendingWebhooksQueryRow>(
              CLAIM_SUBSCRIPTION_REMINDER_MARKER_SQL,
              [
                orgId,
                cand.subscription_id,
                markerKey,
                JSON.stringify({
                  milestone,
                  status: cand.status,
                  expires_at: targetExpiry.toISOString(),
                }),
              ],
            );

            if (claimRes.rows[0]) {
              const isTrial = cand.status === 'TRIALING';
              const periodLabel = isTrial ? 'Uji Coba Gratis 14 Hari' : 'Langganan Aktif';
              const expiryDateLabel = new Intl.DateTimeFormat('id-ID', {
                dateStyle: 'long',
                timeZone: 'Asia/Jakarta',
              }).format(targetExpiry);
              const subject = `Pengingat ${milestoneLabel}: ${periodLabel} ${cand.plan_name} Pawsnora`;
              const body = `Halo ${cand.owner_name}, masa ${periodLabel.toLowerCase()} paket ${cand.plan_name} untuk ${cand.organization_name} akan berakhir pada ${expiryDateLabel}. Lakukan aktivasi atau perpanjangan melalui Checkout Midtrans agar operasional bisnis tetap berjalan lancar.`;

              await client.query(ENQUEUE_IN_APP_DELIVERY_SQL, [
                orgId,
                cand.owner_user_id,
                subject,
                body,
                `sub-rem-inapp:${markerKey}`,
              ]);

              if (cand.owner_phone && cand.owner_phone.trim().length >= 8) {
                await client.query(ENQUEUE_WHATSAPP_DELIVERY_SQL, [
                  orgId,
                  cand.owner_user_id,
                  null,
                  cand.owner_phone.trim(),
                  subject,
                  body,
                  `sub-rem-wa:${markerKey}`,
                ]);
              }

              emailReminderJob = {
                to: cand.owner_email,
                subject,
                heading: `${periodLabel} ${cand.organization_name} segera berakhir`,
                body,
                actionUrl: `${this.mail.webBaseUrl}/org/${cand.organization_slug}/settings/subscription`,
              };
              summary.reminders_sent += 1;
            }
          }
        }

        // 2. Transisi TRIALING/ACTIVE lewat batas -> PAST_DUE (masa tenggang 7 hari)
        const pastDueRes = await client.query<DeliverPendingWebhooksQueryRow>(
          EXPIRE_TRIAL_OR_ACTIVE_SUBSCRIPTIONS_SQL,
          [orgId],
        );
        const pastDueCount = pastDueRes.rowCount ?? pastDueRes.rows.length;
        if (pastDueCount > 0) {
          summary.marked_past_due += pastDueCount;
          changed = true;
        }

        // 3. Transisi PAST_DUE lewat masa tenggang -> SUSPENDED
        const suspendRes = await client.query<DeliverPendingWebhooksQueryRow>(
          SUSPEND_OVERDUE_SUBSCRIPTIONS_SQL,
          [orgId],
        );
        const suspendedCount = suspendRes.rowCount ?? suspendRes.rows.length;
        if (suspendedCount > 0) {
          summary.suspended += suspendedCount;
          changed = true;
        }
      });

      if (emailReminderJob) {
        const job = emailReminderJob as {
          to: string;
          subject: string;
          heading: string;
          body: string;
          actionUrl: string;
        };
        void this.mail
          .sendActionEmail({
            to: job.to,
            subject: job.subject,
            heading: job.heading,
            body: job.body,
            actionLabel: 'Kelola Langganan Sekarang',
            actionUrl: job.actionUrl,
            footnote: 'Pengingat otomatis ini dikirim oleh sistem penagihan Pawsnora.',
          })
          .catch(() => undefined);
      }

      if (changed) {
        await this.cache.invalidateOrgEntitlements(orgId);
      }
    }

    return summary;
  }

  /**
   * Menjadwalkan pengingat otomatis WhatsApp (idempoten harian):
   * - Pengingat Janji Temu H-1 (1–26 jam ke depan)
   * - Pengingat Vaksinasi Jatuh Tempo H-7
   */
  async enqueueScheduledReminders(targetOrgId?: string): Promise<{
    appointments_enqueued: number;
    vaccines_enqueued: number;
  }> {
    const orgIds = targetOrgId ? [targetOrgId] : await this.listActiveOrganizationIds();
    let appointmentsEnqueued = 0;
    let vaccinesEnqueued = 0;
    const todayKey = new Date().toISOString().slice(0, 10);

    for (const orgId of orgIds) {
      await this.prisma.withTenantTransaction(orgId, async (client) => {
        const apptRes = await client.query<ScheduledReminderCandidateRow>(
          LIST_UPCOMING_APPOINTMENT_REMINDERS_SQL,
          [orgId],
        );
        for (const row of apptRes.rows) {
          const inserted = await this.autoNotify.enqueueWhatsappInTx(client, {
            organizationId: orgId,
            recipientCustomerId: row.customer_id,
            recipientPhone: row.customer_phone,
            subject: `Pengingat Janji Temu ${row.pet_name}`,
            body: `Halo ${row.customer_name}, ini pengingat janji temu untuk ${row.pet_name} (${row.label}) di ${row.branch_name} pada ${row.target_date} WIB. Mohon hadir 10 menit lebih awal.`,
            idempotencyKey: `auto:appt-reminder:${row.ref_id}:${todayKey}`,
          });
          if (inserted) appointmentsEnqueued += 1;
        }

        const vacRes = await client.query<ScheduledReminderCandidateRow>(
          LIST_UPCOMING_VACCINE_REMINDERS_SQL,
          [orgId],
        );
        for (const row of vacRes.rows) {
          const inserted = await this.autoNotify.enqueueWhatsappInTx(client, {
            organizationId: orgId,
            recipientCustomerId: row.customer_id,
            recipientPhone: row.customer_phone,
            subject: `Pengingat Vaksin ${row.pet_name}`,
            body: `Halo ${row.customer_name}, jadwal vaksin ${row.label} untuk ${row.pet_name} jatuh tempo pada ${row.target_date}. Silakan jadwalkan kunjungan di ${row.branch_name} melalui Pawsnora.`,
            idempotencyKey: `auto:vac-reminder:${row.ref_id}:${todayKey}`,
          });
          if (inserted) vaccinesEnqueued += 1;
        }
      });
    }

    return {
      appointments_enqueued: appointmentsEnqueued,
      vaccines_enqueued: vaccinesEnqueued,
    };
  }

  /**
   * Menjadwalkan sapaan WA Re-Engagement otomatis harian untuk cabang yang mengaktifkan auto-schedule.
   */
  async enqueueScheduledReengagement(): Promise<{ enqueued: number }> {
    const orgIds = await this.listActiveOrganizationIds();
    const todayKey = new Date().toISOString().slice(0, 10);
    let enqueued = 0;

    for (const orgId of orgIds) {
      await this.prisma.withTenantTransaction(orgId, async (client) => {
        const schedRes = await client.query<AutoReengagementScheduleRow>(
          LIST_ENABLED_REENGAGEMENT_SCHEDULES_SQL,
          [orgId],
        );
        for (const sched of schedRes.rows) {
          const meta = sched.metadata ?? {};
          const days = Math.max(7, Number(meta.inactive_days_threshold ?? 30));
          const template = String(
            meta.message_template ??
              'Halo Kak {{customer_name}}, sudah lama anabul belum berkunjung. Yuk jadwalkan kunjungan di cabang kami!',
          );
          const custRes = await client.query<AutoReengagementCustomerRow>(
            LIST_INACTIVE_CUSTOMERS_FOR_AUTO_REENGAGEMENT_SQL,
            [orgId, days],
          );
          for (const cust of custRes.rows) {
            const body = template.replace(/\{\{\s*customer_name\s*\}\}/gi, cust.full_name);
            const inserted = await this.autoNotify.enqueueWhatsappInTx(client, {
              organizationId: orgId,
              recipientCustomerId: cust.customer_id,
              recipientPhone: cust.phone,
              subject: 'Sapaan Pelanggan Setia',
              body,
              idempotencyKey: `auto:reengage:${sched.scope_key}:${cust.customer_id}:${todayKey}`,
            });
            if (inserted) enqueued += 1;
          }
        }
      });
    }
    return { enqueued };
  }

  /**
   * Membatalkan otomatis pesanan toko online `PENDING_PAYMENT` yang melewati batas waktu pembayaran
   * (kecuali bayar di lokasi / sudah mengunggah bukti bayar QRIS Statis) & melepaskan reservasi stoknya.
   */
  async expireUnpaidStorefrontOrders(
    expiryMinutes = STOREFRONT_ORDER_UNPAID_EXPIRY_MINUTES,
  ): Promise<StorefrontOrderExpiryRunSummary> {
    const orgIds = await this.listActiveOrganizationIds();
    const summary: StorefrontOrderExpiryRunSummary = {
      expired_orders: 0,
      released_reservations: 0,
    };

    for (const orgId of orgIds) {
      await this.prisma.withTenantTransaction(orgId, async (client) => {
        const candidates = await client.query<{ id: string; order_number: string }>(
          LIST_EXPIRED_UNPAID_STOREFRONT_ORDERS_SQL,
          [orgId, expiryMinutes],
        );

        for (const ord of candidates.rows) {
          await client.query(CANCEL_EXPIRED_STOREFRONT_ORDER_SQL, [orgId, ord.id]);
          const rel = await client.query<{ id: string }>(RELEASE_EXPIRED_ORDER_RESERVATIONS_SQL, [
            orgId,
            ord.id,
          ]);
          await client.query(INSERT_EXPIRED_ORDER_TRACKING_EVENT_SQL, [
            orgId,
            ord.id,
            `Pesanan ${ord.order_number} dibatalkan otomatis karena melewati batas waktu pembayaran (${expiryMinutes} menit) dan reservasi stok telah dilepaskan.`,
          ]);
          summary.expired_orders += 1;
          summary.released_reservations += rel.rowCount ?? rel.rows.length;
        }
      });
    }

    return summary;
  }

  /**
   * Menjalankan satu siklus penuh pemeliharaan asinkron (Outbox + Webhook + Pengingat + Re-Engagement + WhatsApp + File Hygiene + Siklus Langganan + Auto-Expire Order Toko Online).
   */
  async runMaintenanceCycle(options?: {
    bypassQuietHours?: boolean;
  }): Promise<MaintenanceCycleSummary> {
    const outboxResult = await this.outbox.relayPendingBatch();
    const webhooksResult = await this.deliverPendingWebhooks();
    await this.enqueueScheduledReminders();
    await this.enqueueScheduledReengagement();
    const whatsappResult = await this.dispatchPendingWhatsapp({
      bypassQuietHours: options?.bypassQuietHours,
    });
    const filesResult = await this.scanPendingFilesAndCleanupOrphans();
    const subscriptionsResult = await this.processSubscriptionLifecycle();
    const storefrontOrdersResult = await this.expireUnpaidStorefrontOrders();

    return {
      executed_at: new Date().toISOString(),
      outbox: outboxResult,
      webhooks: webhooksResult,
      whatsapp: whatsappResult,
      files: filesResult,
      subscriptions: subscriptionsResult,
      storefront_orders: storefrontOrdersResult,
    };
  }

  isWhatsappQuietHoursWib(now = new Date()): boolean {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      hour12: false,
    }).format(now);
    const hour = Number(hourStr) % 24;
    return hour >= WHATSAPP_QUIET_START_HOUR_WIB || hour < WHATSAPP_QUIET_END_HOUR_WIB;
  }

  private async listActiveOrganizationIds(): Promise<string[]> {
    const res = await this.prisma.queryGlobal<ScanPendingFilesAndCleanupOrphansQueryRow>(
      LIST_ACTIVE_ORGANIZATION_IDS_SQL,
    );
    return res.rows.map((r) => r.id);
  }

  private shouldSimulateWebhookTarget(rawUrl: string, isTestEnv: boolean): boolean {
    try {
      const host = new URL(rawUrl).hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host.endsWith('.example') ||
        host.endsWith('.test') ||
        host.endsWith('.invalid') ||
        host === 'example.com' ||
        host.endsWith('.example.com') ||
        host === 'example.org' ||
        host.endsWith('.example.org')
      ) {
        return true;
      }
      return isTestEnv;
    } catch {
      return isTestEnv;
    }
  }

  private safeDecryptSecret(ciphertext: string, masterKey: string): string {
    try {
      return decryptAesGcm(ciphertext, masterKey);
    } catch {
      return ciphertext;
    }
  }

  private extractMetaAccessToken(encryptedConfig: string | null, masterKey: string): string | null {
    if (!encryptedConfig) return null;
    try {
      const decrypted = decryptAesGcm(encryptedConfig, masterKey);
      const parsed = JSON.parse(decrypted) as Record<string, unknown>;
      const token =
        (typeof parsed.access_token === 'string' && parsed.access_token.trim()) ||
        (typeof parsed.token === 'string' && parsed.token.trim()) ||
        null;
      return token;
    } catch {
      return null;
    }
  }

  private scanBufferWithClamAv(
    host: string,
    port: number,
    buffer: Buffer,
  ): Promise<'CLEAN' | 'INFECTED'> {
    return new Promise((resolve) => {
      const socket = net.createConnection({ host, port });
      let response = '';
      let settled = false;

      const finish = (verdict: 'CLEAN' | 'INFECTED') => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve(verdict);
      };

      socket.setTimeout(CLAMAV_TIMEOUT_MS, () => {
        this.logger.warn({ host, port }, 'ClamAV INSTREAM timeout; fallback CLEAN');
        finish('CLEAN');
      });

      socket.on('error', (err) => {
        this.logger.warn({ host, port, err: err.message }, 'ClamAV TCP gagal; fallback CLEAN');
        finish('CLEAN');
      });

      socket.on('data', (chunk) => {
        response += chunk.toString('utf8');
      });

      socket.on('end', () => {
        const upper = response.toUpperCase();
        finish(upper.includes('FOUND') ? 'INFECTED' : 'CLEAN');
      });

      socket.on('connect', () => {
        socket.write(Buffer.from('zINSTREAM\0', 'ascii'));
        const lenBuf = Buffer.alloc(4);
        lenBuf.writeUInt32BE(buffer.length, 0);
        socket.write(lenBuf);
        if (buffer.length > 0) {
          socket.write(buffer);
        }
        const zeroBuf = Buffer.alloc(4);
        zeroBuf.writeUInt32BE(0, 0);
        socket.write(zeroBuf);
      });
    });
  }
}
