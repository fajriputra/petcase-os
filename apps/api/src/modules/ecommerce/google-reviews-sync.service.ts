import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { requireOrgBranchContext } from '../../common/utils/context.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { UpsertGoogleReviewsConfigDto } from './ecommerce.dto';
import {
  CHECK_GOOGLE_REVIEW_EXISTS_SQL,
  FIND_BRANCH_GOOGLE_PLACE_CONFIG_SQL,
  INSERT_BRANCH_REVIEW_SQL,
  REFRESH_BRANCH_RATING_SQL,
  UPSERT_BRANCH_GOOGLE_PLACE_CONFIG_SQL,
} from './ecommerce.queries';
import type {
  BranchGooglePlaceConfigRow,
  GoogleReviewsStatusView,
  ReviewExistsQueryRow,
} from './ecommerce.types';

const GOOGLE_PLACES_TIMEOUT_MS = 8_000;

@Injectable()
export class GoogleReviewsSyncService {
  private readonly logger = new Logger(GoogleReviewsSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  async getStatus(auth: AuthContext): Promise<GoogleReviewsStatusView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const apiKeyConfigured = Boolean(this.config.get('GOOGLE_PLACES_API_KEY')?.trim());

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<BranchGooglePlaceConfigRow>(
        FIND_BRANCH_GOOGLE_PLACE_CONFIG_SQL,
        [orgId, branchId],
      );
      const row = res.rows[0];
      if (!row) {
        return {
          configured: false,
          api_key_configured: apiKeyConfigured,
          google_place_id: null,
          google_maps_url: null,
          google_rating: null,
          google_review_count: null,
          last_synced_at: null,
          mode: apiKeyConfigured ? 'READY' : 'PENDING_API_KEY',
          message: apiKeyConfigured
            ? 'Masukkan Google Place ID cabang untuk menyinkronkan Google Reviews.'
            : 'Tambahkan GOOGLE_PLACES_API_KEY di .env server agar sinkronisasi Google Reviews aktif otomatis.',
        };
      }
      const meta = row.metadata ?? {};
      return {
        configured: true,
        api_key_configured: apiKeyConfigured,
        google_place_id: row.external_id,
        google_maps_url:
          typeof meta['google_maps_url'] === 'string' ? meta['google_maps_url'] : null,
        google_rating: typeof meta['google_rating'] === 'number' ? meta['google_rating'] : null,
        google_review_count:
          typeof meta['google_review_count'] === 'number' ? meta['google_review_count'] : null,
        last_synced_at: typeof meta['last_synced_at'] === 'string' ? meta['last_synced_at'] : null,
        mode: apiKeyConfigured ? 'LIVE' : 'PENDING_API_KEY',
        message: apiKeyConfigured
          ? 'Terhubung ke Google Places API.'
          : 'Place ID sudah tersimpan. Isi GOOGLE_PLACES_API_KEY di .env server untuk sinkronisasi live otomatis.',
      };
    });
  }

  async upsertConfig(
    auth: AuthContext,
    dto: UpsertGoogleReviewsConfigDto,
    correlationId?: string,
  ): Promise<GoogleReviewsStatusView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const placeId = dto.google_place_id.trim();

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      await client.query(UPSERT_BRANCH_GOOGLE_PLACE_CONFIG_SQL, [
        orgId,
        branchId,
        placeId,
        JSON.stringify({
          google_maps_url: dto.google_maps_url?.trim() || null,
          updated_at: new Date().toISOString(),
        }),
      ]);
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'BRANCH_GOOGLE_PLACE_CONFIGURED',
        resourceType: 'BranchPublicProfile',
        resourceId: branchId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { google_place_id: placeId },
      });
    });

    return this.getStatus(auth);
  }

  async syncNow(
    auth: AuthContext,
    correlationId?: string,
  ): Promise<GoogleReviewsStatusView & { imported_count: number }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const status = await this.getStatus(auth);

    if (!status.configured || !status.google_place_id) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Simpan Google Place ID cabang terlebih dahulu sebelum menyinkronkan ulasan.',
      });
    }

    const apiKey = this.config.get('GOOGLE_PLACES_API_KEY')?.trim();
    if (!apiKey) {
      return { ...status, imported_count: 0 };
    }

    const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(status.google_place_id)}?languageCode=id`;
    let placeData: {
      rating?: number;
      userRatingCount?: number;
      reviews?: Array<{
        rating?: number;
        text?: { text?: string };
        authorAttribution?: { displayName?: string };
      }>;
    };

    try {
      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'displayName,rating,userRatingCount,reviews',
        },
        signal: AbortSignal.timeout(GOOGLE_PLACES_TIMEOUT_MS),
      });
      if (!resp.ok) {
        const body = await resp.text().catch(() => '');
        throw new Error(`Google Places HTTP ${resp.status}: ${body.slice(0, 200)}`);
      }
      placeData = (await resp.json()) as typeof placeData;
    } catch (err) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err), placeId: status.google_place_id },
        'Sinkronisasi Google Places API gagal.',
      );
      throw new DomainException({
        status: HttpStatus.BAD_GATEWAY,
        code: 'DEPENDENCY_UNAVAILABLE',
        message: 'Gagal menarik data dari Google Places API. Periksa Place ID dan API Key Anda.',
      });
    }

    let importedCount = 0;
    const syncedAt = new Date().toISOString();

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      for (const rev of placeData.reviews ?? []) {
        const author = rev.authorAttribution?.displayName?.trim() || 'Pengguna Google';
        const rating = Math.min(5, Math.max(1, Math.round(Number(rev.rating ?? 5))));
        const comment = rev.text?.text?.trim() || null;

        const existsRes = await client.query<ReviewExistsQueryRow>(CHECK_GOOGLE_REVIEW_EXISTS_SQL, [
          orgId,
          branchId,
          author,
          comment ?? '',
        ]);
        if (existsRes.rows[0]) continue;

        await client.query(INSERT_BRANCH_REVIEW_SQL, [
          orgId,
          branchId,
          author,
          rating,
          comment,
          'GOOGLE_REVIEWS',
        ]);
        importedCount += 1;
      }

      if (importedCount > 0) {
        await client.query(REFRESH_BRANCH_RATING_SQL, [orgId, branchId]);
      }

      await client.query(UPSERT_BRANCH_GOOGLE_PLACE_CONFIG_SQL, [
        orgId,
        branchId,
        status.google_place_id,
        JSON.stringify({
          google_maps_url: status.google_maps_url,
          google_rating: typeof placeData.rating === 'number' ? placeData.rating : null,
          google_review_count:
            typeof placeData.userRatingCount === 'number' ? placeData.userRatingCount : null,
          last_synced_at: syncedAt,
        }),
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'BRANCH_GOOGLE_REVIEWS_SYNCED',
        resourceType: 'BranchReview',
        resourceId: branchId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          google_place_id: status.google_place_id,
          imported_count: importedCount,
          google_rating: placeData.rating ?? null,
        },
      });
    });

    const latest = await this.getStatus(auth);
    return { ...latest, imported_count: importedCount };
  }
}
