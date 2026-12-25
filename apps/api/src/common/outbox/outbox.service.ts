import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { BULLMQ_QUEUES } from '@petcare/shared';
import type { Queue } from 'bullmq';
import type { PoolClient } from 'pg';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import {
  OUTBOX_BATCH_SIZE,
  OUTBOX_MAX_ATTEMPTS,
  OUTBOX_POLL_INTERVAL_MS,
  resolveOutboxQueue,
} from './outbox.constants';
import type { OutboxEventRow, OutboxPublishInput, PublishInTxQueryRow } from './outbox.types';
import {
  CLEANUP_ORPHAN_FILES_AND_EXPIRED_SESSIONS_DELETE_USER_SESSIONS_SQL,
  CLEANUP_ORPHAN_FILES_AND_EXPIRED_SESSIONS_SELECT_ORGANIZATIONS_SQL,
  CLEANUP_ORPHAN_FILES_AND_EXPIRED_SESSIONS_UPDATE_FILE_ASSETS_SQL,
  PUBLISH_IN_TX_INSERT_OUTBOX_EVENTS_SQL,
  RELAY_PENDING_BATCH_SELECT_ORGANIZATIONS_SQL,
  RELAY_PENDING_BATCH_SELECT_SKIP_SQL,
  RELAY_PENDING_BATCH_UPDATE_OUTBOX_EVENTS_2_SQL,
  RELAY_PENDING_BATCH_UPDATE_OUTBOX_EVENTS_SQL,
} from './outbox.queries';

/**
 * Layanan Transactional Outbox & Relay ke BullMQ (ADR-0010).
 * - `publishInTx` menulis ke `outbox_events` secara atomik bersama perubahan domain.
 * - `relayPendingBatch` mengambil baris `PENDING` memakai `FOR UPDATE SKIP LOCKED`
 *   lalu mengantrekan job ke BullMQ secara idempoten (`jobId = event.id`).
 */
