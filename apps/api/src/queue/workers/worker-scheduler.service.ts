import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { BULLMQ_QUEUES } from '@petcare/shared';
import type { Queue } from 'bullmq';

const MAINTENANCE_SCHEDULER_ID = 'pawsnora-maintenance-cycle-5m';
const MAINTENANCE_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Mendaftarkan jadwal berulang BullMQ v5 secara idempoten saat API produksi menyala
 * (`ENABLE_QUEUE_WORKERS=true`) agar outbox webhook, pengingat WA/email, siklus langganan,
 * file hygiene, dan auto-expire order belum dibayar berjalan otomatis setiap 5 menit.
 */
@Injectable()
export class WorkerSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(WorkerSchedulerService.name);

  constructor(@InjectQueue(BULLMQ_QUEUES.BULK) private readonly bulkQueue: Queue) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.bulkQueue.upsertJobScheduler(
        MAINTENANCE_SCHEDULER_ID,
        { every: MAINTENANCE_INTERVAL_MS },
        {
          name: 'maintenance.cycle',
          data: {},
          opts: {
            removeOnComplete: 50,
            removeOnFail: 100,
          },
        },
      );
      this.logger.log(
        { schedulerId: MAINTENANCE_SCHEDULER_ID, everyMs: MAINTENANCE_INTERVAL_MS },
        'Penjadwal siklus pemeliharaan BullMQ aktif',
      );
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Gagal mendaftarkan penjadwal siklus pemeliharaan BullMQ saat startup',
      );
    }
  }
}
