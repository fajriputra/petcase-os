import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { AppConfigService } from '../../config/app-config.service';
import { RedisService } from '../../queue/redis.service';
import { DomainException } from '../exceptions/domain.exception';
import { META_PUBLIC_RATE_LIMIT, type PublicRateLimitOptions } from './public-rate-limit.decorator';

/**
 * Penjaga batas laju (rate limiter) per-IP berbasis Redis untuk endpoint publik sensitif
 * (checkout toko online, booking online, pengiriman ulasan, dan kuotasi ongkir Biteship).
 */
@Injectable()
export class PublicRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const opts = this.reflector.getAllAndOverride<PublicRateLimitOptions | undefined>(
      META_PUBLIC_RATE_LIMIT,
      [context.getHandler(), context.getClass()],
    );
    if (!opts) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();

    // Di lingkungan test Jest, lewati kecuali header pengujian khusus dikirim agar suite integrasi deterministik
    if (this.config.get('NODE_ENV') === 'test' && req.header('x-enforce-rate-limit') !== '1') {
      return true;
    }

    const clientIp = this.extractClientIp(req);
    const redisKey = `rl:public:${opts.keyPrefix}:${clientIp}`;

    try {
      const count = await this.redis.cacheClient.incr(redisKey);
      if (count === 1) {
        await this.redis.cacheClient.expire(redisKey, opts.windowSeconds);
      }
      const remaining = Math.max(0, opts.limit - count);
      res.setHeader('X-RateLimit-Limit', String(opts.limit));
      res.setHeader('X-RateLimit-Remaining', String(remaining));

      if (count > opts.limit) {
        const ttl = await this.redis.cacheClient.ttl(redisKey);
        const retryAfter = ttl > 0 ? ttl : opts.windowSeconds;
        res.setHeader('Retry-After', String(retryAfter));
        throw new DomainException({
          status: HttpStatus.TOO_MANY_REQUESTS,
          code: 'RATE_LIMITED',
          message: `Terlalu banyak permintaan dalam waktu singkat. Coba lagi dalam ${retryAfter} detik.`,
        });
      }
    } catch (err) {
      if (err instanceof DomainException) {
        throw err;
      }
      // Fail-open jika Redis cache sementara tidak terjangkau agar etalase publik tidak lumpuh total
    }

    return true;
  }

  private extractClientIp(req: Request): string {
    const forwarded = req.header('x-forwarded-for');
    if (forwarded) {
      const first = forwarded.split(',')[0]?.trim();
      if (first) return first;
    }
    const realIp = req.header('x-real-ip')?.trim();
    if (realIp) return realIp;
    return req.ip || 'unknown';
  }
}
