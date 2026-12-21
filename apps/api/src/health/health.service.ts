import { HttpStatus, Injectable } from '@nestjs/common';
import type { HealthLiveData, HealthReadyData } from '@petcare/types';
import type { Response } from 'express';
import { AppConfigService } from '../config/app-config.service';
import { PrismaService } from '../database/prisma.service';
import { RedisService } from '../queue/redis.service';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
  ) {}

  getLive(): HealthLiveData {
    return {
      status: 'ok',
      service: 'petcare-api',
      version: this.config.get('APP_VERSION'),
      uptime_seconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  async getReady(): Promise<{ ready: boolean; data: HealthReadyData }> {
    const [database, redisBullmq, redisCache, objectStorage] = await Promise.all([
      this.prisma.checkHealth(),
      this.redis.checkBullmqHealth(),
      this.redis.checkCacheHealth(),
      this.storage.checkHealth(),
    ]);

    const ready =
      database.status === 'up' &&
      redisBullmq.status === 'up' &&
      redisCache.status === 'up' &&
      objectStorage.status === 'up';

    return {
      ready,
      data: {
        status: ready ? 'ready' : 'degraded',
        service: 'petcare-api',
        version: this.config.get('APP_VERSION'),
        timestamp: new Date().toISOString(),
        storage_provider: this.storage.provider,
        dependencies: {
          database,
          redis_bullmq: redisBullmq,
          redis_cache: redisCache,
          object_storage: objectStorage,
        },
      },
    };
  }

  async getReadyForHttp(res: Response): Promise<HealthReadyData> {
    const { ready, data } = await this.getReady();
    res.status(ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return data;
  }
}
