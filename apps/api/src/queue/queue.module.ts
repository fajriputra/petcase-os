import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { BULLMQ_DEFAULT_JOB_OPTIONS, BULLMQ_QUEUES } from '@petcare/shared';
import { AppConfigService } from '../config/app-config.service';
import { RedisService } from './redis.service';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => {
        const parsed = new URL(config.get('REDIS_BULLMQ_URL'));
        return {
          connection: {
            host: parsed.hostname,
            port: Number(parsed.port || 6379),
            password: parsed.password || undefined,
            db: parsed.pathname ? Number(parsed.pathname.replace('/', '') || 0) : 0,
            maxRetriesPerRequest: null,
            lazyConnect: true,
          },
        };
      },
    }),
    BullModule.registerQueue(
      {
        name: BULLMQ_QUEUES.CRITICAL,
        defaultJobOptions: BULLMQ_DEFAULT_JOB_OPTIONS[BULLMQ_QUEUES.CRITICAL],
      },
      {
        name: BULLMQ_QUEUES.DEFAULT,
        defaultJobOptions: BULLMQ_DEFAULT_JOB_OPTIONS[BULLMQ_QUEUES.DEFAULT],
      },
      {
        name: BULLMQ_QUEUES.BULK,
        defaultJobOptions: BULLMQ_DEFAULT_JOB_OPTIONS[BULLMQ_QUEUES.BULK],
      },
    ),
  ],
  providers: [RedisService],
  exports: [BullModule, RedisService],
})
export class QueueModule {}
