import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { BULLMQ_QUEUES } from '@petcare/shared';
import type { Job } from 'bullmq';
import { QueueWorkersService } from './queue-workers.service';

@Processor(BULLMQ_QUEUES.BULK)
export class BulkQueueProcessor extends WorkerHost {
  private readonly logger = new Logger(BulkQueueProcessor.name);

  constructor(private readonly workers: QueueWorkersService) {
    super();
  }

  async process(job: Job<Record<string, unknown>>): Promise<unknown> {
    this.logger.log({ jobId: job.id, name: job.name }, 'Menjalankan job antrean BULK');
    if (job.name === 'maintenance.cycle') {
      return this.workers.runMaintenanceCycle();
    }
    if (job.name === 'files.hygiene') {
      return this.workers.scanPendingFilesAndCleanupOrphans();
    }
    if (job.name === 'whatsapp.dispatch') {
      return this.workers.dispatchPendingWhatsapp();
    }
    return this.workers.deliverPendingWebhooks();
  }
}