@Injectable()
export class OutboxService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxService.name);
  private relayTimer: NodeJS.Timeout | null = null;
  private isRelaying = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    @InjectQueue(BULLMQ_QUEUES.CRITICAL) private readonly criticalQueue: Queue,
    @InjectQueue(BULLMQ_QUEUES.DEFAULT) private readonly defaultQueue: Queue,
    @InjectQueue(BULLMQ_QUEUES.BULK) private readonly bulkQueue: Queue,
  ) {}

  onModuleInit(): void {
    if (this.config.get('NODE_ENV') === 'test') {
      return;
    }
    this.relayTimer = setInterval(() => {
      void this.relayPendingBatch().catch((err: unknown) => {
        this.logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          'Outbox relay batch gagal sementara',
        );
      });
    }, OUTBOX_POLL_INTERVAL_MS);
    this.relayTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.relayTimer) {
      clearInterval(this.relayTimer);
      this.relayTimer = null;
    }
  }

  async publishInTx(client: PoolClient, input: OutboxPublishInput): Promise<string> {
    const res = await client.query<PublishInTxQueryRow>(PUBLISH_IN_TX_INSERT_OUTBOX_EVENTS_SQL, [
      input.organizationId,
      input.branchId ?? null,
      input.aggregateType,
      input.aggregateId,
      input.eventType,
      input.schemaVersion ?? 1,
      JSON.stringify(input.payload),
      input.correlationId ?? null,
    ]);
    const id = res.rows[0]?.id;
    if (!id) {
      throw new Error('Gagal menulis OutboxEvent.');
    }
    return id;
  }

  async relayPendingBatch(
    limit = OUTBOX_BATCH_SIZE,
  ): Promise<{ published: number; failed: number }> {
    if (this.isRelaying) {
      return { published: 0, failed: 0 };
    }
    this.isRelaying = true;
    let published = 0;
    let failed = 0;

    try {
      // Patuhi ADR-0002 & ADR-0010: setiap tenant diproses di dalam withTenantTransaction (RLS tetap ketat)
      const orgsRes = await this.prisma.queryGlobal<PublishInTxQueryRow>(
        RELAY_PENDING_BATCH_SELECT_ORGANIZATIONS_SQL,
      );

      let remaining = limit;
      for (const org of orgsRes.rows) {
        if (remaining <= 0) break;

        try {
          // Fase 1: klaim baris PENDING dengan lease 60 detik lalu segera lepas transaksi DB sebelum I/O Redis/BullMQ
          const claimedRows = await this.prisma.withTenantTransaction(org.id, async (client) => {
            const res = await client.query<OutboxEventRow>(RELAY_PENDING_BATCH_SELECT_SKIP_SQL, [
              org.id,
              remaining,
            ]);
            return res.rows;
          });

          if (claimedRows.length === 0) continue;
          remaining -= claimedRows.length;

          // Fase 2: kirim ke BullMQ di luar transaksi DB (tidak menahan koneksi Postgres selama I/O jaringan)
          const results: Array<
            | { id: string; ok: true }
            | {
                id: string;
                ok: false;
                nextAttempts: number;
                terminal: boolean;
                backoffSec: number;
                errorMsg: string;
              }
          > = [];

          for (const row of claimedRows) {
            const queueName = resolveOutboxQueue(row.event_type);
            const queue = this.pickQueue(queueName);
            try {
              await queue.add(
                row.event_type,
                {
                  event_id: row.id,
                  organization_id: row.organization_id,
                  branch_id: row.branch_id,
                  aggregate_type: row.aggregate_type,
                  aggregate_id: row.aggregate_id,
                  event_type: row.event_type,
                  schema_version: row.schema_version,
                  payload: row.payload,
                  correlation_id: row.correlation_id,
                },
                {
                  jobId: row.id,
                  attempts: 3,
                  backoff: { type: 'exponential', delay: 2000 },
                  removeOnComplete: 500,
                  removeOnFail: 1000,
                },
              );
              results.push({ id: row.id, ok: true });
              published += 1;
            } catch (err) {
              const nextAttempts = row.attempts + 1;
              const terminal = nextAttempts >= OUTBOX_MAX_ATTEMPTS;
              const backoffSec = Math.min(300, Math.pow(2, nextAttempts) * 5);
              results.push({
                id: row.id,
                ok: false,
                nextAttempts,
                terminal,
                backoffSec,
                errorMsg: err instanceof Error ? err.message.slice(0, 500) : String(err).slice(0, 500),
              });
              failed += 1;
            }
          }

          // Fase 3: catat status hasil relay dalam transaksi singkat
          await this.prisma.withTenantTransaction(org.id, async (client) => {
            for (const r of results) {
              if (r.ok) {
                await client.query(RELAY_PENDING_BATCH_UPDATE_OUTBOX_EVENTS_SQL, [r.id, org.id]);
              } else {
                await client.query(RELAY_PENDING_BATCH_UPDATE_OUTBOX_EVENTS_2_SQL, [
                  r.id,
                  r.nextAttempts,
                  r.terminal,
                  String(r.backoffSec),
                  r.errorMsg,
                  org.id,
                ]);
              }
            }
          });
        } catch (err) {
          this.logger.error(
            { orgId: org.id, err: err instanceof Error ? err.message : String(err) },
            'Outbox relay gagal untuk organisasi; melanjutkan ke organisasi berikutnya',
          );
        }
      }
    } finally {
      this.isRelaying = false;
    }

    return { published, failed };
  }

  /** Membersihkan berkas `PENDING` yatim >24 jam (per tenant via RLS) dan sesi kedaluwarsa >7 hari. */
  async cleanupOrphanFilesAndExpiredSessions(): Promise<{
    orphanFilesCleaned: number;
    expiredSessionsRemoved: number;
  }> {
    const orgsRes = await this.prisma.queryGlobal<PublishInTxQueryRow>(
      CLEANUP_ORPHAN_FILES_AND_EXPIRED_SESSIONS_SELECT_ORGANIZATIONS_SQL,
    );
    let orphanFilesCleaned = 0;
    for (const org of orgsRes.rows) {
      orphanFilesCleaned += await this.prisma.withTenantTransaction(org.id, async (client) => {
        const filesRes = await client.query<PublishInTxQueryRow>(
          CLEANUP_ORPHAN_FILES_AND_EXPIRED_SESSIONS_UPDATE_FILE_ASSETS_SQL,
          [org.id],
        );
        return filesRes.rowCount ?? filesRes.rows.length;
      });
    }

    const sessRes = await this.prisma.queryGlobal<PublishInTxQueryRow>(
      CLEANUP_ORPHAN_FILES_AND_EXPIRED_SESSIONS_DELETE_USER_SESSIONS_SQL,
    );
    return {
      orphanFilesCleaned,
      expiredSessionsRemoved: sessRes.rowCount ?? sessRes.rows.length,
    };
  }

  private pickQueue(name: string): Queue {
    if (name === BULLMQ_QUEUES.CRITICAL) return this.criticalQueue;
    if (name === BULLMQ_QUEUES.BULK) return this.bulkQueue;
    return this.defaultQueue;
  }
}
