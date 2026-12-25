import { Module, type Provider } from '@nestjs/common';
import { BulkQueueProcessor } from './bulk-queue.processor';
import { CriticalQueueProcessor } from './critical-queue.processor';
import { DefaultQueueProcessor } from './default-queue.processor';
import { QueueWorkersService } from './queue-workers.service';
import { WorkerSchedulerService } from './worker-scheduler.service';

function buildWorkerProviders(): Provider[] {
  const providers: Provider[] = [QueueWorkersService];
  if (process.env.ENABLE_QUEUE_WORKERS === 'true') {
    providers.push(
      CriticalQueueProcessor,
      DefaultQueueProcessor,
      BulkQueueProcessor,
      WorkerSchedulerService,
    );
  }
  return providers;
}

@Module({
  providers: buildWorkerProviders(),
  exports: [QueueWorkersService],
})
export class WorkersModule {}
