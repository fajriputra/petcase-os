import { Injectable, Logger } from '@nestjs/common';
import crypto from 'node:crypto';
import net from 'node:net';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import { MailService } from '../../common/mail/mail.service';
import type { ActionEmailParams } from '../../common/mail/mail.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { decryptAesGcm } from '../../common/security/crypto.util';
import { AppConfigService } from '../../config/app-config.service';
import { detectMimeFromMagicBytes } from '../../modules/files/files.constants';
import { stripImageMetadata } from '../../modules/files/image-sanitizer.util';
import { safeFetchWithPinnedDns } from '../../modules/integrations/ssrf-guard.util';
import { AutoNotificationService } from '../../modules/notifications/auto-notification.service';
import { RealtimeService } from '../../modules/realtime/realtime.service';
import {
  ENQUEUE_IN_APP_DELIVERY_SQL,
  ENQUEUE_WHATSAPP_DELIVERY_SQL,
  LIST_UPCOMING_VACCINE_REMINDERS_SQL,
} from '../../modules/notifications/auto-notification.queries';
import type {
  ScheduledReminderCandidateRow,
  TransactionalEmailParams,
} from '../../modules/notifications/auto-notification.types';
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
  CHECK_ACTIVE_WHATSAPP_CHANNEL_FOR_SCOPE_SQL,
  CHECK_ORG_WHATSAPP_ENTITLEMENT_ACTIVE_SQL,
  CLAIM_SUBSCRIPTION_REMINDER_MARKER_SQL,
  COUNT_ALL_PENDING_WHATSAPP_SQL,
  COUNT_DEFERRED_QUIET_WHATSAPP_SQL,
  COUNT_SENT_TODAY_WHATSAPP_SQL,
  DECREMENT_EXPIRED_ORDER_VOUCHER_USAGE_SQL,
  DELETE_EXPIRED_SESSIONS_SQL,
  ENQUEUE_OUTBOX_WEBHOOK_DELIVERIES_SQL,
  EXPIRE_ORPHAN_PENDING_FILES_SQL,
  EXPIRE_TRIAL_OR_ACTIVE_SUBSCRIPTIONS_SQL,
  FIND_ACTIVE_WHATSAPP_CHANNEL_SQL,
  FIND_SUBSCRIPTION_EXPIRY_REMINDER_CANDIDATE_SQL,
  FIND_WHATSAPP_ANTI_BLOCK_CONFIG_SQL,
  INSERT_AUTO_REENGAGEMENT_CAMPAIGN_SQL,
  INSERT_EXPIRED_ORDER_TRACKING_EVENT_SQL,
  LIST_ACTIVE_ORGANIZATION_IDS_SQL,
  LIST_ENABLED_REENGAGEMENT_SCHEDULES_SQL,
  LIST_EXPIRED_UNPAID_STOREFRONT_ORDERS_SQL,
  LIST_INACTIVE_CUSTOMERS_FOR_AUTO_REENGAGEMENT_SQL,
  LIST_PENDING_URGENT_WHATSAPP_DELIVERIES_SQL,
  LIST_PENDING_WEBHOOK_DELIVERIES_SQL,
  LIST_PENDING_WHATSAPP_DELIVERIES_SQL,
  LIST_QUARANTINED_FILES_SQL,
  LIST_UPCOMING_APPOINTMENT_REMINDERS_TZ_SQL,
  MARK_FILE_SCAN_CLEAN_SQL,
  MARK_FILE_SCAN_REJECTED_SQL,
  MARK_WHATSAPP_DELIVERY_FAILED_SQL,
  MARK_WHATSAPP_DELIVERY_SENT_SQL,
  RECORD_WEBHOOK_ENDPOINT_FAILURE_SQL,
  RELEASE_EXPIRED_ORDER_RESERVATIONS_SQL,
  RESET_WEBHOOK_ENDPOINT_FAILURES_SQL,
  RESOLVE_REENGAGEMENT_SCHEDULE_CONTEXT_SQL,
  SELECT_ORG_TIMEZONE_SQL,
  SUMMARIZE_ORG_INVENTORY_ALERTS_SQL,
  SUSPEND_OVERDUE_SUBSCRIPTIONS_SQL,
  UPDATE_REENGAGEMENT_SCHEDULE_LAST_RUN_SQL,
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
    private readonly realtime: RealtimeService,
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
      try {
        // Fase 1: enqueue & klaim batch PENDING dengan lease 2 menit, lalu segera lepas transaksi DB sebelum I/O HTTP
        const claimedRows = await this.prisma.withTenantTransaction(orgId, async (client) => {
          const enqueuedRes = await client.query<DeliverPendingWebhooksQueryRow>(
            ENQUEUE_OUTBOX_WEBHOOK_DELIVERIES_SQL,
            [orgId],
          );
          summary.enqueued += enqueuedRes.rowCount ?? enqueuedRes.rows.length;

          const pendingRes = await client.query<PendingWebhookDeliveryRow>(
            LIST_PENDING_WEBHOOK_DELIVERIES_SQL,
            [orgId, WEBHOOK_BATCH_LIMIT],
          );
          return pendingRes.rows;
        });

        if (claimedRows.length === 0) continue;

        // Fase 2: validasi DNS anti-SSRF + pengiriman HTTP POST (redirect: 'error') DI LUAR transaksi DB
        const deliveryOutcomes: Array<{
          row: PendingWebhookDeliveryRow;
          ok: boolean;
          simulated: boolean;
          httpStatusCode: number | null;
          responseExcerpt: string;
          durationMs: number;
        }> = [];

        for (const row of claimedRows) {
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
            deliveryOutcomes.push({
              row,
              ok: true,
              simulated: true,
              httpStatusCode: 200,
              responseExcerpt: 'SIMULATED_SANDBOX_DELIVERY_OK',
              durationMs: 1,
            });
            continue;
          }

          const startedAt = Date.now();
          let httpStatusCode: number | null = null;
          let responseExcerpt = '';
          let ok = false;

          try {
            // Resolusi DNS tunggal + pinned IP socket (tutup TOCTOU DNS rebinding & tolak redirect 3xx)
            const resp = await safeFetchWithPinnedDns(row.endpoint_url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PetCare-OS-Webhook/1.0',
                'X-PetCare-Event': row.event_type,
                'X-PetCare-Delivery-Id': row.delivery_id,
                'X-PetCare-Signature': `t=${timestamp},v1=${signature}`,
              },
              body: bodyStr,
              timeoutMs: WEBHOOK_HTTP_TIMEOUT_MS,
            });
            httpStatusCode = resp.status;
            // Jangan simpan body mentah dari endpoint eksternal (hindari eksfiltrasi/penyimpanan konten tak tepercaya)
            responseExcerpt = `HTTP ${resp.status} ${(resp.statusText || (resp.ok ? 'OK' : 'ERROR')).slice(0, 60)}`.trim();
            ok = resp.ok;
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            responseExcerpt = msg.includes('SSRF') || msg.includes('privat') || msg.includes('internal')
              ? 'SSRF_BLOCKED'
              : `DELIVERY_ERROR: ${msg.slice(0, 160)}`;
            ok = false;
          }

          deliveryOutcomes.push({
            row,
            ok,
            simulated: false,
            httpStatusCode,
            responseExcerpt,
            durationMs: Math.max(1, Date.now() - startedAt),
          });
        }

        // Fase 3: catat hasil pengiriman & circuit-breaker dalam transaksi singkat
        await this.prisma.withTenantTransaction(orgId, async (client) => {
          for (const outcome of deliveryOutcomes) {
            if (outcome.ok) {
              await client.query(UPDATE_WEBHOOK_DELIVERY_RESULT_SQL, [
                outcome.row.delivery_id,
                orgId,
                'DELIVERED',
                outcome.httpStatusCode,
                outcome.responseExcerpt || 'OK',
                outcome.durationMs,
              ]);
              await client.query(RESET_WEBHOOK_ENDPOINT_FAILURES_SQL, [
                outcome.row.webhook_endpoint_id,
                orgId,
              ]);
              summary.delivered += 1;
              if (outcome.simulated) summary.simulated += 1;
            } else {
              await client.query(UPDATE_WEBHOOK_DELIVERY_RESULT_SQL, [
                outcome.row.delivery_id,
                orgId,
                'FAILED',
                outcome.httpStatusCode,
                outcome.responseExcerpt || 'WEBHOOK_DELIVERY_FAILED',
                outcome.durationMs,
              ]);
              const failRes = await client.query<DeliverPendingWebhooksQueryRow2>(
                RECORD_WEBHOOK_ENDPOINT_FAILURE_SQL,
                [outcome.row.webhook_endpoint_id, orgId, WEBHOOK_CIRCUIT_BREAKER_THRESHOLD],
              );
              summary.failed += 1;
              if (failRes.rows[0] && !failRes.rows[0].is_active) {
                summary.circuit_broken += 1;
              }
            }
          }
        });
      } catch (err) {
        this.logger.error(
          { orgId, err: err instanceof Error ? err.message : String(err) },
          'deliverPendingWebhooks gagal untuk organisasi; melanjutkan organisasi lain',
        );
      }
    }

    return summary;
  }

  /**
   * Mengirim antrean notifikasi WHATSAPP yang masih `PENDING`.
   * Menegakkan jam tenang WIB & konfigurasi anti-blokir per kanal tanpa menahan transaksi DB saat HTTP I/O.
   */
  async dispatchPendingWhatsapp(options?: {
    bypassQuietHours?: boolean;
    now?: Date;
  }): Promise<WhatsappDispatchRunSummary> {
    const orgIds = await this.listActiveOrganizationIds();
    const now = options?.now ?? new Date();

    const summary: WhatsappDispatchRunSummary = {
      skipped_quiet_hours: false,
      sent: 0,
      simulated: 0,
      failed: 0,
      deferred: 0,
    };
    const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    const isTestEnv = this.config.get('NODE_ENV') === 'test';
    const envMetaToken = this.config.get('WHATSAPP_CLOUD_ACCESS_TOKEN')?.trim() || null;
    const evoGatewayUrl = this.config.get('WHATSAPP_QR_GATEWAY_URL')?.replace(/\/+$/, '') || null;
    const evoApiKey = this.config.get('WHATSAPP_QR_GATEWAY_API_KEY') || null;

    for (const orgId of orgIds) {
      try {
        // Fase 1: ambil kanal aktif, konfigurasi anti-blokir & klaim antrean PENDING.
        // Saat jam tenang aktif pada kanal (default 21:00–08:00 WIB), hanya pesan transaksional instan yang dikirim;
        // pengingat jadwal/vaksin/re-engagement/kampanye ditunda hingga pagi agar tidak mengganggu.
        const batch = await this.prisma.withTenantTransaction(orgId, async (client) => {
          const channelRes = await client.query<ActiveWhatsappChannelRow>(
            FIND_ACTIVE_WHATSAPP_CHANNEL_SQL,
            [orgId],
          );
          const channel = channelRes.rows[0] ?? null;
          if (!channel || channel.connection_status !== 'CONNECTED') {
            const cnt = await client.query<DispatchPendingWhatsappQueryRow>(
              COUNT_ALL_PENDING_WHATSAPP_SQL,
              [orgId],
            );
            return {
              channel: null,
              deferredCount: Number(cnt.rows[0]?.count ?? 0),
              messages: [] as PendingWhatsappDeliveryRow[],
              quietOnlyUrgent: false,
              delayMinMs: 0,
              delayMaxMs: 0,
            };
          }

          const abRes = await client.query<{ metadata: Record<string, unknown> | null }>(
            FIND_WHATSAPP_ANTI_BLOCK_CONFIG_SQL,
            [orgId, channel.id],
          );
          const abMeta = abRes.rows[0]?.metadata ?? {};
          const channelTz = this.resolveSafeTimeZone(channel.timezone);
          const quietEnabled = abMeta.quiet_hours_enabled !== false;
          const quietStart = Number(abMeta.quiet_hours_start ?? WHATSAPP_QUIET_START_HOUR_WIB);
          const quietEnd = Number(abMeta.quiet_hours_end ?? WHATSAPP_QUIET_END_HOUR_WIB);
          const channelQuiet =
            !options?.bypassQuietHours &&
            quietEnabled &&
            this.isHourWithinQuietRange(
              this.getCurrentHourInTimeZone(now, channelTz),
              quietStart,
              quietEnd,
            );

          const perMinCap = Math.max(
            1,
            Math.min(WHATSAPP_BATCH_LIMIT, Number(abMeta.max_messages_per_minute ?? WHATSAPP_BATCH_LIMIT)),
          );
          const dailyCapRaw = Number(abMeta.daily_cap_per_number ?? 250);
          const dailyCap = Number.isFinite(dailyCapRaw)
            ? Math.max(10, Math.min(5000, Math.trunc(dailyCapRaw)))
            : 250;
          const rawDelayMin = Number(abMeta.random_delay_min_ms ?? 2500);
          const delayMinMs = Number.isFinite(rawDelayMin)
            ? Math.max(0, Math.min(30_000, Math.trunc(rawDelayMin)))
            : 2500;
          const rawDelayMax = Number(abMeta.random_delay_max_ms ?? 6500);
          const delayMaxMs = Number.isFinite(rawDelayMax)
            ? Math.max(delayMinMs, Math.min(60_000, Math.trunc(rawDelayMax)))
            : Math.max(delayMinMs, 6500);

          const sentTodayRes = await client.query<DispatchPendingWhatsappQueryRow>(
            COUNT_SENT_TODAY_WHATSAPP_SQL,
            [orgId, now.toISOString(), channelTz],
          );
          const sentToday = Number(sentTodayRes.rows[0]?.count ?? 0);
          const remainingDailyCap = Math.max(0, dailyCap - sentToday);

          if (remainingDailyCap === 0) {
            const cnt = await client.query<DispatchPendingWhatsappQueryRow>(
              COUNT_ALL_PENDING_WHATSAPP_SQL,
              [orgId],
            );
            return {
              channel,
              deferredCount: Number(cnt.rows[0]?.count ?? 0),
              messages: [] as PendingWhatsappDeliveryRow[],
              quietOnlyUrgent: channelQuiet,
              delayMinMs,
              delayMaxMs,
            };
          }

          let deferredCount = 0;
          if (channelQuiet) {
            const deferredRes = await client.query<DispatchPendingWhatsappQueryRow>(
              COUNT_DEFERRED_QUIET_WHATSAPP_SQL,
              [orgId],
            );
            deferredCount = Number(deferredRes.rows[0]?.count ?? 0);
          }

          const effectiveBatchLimit = Math.min(perMinCap, remainingDailyCap);
          const pendingRes = await client.query<PendingWhatsappDeliveryRow>(
            channelQuiet
              ? LIST_PENDING_URGENT_WHATSAPP_DELIVERIES_SQL
              : LIST_PENDING_WHATSAPP_DELIVERIES_SQL,
            [orgId, effectiveBatchLimit],
          );
          return {
            channel,
            deferredCount,
            messages: pendingRes.rows,
            quietOnlyUrgent: channelQuiet,
            delayMinMs,
            delayMaxMs,
          };
        });

        summary.deferred += batch.deferredCount;
        if (batch.quietOnlyUrgent && batch.deferredCount > 0) {
          summary.skipped_quiet_hours = true;
        }
        if (!batch.channel) {
          continue;
        }
        if (batch.messages.length === 0) continue;

        const channel = batch.channel;
        const metaToken =
          this.extractMetaAccessToken(channel.encrypted_config, masterKey) ?? envMetaToken;
        const canSendMetaLive =
          !isTestEnv &&
          Boolean(metaToken) &&
          channel.adapter_type === 'WHATSAPP_CLOUD_OFFICIAL' &&
          channel.connection_status === 'CONNECTED';
        const canSendEvolutionLive =
          !isTestEnv &&
          Boolean(evoGatewayUrl) &&
          channel.adapter_type === 'CUSTOM_WEBHOOK_GATEWAY' &&
          channel.connection_status === 'CONNECTED';

        // Jika non-test dan kanal belum terhubung / gateway tidak tersedia, jangan palsukan SENT
        if (!isTestEnv && !canSendMetaLive && !canSendEvolutionLive) {
          if (channel.connection_status !== 'CONNECTED') {
            summary.deferred += batch.messages.length;
            continue;
          }
          const missingConfigError =
            channel.adapter_type === 'WHATSAPP_CLOUD_OFFICIAL'
              ? 'Token akses Meta WhatsApp Cloud API belum dikonfigurasi untuk kanal ini.'
              : 'Gateway WhatsApp (Evolution API) belum dikonfigurasi pada server produksi.';
          await this.prisma.withTenantTransaction(orgId, async (client) => {
            for (const msg of batch.messages) {
              await client.query(MARK_WHATSAPP_DELIVERY_FAILED_SQL, [
                msg.id,
                orgId,
                missingConfigError,
              ]);
            }
          });
          summary.failed += batch.messages.length;
          continue;
        }

        // Fase 2: kirim HTTP ke Evolution API / Meta Cloud API DI LUAR transaksi DB
        // Terapkan jeda acak terikat (anti-blokir) antar pesan live dengan anggaran maksimum 25 detik per batch
        const outcomes: Array<
          | { id: string; ok: true; simulated: boolean; providerMsgId: string }
          | { id: string; ok: false; errorDetail: string }
        > = [];
        let remainingDelayBudgetMs = 25_000;

        for (let idx = 0; idx < batch.messages.length; idx += 1) {
          const msg = batch.messages[idx]!;
          if (!isTestEnv && idx > 0 && batch.delayMaxMs > 0 && remainingDelayBudgetMs > 0) {
            const boundedMin = Math.min(batch.delayMinMs, 5_000);
            const boundedMax = Math.min(Math.max(boundedMin, batch.delayMaxMs), 10_000);
            const rawJitter =
              boundedMin + Math.floor(Math.random() * (boundedMax - boundedMin + 1));
            const waitMs = Math.min(rawJitter, remainingDelayBudgetMs);
            if (waitMs > 0) {
              remainingDelayBudgetMs -= waitMs;
              await new Promise<void>((resolve) => {
                setTimeout(resolve, waitMs);
              });
            }
          }
          const rawDigits = (msg.destination ?? '').replace(/[^\d]/g, '');
          const recipientPhone = rawDigits.startsWith('0') ? `62${rawDigits.slice(1)}` : rawDigits;
          if (!recipientPhone) {
            outcomes.push({
              id: msg.id,
              ok: false,
              errorDetail: 'Nomor tujuan WhatsApp kosong atau tidak valid.',
            });
            continue;
          }

          if (isTestEnv) {
            outcomes.push({
              id: msg.id,
              ok: true,
              simulated: true,
              providerMsgId: `wamid.sandbox.${msg.id.replace(/-/g, '').slice(0, 16)}`,
            });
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
                outcomes.push({
                  id: msg.id,
                  ok: false,
                  errorDetail: `EVOLUTION_HTTP_${resp.status}: ${rawText.slice(0, 300)}`,
                });
                continue;
              }
              let providerMsgId = `evo.live.${msg.id.slice(0, 12)}`;
              try {
                const parsed = JSON.parse(rawText) as { key?: { id?: string } };
                if (parsed.key?.id) providerMsgId = parsed.key.id;
              } catch {
                // fallback to generated message id
              }
              outcomes.push({ id: msg.id, ok: true, simulated: false, providerMsgId });
            } catch (err) {
              outcomes.push({
                id: msg.id,
                ok: false,
                errorDetail:
                  err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300),
              });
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
              outcomes.push({
                id: msg.id,
                ok: false,
                errorDetail: `META_HTTP_${resp.status}: ${rawText.slice(0, 300)}`,
              });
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
            outcomes.push({ id: msg.id, ok: true, simulated: false, providerMsgId });
          } catch (err) {
            outcomes.push({
              id: msg.id,
              ok: false,
              errorDetail:
                err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300),
            });
          }
        }

        // Fase 3: catat status SENT / FAILED dalam transaksi singkat
        await this.prisma.withTenantTransaction(orgId, async (client) => {
          for (const out of outcomes) {
            if (out.ok) {
              await client.query(MARK_WHATSAPP_DELIVERY_SENT_SQL, [
                out.id,
                orgId,
                out.providerMsgId,
              ]);
              summary.sent += 1;
              if (out.simulated) summary.simulated += 1;
            } else {
              await client.query(MARK_WHATSAPP_DELIVERY_FAILED_SQL, [
                out.id,
                orgId,
                out.errorDetail,
              ]);
              summary.failed += 1;
            }
          }
        });
      } catch (err) {
        this.logger.error(
          { orgId, err: err instanceof Error ? err.message : String(err) },
          'dispatchPendingWhatsapp gagal untuk organisasi; melanjutkan organisasi lain',
        );
      }
    }

    return summary;
  }

  /**
   * 1. Menandai `file_assets` yatim (`PENDING` > 24 jam) menjadi `DELETED`.
   * 2. Memindai berkas `QUARANTINED` (atau tanpa `verified_mime_type`) dengan verifikasi magic bytes + ClamAV fail-closed.
   */
  async scanPendingFilesAndCleanupOrphans(): Promise<FileHygieneRunSummary> {
    const orgIds = await this.listActiveOrganizationIds();
    const clamavHost = this.config.get('CLAMAV_HOST')?.trim() || null;
    const clamavPort = Number(this.config.get('CLAMAV_PORT') || CLAMAV_DEFAULT_PORT);

    const summary: FileHygieneRunSummary = {
      orphans_deleted: 0,
      scanned_clean: 0,
      scanned_rejected: 0,
      clamav_enabled: Boolean(clamavHost),
      expired_sessions_removed: 0,
    };

    for (const orgId of orgIds) {
      try {
        const candidates = await this.prisma.withTenantTransaction(orgId, async (client) => {
          const orphanRes = await client.query<DeliverPendingWebhooksQueryRow>(
            EXPIRE_ORPHAN_PENDING_FILES_SQL,
            [orgId],
          );
          summary.orphans_deleted += orphanRes.rowCount ?? orphanRes.rows.length;

          const scanRes = await client.query<QuarantinedFileRow>(LIST_QUARANTINED_FILES_SQL, [
            orgId,
            FILE_SCAN_BATCH_LIMIT,
          ]);
          return scanRes.rows;
        });

        if (candidates.length === 0) continue;

        // Baca byte berkas, pindai ClamAV, & bersihkan metadata EXIF gambar di luar transaksi DB
        const decisions: Array<
          | { fileId: string; action: 'CLEAN'; verifiedMime: string; sizeBytes: number | null }
          | { fileId: string; action: 'REJECTED' }
          | { fileId: string; action: 'RETRY_LATER' }
        > = [];

        for (const file of candidates) {
          const normalizedMime = file.declared_mime_type.trim().toLowerCase();
          if (!SAFE_FILE_MIME_TYPES.has(normalizedMime)) {
            decisions.push({ fileId: file.id, action: 'REJECTED' });
            continue;
          }

          const needsMetadataStrip =
            normalizedMime === 'image/jpeg' || normalizedMime === 'image/png';
          const bytes = needsMetadataStrip
            ? await this.storage.readFullObjectBytes(file.object_key)
            : await this.storage.readObjectHeadBytes(
                file.object_key,
                clamavHost ? CLAMAV_MAX_SCAN_BYTES : 64,
              );
          if (!bytes) {
            decisions.push({ fileId: file.id, action: 'RETRY_LATER' });
            continue;
          }

          const detectedMime = detectMimeFromMagicBytes(bytes.subarray(0, 64));
          if (
            !detectedMime ||
            !SAFE_FILE_MIME_TYPES.has(detectedMime) ||
            detectedMime !== normalizedMime
          ) {
            decisions.push({ fileId: file.id, action: 'REJECTED' });
            continue;
          }

          if (clamavHost) {
            const scanSlice =
              bytes.length > CLAMAV_MAX_SCAN_BYTES
                ? bytes.subarray(0, CLAMAV_MAX_SCAN_BYTES)
                : bytes;
            const verdict = await this.scanBufferWithClamAv(clamavHost, clamavPort, scanSlice);
            if (verdict === 'INFECTED') {
              decisions.push({ fileId: file.id, action: 'REJECTED' });
              continue;
            }
            if (verdict === 'ERROR') {
              // Fail-closed: biarkan QUARANTINED agar dipindai ulang ketika ClamAV pulih
              decisions.push({ fileId: file.id, action: 'RETRY_LATER' });
              continue;
            }
          }

          let updatedSizeBytes: number | null = null;
          if (detectedMime === 'image/jpeg' || detectedMime === 'image/png') {
            const sanitized = stripImageMetadata(bytes, detectedMime);
            if (sanitized.stripped) {
              try {
                await this.storage.putObjectBuffer({
                  objectKey: file.object_key,
                  body: sanitized.buffer,
                  contentType: detectedMime,
                });
                updatedSizeBytes = sanitized.buffer.length;
              } catch (err) {
                this.logger.error(
                  {
                    orgId,
                    fileId: file.id,
                    err: err instanceof Error ? err.message : String(err),
                  },
                  'Gagal menulis ulang gambar setelah pembersihan metadata EXIF; menahan berkas (fail-closed)',
                );
                decisions.push({ fileId: file.id, action: 'RETRY_LATER' });
                continue;
              }
            }
          }

          decisions.push({
            fileId: file.id,
            action: 'CLEAN',
            verifiedMime: detectedMime,
            sizeBytes: updatedSizeBytes,
          });
        }

        await this.prisma.withTenantTransaction(orgId, async (client) => {
          for (const dec of decisions) {
            if (dec.action === 'CLEAN') {
              await client.query(MARK_FILE_SCAN_CLEAN_SQL, [
                dec.fileId,
                orgId,
                dec.verifiedMime,
                dec.sizeBytes,
              ]);
              summary.scanned_clean += 1;
            } else if (dec.action === 'REJECTED') {
              await client.query(MARK_FILE_SCAN_REJECTED_SQL, [dec.fileId, orgId]);
              summary.scanned_rejected += 1;
            }
          }
        });
      } catch (err) {
        this.logger.error(
          { orgId, err: err instanceof Error ? err.message : String(err) },
          'scanPendingFilesAndCleanupOrphans gagal untuk organisasi; melanjutkan organisasi lain',
        );
      }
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
      try {
        let changed = false;
        let emailReminderJob: ActionEmailParams | null = null;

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
                  timeZone: this.resolveSafeTimeZone(cand.timezone),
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
                  brandName: 'Pawsnora',
                  brandSubtitle: 'Penagihan & Siklus Langganan',
                  badge: {
                    text: milestone === 'H1' ? 'PENGINGAT H-1' : 'PENGINGAT H-3',
                    tone: 'warning',
                  },
                  heading: `${periodLabel} ${cand.organization_name} segera berakhir`,
                  body,
                  details: [
                    { label: 'Organisasi', value: cand.organization_name },
                    { label: 'Paket Langganan', value: cand.plan_name, emphasize: true },
                    { label: 'Jenis Masa Aktif', value: periodLabel },
                    { label: 'Berakhir Pada', value: expiryDateLabel, emphasize: true },
                    { label: 'Pengingat', value: milestoneLabel },
                  ],
                  noticeBox: {
                    tone: 'warning',
                    title: 'Jaga Kelancaran Operasional',
                    text: 'Perpanjang atau aktifkan paket sebelum tanggal berakhir agar seluruh cabang, jadwal, dan modul tetap aktif tanpa jeda.',
                  },
                  actionLabel: 'Kelola Langganan Sekarang',
                  actionUrl: `${this.mail.webBaseUrl}/org/${cand.organization_slug}/settings/subscription`,
                  footnote: 'Pengingat otomatis ini dikirim oleh sistem penagihan Pawsnora.',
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
            const target = await this.autoNotify.findBranchNotifyTargetInTx(client, orgId, null);
            const todayKey = new Date().toISOString().slice(0, 10);
            if (target?.admin_user_id) {
              const subject = `Langganan ${target.organization_name} Memasuki Masa Tenggang (7 Hari)`;
              const body = `Halo ${target.admin_name ?? 'Pemilik Bisnis'}, masa aktif langganan Pawsnora untuk ${target.organization_name} telah berakhir dan kini berada dalam Masa Tenggang 7 hari. Segera lakukan perpanjangan agar layanan operasional bisnis tidak terhenti.`;
              await this.autoNotify.enqueueInAppInTx(client, {
                organizationId: orgId,
                recipientUserId: target.admin_user_id,
                subject,
                body,
                idempotencyKey: `auto:sub-status-inapp:${orgId}:PAST_DUE:${todayKey}`,
              });
              await this.autoNotify.enqueueWhatsappInTx(client, {
                organizationId: orgId,
                recipientUserId: target.admin_user_id,
                recipientPhone: target.admin_phone ?? target.branch_phone,
                subject,
                body,
                idempotencyKey: `auto:sub-status-wa:${orgId}:PAST_DUE:${todayKey}`,
              });
              if (target.admin_email && !emailReminderJob) {
                emailReminderJob = {
                  to: target.admin_email,
                  subject,
                  brandName: 'Pawsnora',
                  brandSubtitle: 'Penagihan & Siklus Langganan',
                  badge: { text: 'MASA TENGGANG 7 HARI', tone: 'warning' },
                  heading: `Langganan ${target.organization_name} memasuki Masa Tenggang`,
                  body,
                  details: [
                    { label: 'Organisasi', value: target.organization_name },
                    { label: 'Status Langganan', value: 'Masa Tenggang (Past Due)', emphasize: true },
                    { label: 'Durasi Tenggang', value: '7 Hari Kalender' },
                  ],
                  noticeBox: {
                    tone: 'warning',
                    title: 'Tindakan Diperlukan',
                    text: 'Selesaikan pembayaran dalam masa tenggang 7 hari agar akses operasional penuh tidak beralih ke mode baca saja.',
                  },
                  actionLabel: 'Perpanjang Langganan Sekarang',
                  actionUrl: `${this.mail.webBaseUrl}/org/${target.organization_slug}/settings/subscription`,
                  footnote: 'Pengingat otomatis ini dikirim oleh sistem penagihan Pawsnora.',
                };
              }
            }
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
            const target = await this.autoNotify.findBranchNotifyTargetInTx(client, orgId, null);
            const todayKey = new Date().toISOString().slice(0, 10);
            if (target?.admin_user_id) {
              const subject = `Langganan ${target.organization_name} Ditangguhkan (Mode Baca Saja)`;
              const body = `Halo ${target.admin_name ?? 'Pemilik Bisnis'}, masa tenggang langganan Pawsnora untuk ${target.organization_name} telah selesai. Akses operasional kini ditangguhkan sementara (rekam medis & faktur tetap dapat dibaca/diekspor). Aktifkan kembali kapan saja melalui menu Langganan.`;
              await this.autoNotify.enqueueInAppInTx(client, {
                organizationId: orgId,
                recipientUserId: target.admin_user_id,
                subject,
                body,
                idempotencyKey: `auto:sub-status-inapp:${orgId}:SUSPENDED:${todayKey}`,
              });
              await this.autoNotify.enqueueWhatsappInTx(client, {
                organizationId: orgId,
                recipientUserId: target.admin_user_id,
                recipientPhone: target.admin_phone ?? target.branch_phone,
                subject,
                body,
                idempotencyKey: `auto:sub-status-wa:${orgId}:SUSPENDED:${todayKey}`,
              });
              if (target.admin_email) {
                emailReminderJob = {
                  to: target.admin_email,
                  subject,
                  brandName: 'Pawsnora',
                  brandSubtitle: 'Penagihan & Siklus Langganan',
                  badge: { text: 'LANGGANAN DITANGGUHKAN', tone: 'danger' },
                  heading: `Langganan ${target.organization_name} ditangguhkan sementara`,
                  body,
                  details: [
                    { label: 'Organisasi', value: target.organization_name },
                    {
                      label: 'Status Langganan',
                      value: 'Ditangguhkan (Mode Baca Saja)',
                      emphasize: true,
                    },
                    { label: 'Akses Data Historis', value: 'Rekam medis & faktur tetap dapat diakses' },
                  ],
                  noticeBox: {
                    tone: 'info',
                    title: 'Data Anda Tetap Aman',
                    text: 'Seluruh rekam medis, data pelanggan, dan faktur tetap aman tersimpan serta dapat dibaca/diekspor. Aktifkan kembali langganan kapan saja.',
                  },
                  actionLabel: 'Aktifkan Kembali Langganan',
                  actionUrl: `${this.mail.webBaseUrl}/org/${target.organization_slug}/settings/subscription`,
                  footnote: 'Pengingat otomatis ini dikirim oleh sistem penagihan Pawsnora.',
                };
              }
            }
          }
        });

        if (emailReminderJob) {
          void this.mail.sendActionEmail(emailReminderJob).catch(() => undefined);
        }

        if (changed) {
          await this.cache.invalidateOrgEntitlements(orgId);
        }
      } catch (err) {
        this.logger.error(
          { orgId, err: err instanceof Error ? err.message : String(err) },
          'processSubscriptionLifecycle gagal untuk organisasi; melanjutkan organisasi lain',
        );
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
    const now = new Date();

    for (const orgId of orgIds) {
      try {
        const reminderEmails: TransactionalEmailParams[] = [];
        await this.prisma.withTenantTransaction(orgId, async (client) => {
          const tzRes = await client.query<{ timezone: string | null }>(SELECT_ORG_TIMEZONE_SQL, [
            orgId,
          ]);
          const orgTz = this.resolveSafeTimeZone(tzRes.rows[0]?.timezone);
          const orgTodayKey = this.formatDateKeyInTimeZone(now, orgTz);

          const apptRes = await client.query<
            ScheduledReminderCandidateRow & { timezone?: string | null; starts_at?: Date }
          >(LIST_UPCOMING_APPOINTMENT_REMINDERS_TZ_SQL, [orgId]);
          for (const row of apptRes.rows) {
            const rowTz = this.resolveSafeTimeZone(row.timezone ?? orgTz);
            const tzLabel = this.getTimeZoneShortLabel(row.starts_at ?? now, rowTz);
            const rowTodayKey = this.formatDateKeyInTimeZone(now, rowTz);
            const apptBody = `Halo ${row.customer_name}, ini pengingat janji temu untuk ${row.pet_name} (${row.label}) di ${row.branch_name} pada ${row.target_date} ${tzLabel}. Mohon hadir 10 menit lebih awal.`;
            const inserted = await this.autoNotify.enqueueWhatsappInTx(client, {
              organizationId: orgId,
              recipientCustomerId: row.customer_id,
              recipientPhone: row.customer_phone,
              subject: `Pengingat Janji Temu ${row.pet_name}`,
              body: apptBody,
              idempotencyKey: `auto:appt-reminder:${row.ref_id}:${rowTodayKey}`,
            });
            if (inserted) {
              appointmentsEnqueued += 1;
              if (row.customer_id) {
                const contact = await this.autoNotify.findCustomerContactInTx(client, {
                  organizationId: orgId,
                  customerId: row.customer_id,
                });
                if (contact?.customer_email) {
                  reminderEmails.push({
                    to: contact.customer_email,
                    brandName: row.branch_name,
                    brandSubtitle: 'Pengingat Jadwal Kunjungan',
                    badge: { text: 'PENGINGAT JADWAL', tone: 'forest' },
                    subject: `Pengingat Janji Temu ${row.pet_name} — ${row.branch_name}`,
                    heading: `Jadwal kunjungan ${row.pet_name} segera tiba`,
                    body: apptBody,
                    details: [
                      { label: 'Pemilik Anabul', value: row.customer_name },
                      { label: 'Nama Anabul', value: row.pet_name, emphasize: true },
                      { label: 'Keperluan / Layanan', value: row.label },
                      { label: 'Cabang', value: row.branch_name },
                      {
                        label: 'Waktu Kunjungan',
                        value: `${row.target_date} ${tzLabel}`,
                        emphasize: true,
                      },
                    ],
                    noticeBox: {
                      tone: 'forest',
                      title: 'Persiapan Kunjungan',
                      text: 'Mohon hadir 10 menit lebih awal agar proses pendaftaran dan pemeriksaan anabul berjalan lancar.',
                    },
                  });
                }
              }
            }
          }

          const vacRes = await client.query<ScheduledReminderCandidateRow>(
            LIST_UPCOMING_VACCINE_REMINDERS_SQL,
            [orgId],
          );
          for (const row of vacRes.rows) {
            const vacBody = `Halo ${row.customer_name}, jadwal vaksin ${row.label} untuk ${row.pet_name} jatuh tempo pada ${row.target_date}. Silakan jadwalkan kunjungan di ${row.branch_name}.`;
            const inserted = await this.autoNotify.enqueueWhatsappInTx(client, {
              organizationId: orgId,
              recipientCustomerId: row.customer_id,
              recipientPhone: row.customer_phone,
              subject: `Pengingat Vaksin ${row.pet_name}`,
              body: vacBody,
              idempotencyKey: `auto:vac-reminder:${row.ref_id}:${orgTodayKey}`,
            });
            if (inserted) {
              vaccinesEnqueued += 1;
              if (row.customer_id) {
                const contact = await this.autoNotify.findCustomerContactInTx(client, {
                  organizationId: orgId,
                  customerId: row.customer_id,
                });
                if (contact?.customer_email) {
                  reminderEmails.push({
                    to: contact.customer_email,
                    brandName: row.branch_name,
                    brandSubtitle: 'Pengingat Vaksinasi & Imunisasi',
                    badge: { text: 'PENGINGAT VAKSIN', tone: 'info' },
                    subject: `Pengingat Vaksin ${row.label} untuk ${row.pet_name} — ${row.branch_name}`,
                    heading: `Jadwal vaksin ${row.pet_name} jatuh tempo ${row.target_date}`,
                    body: vacBody,
                    details: [
                      { label: 'Pemilik Anabul', value: row.customer_name },
                      { label: 'Nama Anabul', value: row.pet_name, emphasize: true },
                      { label: 'Jenis Vaksin', value: row.label },
                      { label: 'Tanggal Jatuh Tempo', value: row.target_date, emphasize: true },
                      { label: 'Cabang', value: row.branch_name },
                    ],
                    noticeBox: {
                      tone: 'info',
                      title: 'Jaga Perlindungan Imunitas',
                      text: 'Vaksinasi tepat waktu membantu menjaga kekebalan anabul Anda. Buka Portal Anabul untuk memesan jadwal vaksinasi.',
                    },
                  });
                }
              }
            }
          }
        });

        for (const em of reminderEmails) {
          this.autoNotify.sendCustomerEmailBestEffort(em);
        }
      } catch (err) {
        this.logger.error(
          { orgId, err: err instanceof Error ? err.message : String(err) },
          'enqueueScheduledReminders gagal untuk organisasi; melanjutkan organisasi lain',
        );
      }
    }

    return {
      appointments_enqueued: appointmentsEnqueued,
      vaccines_enqueued: vaccinesEnqueued,
    };
  }

  /**
   * Menjadwalkan sapaan WA Re-Engagement otomatis harian sesuai jam lokal cabang/organisasi.
   */
  async enqueueScheduledReengagement(now = new Date()): Promise<{ enqueued: number }> {
    const orgIds = await this.listActiveOrganizationIds();
    let enqueued = 0;

    for (const orgId of orgIds) {
      try {
        await this.prisma.withTenantTransaction(orgId, async (client) => {
          const entRes = await client.query<{ allowed: boolean }>(
            CHECK_ORG_WHATSAPP_ENTITLEMENT_ACTIVE_SQL,
            [orgId],
          );
          if (!entRes.rows[0]?.allowed) {
            return;
          }

          const schedRes = await client.query<AutoReengagementScheduleRow>(
            LIST_ENABLED_REENGAGEMENT_SCHEDULES_SQL,
            [orgId],
          );
          for (const sched of schedRes.rows) {
            const meta = sched.metadata ?? {};
            const ctxRes = await client.query<{
              matched_branch_id: string | null;
              timezone: string | null;
              fallback_branch_id: string | null;
              actor_user_id: string | null;
            }>(RESOLVE_REENGAGEMENT_SCHEDULE_CONTEXT_SQL, [orgId, sched.scope_key]);
            const schedTz = this.resolveSafeTimeZone(ctxRes.rows[0]?.timezone);
            const todayKey = this.formatDateKeyInTimeZone(now, schedTz);
            const currentHourLocal = this.getCurrentHourInTimeZone(now, schedTz);

            const runHourLocal = Number(meta.run_hour_wib ?? 10);
            if (
              Number.isFinite(runHourLocal) &&
              currentHourLocal !== ((Math.trunc(runHourLocal) % 24) + 24) % 24
            ) {
              continue;
            }
            const lastRunAt = typeof meta.last_run_at === 'string' ? meta.last_run_at : null;
            if (lastRunAt) {
              const lastDateLocal = this.formatDateKeyInTimeZone(new Date(lastRunAt), schedTz);
              if (lastDateLocal === todayKey) {
                continue;
              }
            }

            const days = Math.max(7, Number(meta.inactive_days_threshold ?? 30));
            const template = String(
              meta.message_template ??
                'Halo Kak {{customer_name}}, sudah lama anabul belum berkunjung. Yuk jadwalkan kunjungan di cabang kami!',
            );
            const scopedBranchId = ctxRes.rows[0]?.matched_branch_id ?? null;
            const recordBranchId = scopedBranchId ?? ctxRes.rows[0]?.fallback_branch_id ?? null;
            const actorUserId = ctxRes.rows[0]?.actor_user_id ?? null;

            const activeChannelRes = await client.query<{ id: string }>(
              CHECK_ACTIVE_WHATSAPP_CHANNEL_FOR_SCOPE_SQL,
              [orgId, scopedBranchId],
            );
            if (!activeChannelRes.rows[0]) {
              continue;
            }

            const custRes = await client.query<AutoReengagementCustomerRow>(
              LIST_INACTIVE_CUSTOMERS_FOR_AUTO_REENGAGEMENT_SQL,
              [orgId, days, scopedBranchId],
            );
            let enqueuedForSched = 0;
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
              if (inserted) {
                enqueued += 1;
                enqueuedForSched += 1;
              }
            }
            if (enqueuedForSched > 0 && recordBranchId && actorUserId) {
              await client.query(INSERT_AUTO_REENGAGEMENT_CAMPAIGN_SQL, [
                orgId,
                recordBranchId,
                days,
                template,
                custRes.rows.length,
                enqueuedForSched,
                actorUserId,
              ]);
            }
            await client.query(UPDATE_REENGAGEMENT_SCHEDULE_LAST_RUN_SQL, [orgId, sched.scope_key]);
          }
        });
      } catch (err) {
        this.logger.error(
          { orgId, err: err instanceof Error ? err.message : String(err) },
          'enqueueScheduledReengagement gagal untuk organisasi; melanjutkan organisasi lain',
        );
      }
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
      try {
        const expiredEmails: Array<{
          to: string;
          orderNumber: string;
          customerName: string;
          branchName: string;
        }> = [];
        const expiredOrderNumbers: string[] = [];
        await this.prisma.withTenantTransaction(orgId, async (client) => {
          const candidates = await client.query<{
            id: string;
            order_number: string;
            customer_name: string;
            customer_phone: string;
            customer_email: string | null;
            voucher_id: string | null;
            branch_name: string | null;
          }>(LIST_EXPIRED_UNPAID_STOREFRONT_ORDERS_SQL, [orgId, expiryMinutes]);

          for (const ord of candidates.rows) {
            const storeLabel = ord.branch_name?.trim() || 'toko kami';
            await client.query(CANCEL_EXPIRED_STOREFRONT_ORDER_SQL, [orgId, ord.id]);
            const rel = await client.query<{ id: string }>(RELEASE_EXPIRED_ORDER_RESERVATIONS_SQL, [
              orgId,
              ord.id,
            ]);
            if (ord.voucher_id) {
              await client.query(DECREMENT_EXPIRED_ORDER_VOUCHER_USAGE_SQL, [
                orgId,
                ord.voucher_id,
              ]);
            }
            const reasonText = `Pesanan ${ord.order_number} dibatalkan otomatis karena melewati batas waktu pembayaran (${expiryMinutes} menit) dan reservasi stok telah dilepaskan.`;
            await client.query(INSERT_EXPIRED_ORDER_TRACKING_EVENT_SQL, [
              orgId,
              ord.id,
              reasonText,
            ]);
            await this.autoNotify.enqueueWhatsappInTx(client, {
              organizationId: orgId,
              recipientPhone: ord.customer_phone,
              subject: `Pesanan ${ord.order_number} Kedaluwarsa`,
              body: `Halo ${ord.customer_name}, pesanan ${ord.order_number} dibatalkan otomatis karena batas waktu pembayaran (${expiryMinutes} menit) telah berakhir. Anda dapat membuat pesanan baru kapan saja di ${storeLabel}.`,
              idempotencyKey: `auto:order-expired:${ord.id}`,
            });
            if (ord.customer_email) {
              expiredEmails.push({
                to: ord.customer_email,
                orderNumber: ord.order_number,
                customerName: ord.customer_name,
                branchName: storeLabel,
              });
            }
            expiredOrderNumbers.push(ord.order_number);
            summary.expired_orders += 1;
            summary.released_reservations += rel.rowCount ?? rel.rows.length;
          }
        });
        for (const expiredNo of expiredOrderNumbers) {
          this.realtime.publishPublicOrderPaymentEvent({
            orderNumber: expiredNo,
            orderStatus: 'CANCELLED',
            paymentStatus: 'FAILED',
            message: 'Batas waktu pembayaran pesanan telah berakhir.',
          });
        }
        for (const em of expiredEmails) {
          this.autoNotify.sendCustomerEmailBestEffort({
            to: em.to,
            subject: `Pesanan ${em.orderNumber} Dibatalkan Otomatis — ${em.branchName}`,
            heading: `Batas pembayaran pesanan ${em.orderNumber} berakhir`,
            body: `Halo ${em.customerName}, pesanan ${em.orderNumber} di ${em.branchName} dibatalkan otomatis karena belum dibayar dalam ${expiryMinutes} menit. Reservasi stok telah dilepaskan dan Anda dapat memesan kembali kapan saja.`,
            brandName: em.branchName,
            brandSubtitle: 'Toko Online & Pengiriman',
            badge: { text: 'PESANAN KEDALUWARSA', tone: 'warning' },
            highlightBox: {
              label: 'Nomor Pesanan',
              value: em.orderNumber,
              hint: `Dibatalkan otomatis setelah melewati batas waktu ${expiryMinutes} menit`,
            },
            details: [
              { label: 'Pelanggan', value: em.customerName },
              { label: 'Cabang / Toko', value: em.branchName },
              { label: 'Status Pesanan', value: 'Dibatalkan Otomatis', emphasize: true },
              { label: 'Batas Pembayaran', value: `${expiryMinutes} Menit` },
              { label: 'Reservasi Stok', value: 'Telah Dilepaskan' },
            ],
            noticeBox: {
              tone: 'info',
              title: 'Ingin Memesan Ulang?',
              text: 'Anda dapat membuat pesanan baru kapan saja melalui etalase toko online selama stok masih tersedia.',
            },
          });
        }
      } catch (err) {
        this.logger.error(
          { orgId, err: err instanceof Error ? err.message : String(err) },
          'expireUnpaidStorefrontOrders gagal untuk organisasi; melanjutkan organisasi lain',
        );
      }
    }

    return summary;
  }

  /**
   * Mengirim ringkasan harian (1x/hari antara 08:00–20:00 waktu lokal organisasi) untuk stok menipis & batch mendekati kedaluwarsa (<= 30 hari).
   */
  async enqueueDailyInventoryAlerts(now = new Date()): Promise<{ alerts_sent: number }> {
    const orgIds = await this.listActiveOrganizationIds();
    let alertsSent = 0;

    for (const orgId of orgIds) {
      try {
        let emailJob: TransactionalEmailParams | null = null;
        await this.prisma.withTenantTransaction(orgId, async (client) => {
          const tzRes = await client.query<{ timezone: string | null }>(SELECT_ORG_TIMEZONE_SQL, [
            orgId,
          ]);
          const orgTz = this.resolveSafeTimeZone(tzRes.rows[0]?.timezone);
          const localHour = this.getCurrentHourInTimeZone(now, orgTz);
          if (localHour < 8 || localHour >= 20) {
            return;
          }
          const todayKey = this.formatDateKeyInTimeZone(now, orgTz);

          const sumRes = await client.query<{
            low_stock_count: number;
            expiring_batch_count: number;
          }>(SUMMARIZE_ORG_INVENTORY_ALERTS_SQL, [orgId]);
          const lowCount = Number(sumRes.rows[0]?.low_stock_count ?? 0);
          const expCount = Number(sumRes.rows[0]?.expiring_batch_count ?? 0);
          if (lowCount === 0 && expCount === 0) return;

          const target = await this.autoNotify.findBranchNotifyTargetInTx(client, orgId, null);
          if (!target?.admin_user_id) return;

          const parts: string[] = [];
          if (lowCount > 0) parts.push(`${lowCount} varian produk mencapai batas stok minimum`);
          if (expCount > 0) parts.push(`${expCount} batch produk/obat kedaluwarsa dalam ≤ 30 hari`);
          const subject = `Peringatan Inventaris Harian — ${target.organization_name}`;
          const body = `Halo ${target.admin_name ?? 'Admin'}, ditemukan ${parts.join(' dan ')} di ${target.organization_name}. Segera periksa menu Inventaris & Farmasi untuk melakukan restok atau penarikan batch.`;

          const inserted = await this.autoNotify.enqueueInAppInTx(client, {
            organizationId: orgId,
            recipientUserId: target.admin_user_id,
            subject,
            body,
            idempotencyKey: `auto:inv-alert:${orgId}:${todayKey}`,
          });
          if (!inserted) return;

          alertsSent += 1;
          if (target.admin_email) {
            const alertRows: Array<[string, string, string]> = [];
            if (lowCount > 0) {
              alertRows.push(['Varian Stok Menipis', '≤ Batas Minimum', `${lowCount} varian`]);
            }
            if (expCount > 0) {
              alertRows.push([
                'Batch Mendekati Kedaluwarsa',
                '≤ 30 Hari',
                `${expCount} batch`,
              ]);
            }
            emailJob = {
              to: target.admin_email,
              brandName: target.organization_name,
              brandSubtitle: 'Pemantauan Inventaris & Farmasi',
              badge: { text: 'STOK MENIPIS', tone: 'warning' },
              subject,
              heading: `Peringatan stok & kedaluwarsa (${target.organization_name})`,
              body,
              details: [
                { label: 'Organisasi', value: target.organization_name },
                { label: 'Tanggal Laporan', value: todayKey },
                {
                  label: 'Total Peringatan Aktif',
                  value: `${lowCount + expCount} item perlu tinjauan`,
                  emphasize: true,
                },
              ],
              itemsTable: {
                title: 'Ringkasan Peringatan Inventaris',
                columns: ['Kategori Peringatan', 'Ambang Batas', 'Jumlah'],
                rows: alertRows,
                footerLabel: 'Total Temuan',
                footerValue: `${lowCount + expCount} item`,
              },
              noticeBox: {
                tone: 'warning',
                title: 'Tindak Lanjut Disarankan',
                text: 'Segera buat pesanan pembelian (PO) untuk varian stok kritis dan periksa urutan FEFO pada batch yang mendekati tanggal kedaluwarsa.',
              },
              actionLabel: 'Buka Inventaris',
              actionUrl: `${this.mail.webBaseUrl}/org/${target.organization_slug}/inventory`,
            };
          }
        });
        if (emailJob) {
          this.autoNotify.sendBusinessEmailBestEffort(emailJob);
        }
      } catch (err) {
        this.logger.error(
          { orgId, err: err instanceof Error ? err.message : String(err) },
          'enqueueDailyInventoryAlerts gagal untuk organisasi; melanjutkan organisasi lain',
        );
      }
    }

    return { alerts_sent: alertsSent };
  }

  /**
   * Menjalankan satu siklus penuh pemeliharaan asinkron secara terisolasi per tahap.
   */
  async runMaintenanceCycle(options?: {
    bypassQuietHours?: boolean;
  }): Promise<MaintenanceCycleSummary> {
    const runStage = async <T>(name: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
      try {
        return await fn();
      } catch (err) {
        this.logger.error(
          { stage: name, err: err instanceof Error ? err.message : String(err) },
          'Tahap siklus pemeliharaan gagal; melanjutkan tahap berikutnya',
        );
        return fallback;
      }
    };

    const outboxResult = await runStage(
      'outbox',
      () => this.outbox.relayPendingBatch(),
      { published: 0, failed: 0 },
    );
    const webhooksResult = await runStage(
      'webhooks',
      () => this.deliverPendingWebhooks(),
      { enqueued: 0, delivered: 0, simulated: 0, failed: 0, circuit_broken: 0 },
    );
    await runStage('reminders', () => this.enqueueScheduledReminders(), {
      appointments_enqueued: 0,
      vaccines_enqueued: 0,
    });
    await runStage('reengagement', () => this.enqueueScheduledReengagement(), { enqueued: 0 });
    await runStage('inventory_alerts', () => this.enqueueDailyInventoryAlerts(), { alerts_sent: 0 });
    const whatsappResult = await runStage(
      'whatsapp',
      () =>
        this.dispatchPendingWhatsapp({
          bypassQuietHours: options?.bypassQuietHours,
        }),
      { skipped_quiet_hours: false, sent: 0, simulated: 0, failed: 0, deferred: 0 },
    );
    const filesResult = await runStage(
      'files',
      () => this.scanPendingFilesAndCleanupOrphans(),
      {
        orphans_deleted: 0,
        scanned_clean: 0,
        scanned_rejected: 0,
        clamav_enabled: false,
        expired_sessions_removed: 0,
      },
    );
    const subscriptionsResult = await runStage(
      'subscriptions',
      () => this.processSubscriptionLifecycle(),
      { reminders_sent: 0, marked_past_due: 0, suspended: 0 },
    );
    const storefrontOrdersResult = await runStage(
      'storefront_orders',
      () => this.expireUnpaidStorefrontOrders(),
      { expired_orders: 0, released_reservations: 0 },
    );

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

  private resolveSafeTimeZone(rawTimeZone?: string | null): string {
    const candidate = rawTimeZone?.trim();
    if (!candidate) return 'Asia/Jakarta';
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: candidate });
      return candidate;
    } catch {
      return 'Asia/Jakarta';
    }
  }

  private getCurrentHourInTimeZone(now = new Date(), timeZone = 'Asia/Jakarta'): number {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      hour12: false,
    }).format(now);
    return Number(hourStr) % 24;
  }

  private formatDateKeyInTimeZone(date = new Date(), timeZone = 'Asia/Jakarta'): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }

  private getTimeZoneShortLabel(date = new Date(), timeZone = 'Asia/Jakarta'): string {
    if (timeZone === 'Asia/Jakarta' || timeZone === 'Asia/Pontianak') return 'WIB';
    if (timeZone === 'Asia/Makassar') return 'WITA';
    if (timeZone === 'Asia/Jayapura') return 'WIT';
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    }).formatToParts(date);
    return parts.find((p) => p.type === 'timeZoneName')?.value || timeZone;
  }

  private isHourWithinQuietRange(hour: number, startHour: number, endHour: number): boolean {
    const s = ((Math.trunc(startHour) % 24) + 24) % 24;
    const e = ((Math.trunc(endHour) % 24) + 24) % 24;
    if (s === e) return false;
    return s > e ? hour >= s || hour < e : hour >= s && hour < e;
  }

  isWhatsappQuietHoursWib(now = new Date(), timeZone = 'Asia/Jakarta'): boolean {
    return this.isHourWithinQuietRange(
      this.getCurrentHourInTimeZone(now, this.resolveSafeTimeZone(timeZone)),
      WHATSAPP_QUIET_START_HOUR_WIB,
      WHATSAPP_QUIET_END_HOUR_WIB,
    );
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
        (typeof parsed.api_key === 'string' && parsed.api_key.trim()) ||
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
  ): Promise<'CLEAN' | 'INFECTED' | 'ERROR'> {
    return new Promise((resolve) => {
      const socket = net.createConnection({ host, port });
      let response = '';
      let settled = false;

      const finish = (verdict: 'CLEAN' | 'INFECTED' | 'ERROR') => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve(verdict);
      };

      socket.setTimeout(CLAMAV_TIMEOUT_MS, () => {
        this.logger.error({ host, port }, 'ClamAV INSTREAM timeout; menahan berkas (fail-closed)');
        finish('ERROR');
      });

      socket.on('error', (err) => {
        this.logger.error({ host, port, err: err.message }, 'ClamAV TCP gagal; menahan berkas (fail-closed)');
        finish('ERROR');
      });

      socket.on('data', (chunk) => {
        response += chunk.toString('utf8');
      });

      socket.on('end', () => {
        const upper = response.toUpperCase();
        if (upper.includes('FOUND')) {
          finish('INFECTED');
        } else if (upper.includes('OK')) {
          finish('CLEAN');
        } else {
          finish('ERROR');
        }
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
