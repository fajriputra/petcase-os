import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { BULLMQ_QUEUES } from '@petcare/shared';
import type { Job } from 'bullmq';
import { QueueWorkersService } from './queue-workers.service';
import type { OutboxJobPayload } from './workers.types';

@Processor(BULLMQ_QUEUES.DEFAULT)
export class DefaultQueueProcessor extends WorkerHost {
  private readonly logger = new Logger(DefaultQueueProcessor.name);

  constructor(private readonly workers: QueueWorkersService) {
    super();
  }

  async process(job: Job<OutboxJobPayload>): Promise<unknown> {
    this.logger.log({ jobId: job.id, name: job.name }, 'Menjalankan job antrean DEFAULT');
    if (job.name === 'file.uploaded') {
      return this.workers.scanPendingFilesAndCleanupOrphans();
    }
    if (job.name.startsWith('whatsapp.')) {
      return this.workers.dispatchPendingWhatsapp();
    }
    await this.workers.handleDomainEventJob(job.name, job.data);
    return { status: 'processed', queue: BULLMQ_QUEUES.DEFAULT, job_id: job.id };
  }
}
