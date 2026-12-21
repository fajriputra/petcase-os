import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { DependencyCheckResult } from '@petcare/types';
import Redis from 'ioredis';
import { AppConfigService } from '../config/app-config.service';

/**
 * Mengelola dua instance Redis terpisah sesuai ADR-0010:
 * 1) BullMQ Redis (AOF + maxmemory-policy noeviction) — khusus antrean job.
 * 2) Cache Redis — khusus revokasi sesi & snapshot izin RBAC/entitlement.
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly bullmqClient: Redis;
  readonly cacheClient: Redis;

  constructor(config: AppConfigService) {
    this.bullmqClient = new Redis(config.get('REDIS_BULLMQ_URL'), {
      lazyConnect: true,
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });
    this.cacheClient = new Redis(config.get('REDIS_CACHE_URL'), {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
    });

    this.bullmqClient.on('error', (err) => {
      this.logger.warn({ err: err.message }, 'Redis BullMQ connection error');
    });
    this.cacheClient.on('error', (err) => {
      this.logger.warn({ err: err.message }, 'Redis Cache connection error');
    });
  }

  async checkBullmqHealth(): Promise<DependencyCheckResult> {
    return this.pingClient(this.bullmqClient, 'Redis BullMQ tidak tersedia');
  }

  async checkCacheHealth(): Promise<DependencyCheckResult> {
    return this.pingClient(this.cacheClient, 'Redis Cache tidak tersedia');
  }

  private async pingClient(client: Redis, failMessage: string): Promise<DependencyCheckResult> {
    const started = Date.now();
    try {
      if (client.status === 'wait') {
        await client.connect();
      }
      const pong = await client.ping();
      return {
        status: pong === 'PONG' ? 'up' : 'down',
        latency_ms: Date.now() - started,
      };
    } catch {
      return {
        status: 'down',
        latency_ms: Date.now() - started,
        detail: failMessage,
      };
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.bullmqClient.quit(), this.cacheClient.quit()]);
  }
}
