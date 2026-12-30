import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../queue/redis.service';

/**
 * Pengelola cache revokasi sesi, izin RBAC, dan entitlement di Redis Cache (ADR-0002, ADR-0008, ADR-0011, ADR-0014).
 * Seluruh kunci milik tenant wajib berawalan `org:{organizationId}:...`.
 */
@Injectable()
export class AuthCacheService {
  private readonly logger = new Logger(AuthCacheService.name);

  constructor(private readonly redis: RedisService) {}

  async markSessionRevoked(sessionId: string, ttlSeconds = 3600): Promise<void> {
    try {
      await this.redis.cacheClient.set(`auth:revoked:session:${sessionId}`, '1', 'EX', ttlSeconds);
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Gagal menandai revokasi sesi di Redis',
      );
    }
  }

  async isSessionMarkedRevoked(sessionId: string): Promise<boolean> {
    try {
      const val = await this.redis.cacheClient.get(`auth:revoked:session:${sessionId}`);
      return val === '1';
    } catch {
      return false;
    }
  }

  async invalidateMemberAuthz(organizationId: string, membershipId: string): Promise<void> {
    try {
      await this.redis.cacheClient.del(`org:${organizationId}:authz:member:${membershipId}`);
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Gagal menginvalidasi cache authz anggota',
      );
    }
  }

  async invalidateBranchActive(organizationId: string, branchId: string): Promise<void> {
    await this.deleteKey(`org:${organizationId}:branch-active:${branchId}`);
  }

  async invalidateOrgMembersAuthz(organizationId: string): Promise<void> {
    try {
      const pattern = `org:${organizationId}:authz:member:*`;
      let cursor = '0';
      do {
        const [nextCursor, keys] = await this.redis.cacheClient.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100,
        );
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.redis.cacheClient.del(...keys);
        }
      } while (cursor !== '0');
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Gagal menginvalidasi cache authz anggota organisasi',
      );
    }
  }

  async invalidateOrgEntitlements(organizationId: string): Promise<void> {
    try {
      await this.redis.cacheClient.del(`org:${organizationId}:entitlements`);
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        'Gagal menginvalidasi cache entitlement organisasi',
      );
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.redis.cacheClient.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  /**
   * Konsumsi atomik sekali pakai via Redis `GETDEL` (mencegah race condition TOCTOU pada OAuth state).
   */
  async consumeJson<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.redis.cacheClient.getdel(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      const fallback = await this.getJson<T>(key);
      if (fallback !== null) {
        await this.deleteKey(key);
      }
      return fallback;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds = 60): Promise<void> {
    try {
      await this.redis.cacheClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      // fallback ke PostgreSQL bila Redis sementara terganggu
    }
  }

  async deleteKey(key: string): Promise<void> {
    try {
      await this.redis.cacheClient.del(key);
    } catch {
      // abaikan kegagalan hapus kunci cache sementara
    }
  }
}
