import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import type { DependencyCheckResult } from '@petcare/types';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { AppConfigService } from '../config/app-config.service';

/**
 * Fondasi koneksi PostgreSQL 16 + Prisma 7 Driver Adapter (@prisma/adapter-pg) sesuai ADR-0002 & ADR-0012.
 * Seluruh eksekusi query milik tenant wajib melalui `withTenantTransaction` yang menyetel
 * `SET LOCAL app.current_organization_id` secara transaksional (aman untuk PgBouncer transaction pooling).
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly pool: Pool;
  readonly adapter: PrismaPg;

  constructor(config: AppConfigService) {
    this.pool = new Pool({
      connectionString: config.get('DATABASE_URL'),
      max: 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
    this.adapter = new PrismaPg(this.pool);
  }

  async withTenantTransaction<T>(
    organizationId: string,
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.current_organization_id', $1, true)", [
        organizationId,
      ]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Transaksi bercakupan sempit khusus pencarian keanggotaan saat autentikasi (ADR-0002).
   * Menyetel `SET LOCAL app.auth_user_id` sehingga kebijakan RLS `memberships` hanya membuka baris milik user tersebut.
   */
  async withSystemAuthTransaction<T>(
    userId: string,
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.auth_user_id', $1, true)", [userId]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Transaksi khusus event/log sistem tingkat platform tanpa `organization_id` (mis. AuditLog login gagal).
   */
  async withPlatformSystemTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.platform_scope', 'SYSTEM', true)");
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Transaksi baca publik terisolasi khusus direktori lokasi/darurat (`app.public_directory = ENABLED`).
   * Kebijakan RLS hanya membuka baris `branch_public_profiles(is_listed = true)` dan `branch_reviews(is_published = true)`.
   */
  async withPublicDirectoryTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.public_directory', 'ENABLED', true)");
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Transaksi pencarian publik bercakupan sempit satu kode unik (`booking_code` atau `order_number`).
   * Mencegah enumerasi lintas-tenant pada tabel `public_booking_requests` & `storefront_orders`.
   */
  async withPublicLookupTransaction<T>(
    lookupCode: string,
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.public_lookup_code', $1, true)", [lookupCode]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Transaksi terisolasi khusus akun Portal Pemilik Hewan (`PORTAL_CUSTOMER`).
   * Membuka hanya baris pelanggan, chat, booking, dan pesanan milik user portal tersebut.
   */
  async withPortalUserTransaction<T>(
    portal: { userId: string; email?: string | null; phone?: string | null },
    fn: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.current_portal_user_id', $1, true)", [
        portal.userId,
      ]);
      await client.query("SELECT set_config('app.current_portal_email', $1, true)", [
        portal.email ?? '',
      ]);
      await client.query("SELECT set_config('app.current_portal_phone', $1, true)", [
        portal.phone ?? '',
      ]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Query langsung pada tabel global platform (`users`, `user_sessions`, `organizations`, `plans`, `permissions`).
   * Tabel milik tenant tetap dilindungi RLS fail-closed (mengembalikan 0 baris tanpa `SET LOCAL`).
   */
  async withGlobalTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async queryGlobal<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params: unknown[] = [],
  ) {
    return this.pool.query<T>(sql, params);
  }

  async checkHealth(): Promise<DependencyCheckResult> {
    const started = Date.now();
    try {
      await this.pool.query('SELECT 1');
      return {
        status: 'up',
        latency_ms: Date.now() - started,
      };
    } catch (error) {
      this.logger.warn(
        { err: error instanceof Error ? error.message : String(error) },
        'PostgreSQL readiness probe failed',
      );
      return {
        status: 'down',
        latency_ms: Date.now() - started,
        detail: 'Koneksi PostgreSQL tidak tersedia',
      };
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
