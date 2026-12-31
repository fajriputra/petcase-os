import crypto from 'node:crypto';
import type { Readable } from 'node:stream';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  paginateArray,
  parsePaginationQuery,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { requireOrgBranchContext } from '../../common/utils/context.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { ClamavScannerService } from '../files/clamav-scanner.service';
import { detectMimeFromMagicBytes } from '../files/files.constants';
import { stripImageMetadata } from '../files/image-sanitizer.util';
import {
  parseHttpByteRange,
  resolveValidatedVideoDurationSeconds,
  validateAndInspectVideoBuffer,
} from '../community/community.constants';
import type {
  UpdateBranchGalleryPhotoDto,
  UploadBranchGalleryPhotoDto,
} from './ecommerce.dto';
import { mapDirectoryRow } from './ecommerce.helpers';
import {
  FIND_BRANCH_SHOWCASE_FOR_UPDATE_SQL,
  FIND_BRANCH_SHOWCASE_SQL,
  FIND_ORG_BRANCH_SHOWCASES_SQL,
  SELECT_PUBLIC_ACTIVE_VOUCHERS_SQL,
  SELECT_PUBLIC_BRANCHES_SQL,
  UPSERT_BRANCH_SHOWCASE_SQL,
} from './ecommerce.queries';
import type {
  BranchGalleryCategory,
  BranchGalleryPhotoView,
  BranchShowcaseMeta,
  BranchShowcaseRow,
  PublicDirectoryBranchView,
  PublicPromoRow,
  PublicPromoVoucherView,
  PublicSeoIndexView,
} from './ecommerce.types';

const MAX_GALLERY_PHOTOS = 12;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const GLOBAL_PUBLIC_PROMOS_CACHE_KEY = 'public:promos:all:v1';
const GLOBAL_PUBLIC_PROMOS_TTL_SECONDS = 45;

@Injectable()
export class BranchShowcaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
    private readonly clamav: ClamavScannerService,
    private readonly cache: AuthCacheService,
  ) {}

  parseShowcaseMeta(raw: Record<string, unknown> | null | undefined): BranchShowcaseMeta {
    if (!raw || typeof raw !== 'object') {
      return {
        photos: [],
        video_url: null,
        is_featured: false,
        featured_tagline: null,
        featured_until: null,
        instagram_handle: null,
        tiktok_handle: null,
        website_url: null,
      };
    }
    const rawPhotos = Array.isArray(raw.photos) ? raw.photos : [];
    const photos: BranchGalleryPhotoView[] = rawPhotos
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: String(item.id ?? crypto.randomUUID()),
        url: String(item.url ?? ''),
        caption: item.caption ? String(item.caption) : null,
        category: this.normalizeCategory(item.category),
        is_cover: Boolean(item.is_cover),
        created_at: String(item.created_at ?? new Date().toISOString()),
      }))
      .filter((p) => Boolean(p.url));

    const featuredUntil = raw.featured_until ? String(raw.featured_until) : null;
    const isFeaturedActive =
      Boolean(raw.is_featured) &&
      (!featuredUntil ||
        Number.isNaN(Date.parse(featuredUntil)) ||
        Date.parse(featuredUntil) >= Date.now());

    return {
      photos,
      video_url: raw.video_url ? String(raw.video_url) : null,
      is_featured: isFeaturedActive,
      featured_tagline: raw.featured_tagline ? String(raw.featured_tagline) : null,
      featured_until: featuredUntil,
      instagram_handle: raw.instagram_handle ? String(raw.instagram_handle) : null,
      tiktok_handle: raw.tiktok_handle ? String(raw.tiktok_handle) : null,
      website_url: raw.website_url ? String(raw.website_url) : null,
    };
  }

  async getShowcaseInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
  ): Promise<BranchShowcaseMeta> {
    const res = await client.query<BranchShowcaseRow>(FIND_BRANCH_SHOWCASE_SQL, [orgId, branchId]);
    return this.parseShowcaseMeta(res.rows[0]?.metadata ?? null);
  }

  async getShowcaseForUpdateInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
  ): Promise<BranchShowcaseMeta> {
    const res = await client.query<BranchShowcaseRow>(FIND_BRANCH_SHOWCASE_FOR_UPDATE_SQL, [
      orgId,
      branchId,
    ]);
    return this.parseShowcaseMeta(res.rows[0]?.metadata ?? null);
  }

  async getShowcaseMapForBranches(
    branches: Array<{ organization_id: string; branch_id: string }>,
  ): Promise<Map<string, BranchShowcaseMeta>> {
    const map = new Map<string, BranchShowcaseMeta>();
    const uniqueOrgIds = [...new Set(branches.map((b) => b.organization_id))];
    for (const orgId of uniqueOrgIds) {
      const rows = await this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<BranchShowcaseRow>(FIND_ORG_BRANCH_SHOWCASES_SQL, [orgId]);
        return res.rows;
      });
      for (const row of rows) {
        map.set(row.branch_id, this.parseShowcaseMeta(row.metadata));
      }
    }
    return map;
  }

  async upsertShowcaseMetaInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    patch: Partial<BranchShowcaseMeta>,
  ): Promise<BranchShowcaseMeta> {
    const current = await this.getShowcaseForUpdateInTx(client, orgId, branchId);
    const merged: BranchShowcaseMeta = {
      photos: patch.photos ?? current.photos,
      video_url:
        patch.video_url !== undefined ? this.sanitizeUrl(patch.video_url) : current.video_url,
      is_featured: patch.is_featured !== undefined ? patch.is_featured : current.is_featured,
      featured_tagline:
        patch.featured_tagline !== undefined
          ? patch.featured_tagline?.trim() || null
          : current.featured_tagline,
      featured_until:
        patch.featured_until !== undefined
          ? patch.featured_until?.trim() || null
          : current.featured_until,
      instagram_handle:
        patch.instagram_handle !== undefined
          ? patch.instagram_handle?.trim().replace(/^@+/, '') || null
          : current.instagram_handle,
      tiktok_handle:
        patch.tiktok_handle !== undefined
          ? patch.tiktok_handle?.trim().replace(/^@+/, '') || null
          : current.tiktok_handle,
      website_url:
        patch.website_url !== undefined ? this.sanitizeUrl(patch.website_url) : current.website_url,
    };

    await client.query(UPSERT_BRANCH_SHOWCASE_SQL, [
      orgId,
      branchId,
      branchId,
      JSON.stringify(merged),
    ]);
    return merged;
  }

  enrichBranchView(
    branch: PublicDirectoryBranchView,
    showcase: BranchShowcaseMeta | undefined,
    includeFullGallery = false,
  ): PublicDirectoryBranchView {
    const meta = showcase ?? this.parseShowcaseMeta(null);
    const cover = meta.photos.find((p) => p.is_cover) ?? meta.photos[0] ?? null;
    const trustBadges: string[] = [];
    if (meta.is_featured) trustBadges.push('MITRA_UNGGULAN');
    if (Number(branch.average_rating) >= 4.7 && branch.review_count >= 1) {
      trustBadges.push('RATING_TERBAIK');
    }
    if (branch.is_emergency_ready || branch.is_24_hours) trustBadges.push('SIAGA_24_JAM');
    if (branch.accepts_ecommerce) trustBadges.push('TOKO_ONLINE');
    if (branch.accepts_online_booking) trustBadges.push('BOOKING_24_7');

    return {
      ...branch,
      cover_image_url: cover?.url ?? null,
      gallery_photos: includeFullGallery ? meta.photos : meta.photos.slice(0, 4),
      video_url: meta.video_url,
      is_featured: meta.is_featured,
      featured_tagline: meta.featured_tagline,
      featured_until: meta.featured_until,
      instagram_handle: meta.instagram_handle,
      tiktok_handle: meta.tiktok_handle,
      website_url: meta.website_url,
      trust_badges: trustBadges,
    };
  }

  async uploadGalleryPhoto(
    auth: AuthContext,
    dto: UploadBranchGalleryPhotoDto,
    correlationId: string,
  ): Promise<{ photo: BranchGalleryPhotoView; gallery_photos: BranchGalleryPhotoView[] }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const match = /^data:([^;]+);base64,(.+)$/.exec(dto.data_url.trim());
    const rawBase64 = match ? match[2]! : dto.data_url.trim();
    const buffer = Buffer.from(rawBase64, 'base64');

    if (buffer.length === 0 || buffer.length > MAX_PHOTO_BYTES) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Ukuran foto galeri tidak valid (maksimal 5 MB).',
      });
    }

    const detected = detectMimeFromMagicBytes(buffer.subarray(0, 64));
    if (!detected || !['image/jpeg', 'image/png', 'image/webp'].includes(detected)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Format foto galeri harus JPG, PNG, atau WebP yang valid.',
      });
    }

    const scanRes = await this.clamav.scanBuffer(buffer);
    if (!scanRes.clean) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Foto ditolak karena terdeteksi potensi ancaman keamanan oleh antivirus.',
      });
    }

    const sanitized =
      detected === 'image/jpeg' || detected === 'image/png'
        ? stripImageMetadata(buffer, detected)
        : { buffer, stripped: false };

    const ext = detected === 'image/png' ? 'png' : detected === 'image/webp' ? 'webp' : 'jpg';
    const photoId = crypto.randomUUID();
    const objectKey = this.storage.buildTenantObjectKey(orgId, 'branch-gallery', photoId, ext);

    // Pra-cek batas kuota galeri sebelum mengunggah objek ke penyimpanan S3 agar tidak meninggalkan orphan
    const preCount = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const current = await this.getShowcaseInTx(client, orgId, branchId);
      return current.photos.length;
    });
    if (preCount >= MAX_GALLERY_PHOTOS) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: `Maksimal ${MAX_GALLERY_PHOTOS} foto profil per cabang. Hapus salah satu foto lama terlebih dahulu.`,
      });
    }

    await this.storage.putObjectBuffer({
      objectKey,
      body: sanitized.buffer,
      contentType: detected,
    });

    const signedUrl = `/api/v1/public/media/${this.signPublicMediaToken(objectKey, detected)}`;
    const newPhoto: BranchGalleryPhotoView = {
      id: photoId,
      url: signedUrl,
      caption: dto.caption?.trim() || null,
      category: dto.category ?? 'INTERIOR',
      is_cover: Boolean(dto.is_cover),
      created_at: new Date().toISOString(),
    };

    let savedPhoto: BranchGalleryPhotoView = newPhoto;
    let updated: BranchShowcaseMeta;
    try {
      updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
        const current = await this.getShowcaseForUpdateInTx(client, orgId, branchId);
        if (current.photos.length >= MAX_GALLERY_PHOTOS) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: `Maksimal ${MAX_GALLERY_PHOTOS} foto profil per cabang. Hapus salah satu foto lama terlebih dahulu.`,
          });
        }
        const makeCover = newPhoto.is_cover || current.photos.length === 0;
        savedPhoto = { ...newPhoto, is_cover: makeCover };
        const nextPhotos = [
          ...current.photos.map((p) => (makeCover ? { ...p, is_cover: false } : p)),
          savedPhoto,
        ];
        const saved = await this.upsertShowcaseMetaInTx(client, orgId, branchId, {
          photos: nextPhotos,
        });
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: 'BRANCH_GALLERY_PHOTO_ADDED',
          resourceType: 'BranchPublicProfile',
          resourceId: branchId,
          outcome: 'SUCCESS',
          correlationId,
          metadata: {
            photo_id: photoId,
            category: savedPhoto.category,
            is_cover: savedPhoto.is_cover,
            exif_stripped: sanitized.stripped,
          },
        });
        return saved;
      });
    } catch (error) {
      await this.storage.deleteObject(objectKey);
      throw error;
    }

    return { photo: savedPhoto, gallery_photos: updated.photos };
  }

  async updateGalleryPhoto(
    auth: AuthContext,
    photoId: string,
    dto: UpdateBranchGalleryPhotoDto,
    correlationId: string,
  ): Promise<{ photo: BranchGalleryPhotoView; gallery_photos: BranchGalleryPhotoView[] }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    let updatedPhoto: BranchGalleryPhotoView | null = null;

    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const current = await this.getShowcaseForUpdateInTx(client, orgId, branchId);
      const target = current.photos.find((p) => p.id === photoId);
      if (!target) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Foto galeri tidak ditemukan.',
        });
      }

      const nextCategory = dto.category ? this.normalizeCategory(dto.category) : target.category;
      const nextCaption =
        dto.caption !== undefined ? dto.caption.trim() || null : target.caption;
      const setAsCover = dto.is_cover === true;
      const unsetCover = dto.is_cover === false;

      const nextPhotos = current.photos.map((p) => {
        if (p.id === photoId) {
          const next: BranchGalleryPhotoView = {
            ...p,
            category: nextCategory,
            caption: nextCaption,
            is_cover: setAsCover ? true : unsetCover ? false : p.is_cover,
          };
          updatedPhoto = next;
          return next;
        }
        return setAsCover ? { ...p, is_cover: false } : p;
      });

      if (nextPhotos.length > 0 && !nextPhotos.some((p) => p.is_cover)) {
        const fallbackIdx = nextPhotos.findIndex((p) => p.id !== photoId);
        const promoteIdx = fallbackIdx >= 0 ? fallbackIdx : 0;
        nextPhotos[promoteIdx] = { ...nextPhotos[promoteIdx]!, is_cover: true };
        if (nextPhotos[promoteIdx]!.id === photoId) {
          updatedPhoto = nextPhotos[promoteIdx]!;
        }
      }

      const saved = await this.upsertShowcaseMetaInTx(client, orgId, branchId, {
        photos: nextPhotos,
      });

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'BRANCH_GALLERY_PHOTO_UPDATED',
        resourceType: 'BranchPublicProfile',
        resourceId: branchId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          photo_id: photoId,
          category: nextCategory,
          is_cover: updatedPhoto?.is_cover ?? target.is_cover,
        },
      });
      return saved;
    });

    return { photo: updatedPhoto!, gallery_photos: updated.photos };
  }

  async deleteGalleryPhoto(
    auth: AuthContext,
    photoId: string,
    correlationId: string,
  ): Promise<{ gallery_photos: BranchGalleryPhotoView[] }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    let removedUrl: string | null = null;
    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const current = await this.getShowcaseForUpdateInTx(client, orgId, branchId);
      const removed = current.photos.find((p) => p.id === photoId) ?? null;
      if (!removed) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Foto galeri tidak ditemukan.',
        });
      }
      removedUrl = removed.url;
      const filtered = current.photos.filter((p) => p.id !== photoId);
      if (filtered.length > 0 && !filtered.some((p) => p.is_cover)) {
        filtered[0] = { ...filtered[0]!, is_cover: true };
      }
      const saved = await this.upsertShowcaseMetaInTx(client, orgId, branchId, {
        photos: filtered,
      });
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'BRANCH_GALLERY_PHOTO_REMOVED',
        resourceType: 'BranchPublicProfile',
        resourceId: branchId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { photo_id: photoId },
      });
      return saved;
    });

    if (removedUrl) {
      const objectKey = this.tryExtractObjectKeyFromSignedMediaUrl(removedUrl);
      if (objectKey && objectKey.startsWith(`org/${orgId}/`)) {
        await this.storage.deleteObject(objectKey);
      }
    }

    return { gallery_photos: updated.photos };
  }

  verifyPublicMediaToken(token: string): { objectKey: string; mimeType: string } {
    const dotIdx = token.lastIndexOf('.');
    if (dotIdx <= 0) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Media publik tidak valid.',
      });
    }
    const payloadB64 = token.slice(0, dotIdx);
    const sig = token.slice(dotIdx + 1);
    const expectedSig = crypto
      .createHmac('sha256', this.config.get('JWT_ACCESS_SECRET'))
      .update(`pubmedia:${payloadB64}`)
      .digest('base64url');
    if (
      sig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Tanda tangan media publik tidak valid.',
      });
    }

    let decoded: { k?: unknown; m?: unknown };
    try {
      decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
        k?: unknown;
        m?: unknown;
      };
    } catch {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Payload media publik tidak valid.',
      });
    }

    const objectKey = typeof decoded.k === 'string' ? decoded.k : '';
    const mimeType = typeof decoded.m === 'string' ? decoded.m : '';
    if (!objectKey || !mimeType || objectKey.startsWith('/') || objectKey.includes('..')) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Referensi objek media publik tidak valid.',
      });
    }
    return { objectKey, mimeType };
  }

  verifySignedPublicMediaUrl(
    url: string,
    options?: {
      expectedMimePrefixes?: string[];
      expectedObjectKeyPrefixes?: string[];
    },
  ): { mimeType: string; objectKey: string } {
    const prefix = '/api/v1/public/media/';
    if (!url.startsWith(prefix)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'URL media harus berasal dari unggahan resmi Pawsnora.',
      });
    }
    const token = url.slice(prefix.length);
    if (!token || /[\s/?#]/.test(token) || token.includes('..')) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Format token URL media tidak valid.',
      });
    }

    let verified: { objectKey: string; mimeType: string };
    try {
      verified = this.verifyPublicMediaToken(token);
    } catch {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Tanda tangan URL media tidak valid atau telah diubah.',
      });
    }

    if (options?.expectedMimePrefixes && options.expectedMimePrefixes.length > 0) {
      const mimeLower = verified.mimeType.toLowerCase();
      const matchedMime = options.expectedMimePrefixes.some((p) =>
        mimeLower.startsWith(p.toLowerCase()),
      );
      if (!matchedMime) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Tipe berkas media tidak sesuai dengan jenis lampiran yang diminta.',
        });
      }
    }

    if (options?.expectedObjectKeyPrefixes && options.expectedObjectKeyPrefixes.length > 0) {
      const matchedPrefix = options.expectedObjectKeyPrefixes.some((p) =>
        verified.objectKey.startsWith(p),
      );
      if (!matchedPrefix) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Sumber berkas media tidak diizinkan untuk konteks unggahan ini.',
        });
      }
    }

    return verified;
  }

  async openSignedPublicMediaStream(
    token: string,
    rangeHeader?: string,
  ): Promise<
    | { status: 416; totalSize: number; mimeType: string }
    | {
        status: 206;
        stream: Readable;
        mimeType: string;
        totalSize: number;
        start: number;
        end: number;
        contentLength: number;
      }
    | {
        status: 200;
        stream: Readable;
        mimeType: string;
        totalSize: number;
        contentLength: number;
      }
  > {
    const { objectKey, mimeType } = this.verifyPublicMediaToken(token);
    const meta = await this.storage.headObject(objectKey);
    if (!meta) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Media publik tidak ditemukan.',
      });
    }

    const parsedRange = parseHttpByteRange(rangeHeader, meta.contentLength);
    if (parsedRange.kind === 'unsatisfiable') {
      return {
        status: 416,
        totalSize: meta.contentLength,
        mimeType,
      };
    }

    if (parsedRange.kind === 'range') {
      const s3Range = `bytes=${parsedRange.start}-${parsedRange.end}`;
      const ranged = await this.storage.getObjectStream(objectKey, s3Range);
      if (!ranged) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Media publik tidak ditemukan.',
        });
      }
      return {
        status: 206,
        stream: ranged.stream,
        mimeType,
        totalSize: meta.contentLength,
        start: parsedRange.start,
        end: parsedRange.end,
        contentLength: parsedRange.length,
      };
    }

    const full = await this.storage.getObjectStream(objectKey);
    if (!full) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Media publik tidak ditemukan.',
      });
    }
    return {
      status: 200,
      stream: full.stream,
      mimeType,
      totalSize: meta.contentLength,
      contentLength: full.contentLength || meta.contentLength,
    };
  }

  async readSignedPublicMedia(token: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const { objectKey, mimeType } = this.verifyPublicMediaToken(token);
    const bytes = await this.storage.readFullObjectBytes(objectKey);
    if (!bytes) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Foto galeri tidak ditemukan.',
      });
    }
    return { buffer: bytes, mimeType };
  }

  async listPublicPromos(query: {
    city?: string;
    lat?: string;
    lng?: string;
    org_slug?: string;
    branch_code?: string;
    q?: string;
    limit?: string;
    page?: string;
    page_size?: string;
  }): Promise<PublicPromoVoucherView[] | EnvelopedPayload<PublicPromoVoucherView[]>> {
    const lat = query.lat ? Number(query.lat) : undefined;
    const lng = query.lng ? Number(query.lng) : undefined;
    const origin =
      lat !== undefined && lng !== undefined && Number.isFinite(lat) && Number.isFinite(lng)
        ? { lat, lng }
        : undefined;
    const cityFilter = query.city?.trim().toLowerCase();
    const orgSlugFilter = query.org_slug?.trim().toLowerCase();
    const branchCodeFilter = query.branch_code?.trim().toLowerCase();
    const searchFilter = query.q?.trim().toLowerCase();

    const isGlobalUnscoped = !orgSlugFilter && !branchCodeFilter;
    let promos: PublicPromoVoucherView[] = [];
    const cachedGlobal = isGlobalUnscoped
      ? await this.cache.getJson<PublicPromoVoucherView[]>(GLOBAL_PUBLIC_PROMOS_CACHE_KEY)
      : null;

    if (cachedGlobal) {
      promos = cachedGlobal.map((item) => ({ ...item }));
    } else {
      const rows = await this.prisma.withPublicDirectoryTransaction(async (client) => {
        const res = await client.query<Record<string, unknown>>(SELECT_PUBLIC_BRANCHES_SQL);
        return res.rows;
      });

      let branches = rows.map((r) => mapDirectoryRow(r, isGlobalUnscoped ? undefined : origin));
      if (orgSlugFilter) {
        branches = branches.filter((b) => b.org_slug.toLowerCase() === orgSlugFilter);
      }
      if (branchCodeFilter) {
        branches = branches.filter((b) => b.branch_code.toLowerCase() === branchCodeFilter);
      }

      const byOrg = new Map<string, PublicDirectoryBranchView[]>();
      for (const b of branches) {
        const list = byOrg.get(b.organization_id) ?? [];
        list.push(b);
        byOrg.set(b.organization_id, list);
      }

      for (const [orgId, orgBranches] of byOrg.entries()) {
        const vouchers = await this.prisma.withTenantTransaction(orgId, async (client) => {
          const res = await client.query<PublicPromoRow>(SELECT_PUBLIC_ACTIVE_VOUCHERS_SQL, [orgId]);
          return res.rows;
        });
        for (const v of vouchers) {
          const targetBranches = v.branch_id
            ? orgBranches.filter((b) => b.branch_id === v.branch_id)
            : orgSlugFilter && branchCodeFilter
              ? orgBranches
              : orgBranches.slice(0, 1);
          for (const b of targetBranches) {
            promos.push({
              id: `${v.id}-${b.branch_id}`,
              code: v.code,
              name: v.name,
              discount_type: v.discount_type,
              discount_value: v.discount_value,
              min_order_amount: v.min_order_amount,
              ends_at: v.ends_at.toISOString(),
              organization_id: orgId,
              org_slug: b.org_slug,
              org_name: b.org_name,
              branch_id: b.branch_id,
              branch_code: b.branch_code,
              branch_name: b.branch_name,
              city: b.city,
              business_type: b.business_type,
              distance_km: b.distance_km,
            });
          }
        }
      }

      if (isGlobalUnscoped) {
        await this.cache.setJson(
          GLOBAL_PUBLIC_PROMOS_CACHE_KEY,
          promos,
          GLOBAL_PUBLIC_PROMOS_TTL_SECONDS,
        );
      }
    }

    if (cityFilter) {
      promos = promos.filter((p) => (p.city ?? '').toLowerCase().includes(cityFilter));
    }

    if (isGlobalUnscoped && origin) {
      // Hitung jarak dari koordinat pengguna bila berasal dari cache global
      const branchRows = await this.prisma.withPublicDirectoryTransaction(async (client) => {
        const res = await client.query<Record<string, unknown>>(SELECT_PUBLIC_BRANCHES_SQL);
        return res.rows;
      });
      const distByBranchId = new Map<string, number | null>();
      for (const r of branchRows) {
        const mapped = mapDirectoryRow(r, origin);
        distByBranchId.set(mapped.branch_id, mapped.distance_km);
      }
      promos = promos.map((p) => ({
        ...p,
        distance_km: distByBranchId.get(p.branch_id) ?? p.distance_km,
      }));
    }

    if (searchFilter) {
      promos = promos.filter(
        (p) =>
          p.code.toLowerCase().includes(searchFilter) ||
          p.name.toLowerCase().includes(searchFilter) ||
          p.branch_name.toLowerCase().includes(searchFilter) ||
          (p.city ?? '').toLowerCase().includes(searchFilter),
      );
    }

    if (origin) {
      promos.sort((a, b) => (a.distance_km ?? 99999) - (b.distance_km ?? 99999));
    }

    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 12,
      maxPageSize: 50,
    });
    if (pag.requested) {
      const { slice, pagination } = paginateArray(promos, pag.page, pag.pageSize);
      return envelopedPaginated(slice, pagination.page, pagination.page_size, pagination.total);
    }

    const legacyLimit = query.limit ? Math.max(1, Math.min(50, Number(query.limit) || 24)) : 24;
    return promos.slice(0, legacyLimit);
  }

  async listBranchPublicPromosInTx(
    client: PoolClient,
    profile: PublicDirectoryBranchView,
  ): Promise<PublicPromoVoucherView[]> {
    const res = await client.query<PublicPromoRow>(SELECT_PUBLIC_ACTIVE_VOUCHERS_SQL, [
      profile.organization_id,
    ]);
    return res.rows
      .filter((v) => !v.branch_id || v.branch_id === profile.branch_id)
      .map((v) => ({
        id: v.id,
        code: v.code,
        name: v.name,
        discount_type: v.discount_type,
        discount_value: v.discount_value,
        min_order_amount: v.min_order_amount,
        ends_at: v.ends_at.toISOString(),
        organization_id: profile.organization_id,
        org_slug: profile.org_slug,
        org_name: profile.org_name,
        branch_id: profile.branch_id,
        branch_code: profile.branch_code,
        branch_name: profile.branch_name,
        city: profile.city,
        business_type: profile.business_type,
        distance_km: profile.distance_km,
      }));
  }

  async getSeoIndex(): Promise<PublicSeoIndexView> {
    const rows = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const res = await client.query<Record<string, unknown>>(SELECT_PUBLIC_BRANCHES_SQL);
      return res.rows;
    });
    const branches = rows.map((r) => ({
      org_slug: String(r.org_slug),
      branch_code: String(r.branch_code),
      city: r.city ? String(r.city) : null,
      business_type: String(r.business_type),
      updated_at: r.updated_at
        ? new Date(String(r.updated_at)).toISOString()
        : new Date().toISOString(),
    }));
    const cities = [
      ...new Set(branches.map((b) => b.city?.trim()).filter((c): c is string => Boolean(c))),
    ].sort();
    return { branches, cities };
  }

  async uploadSanitizedImageForPublicMedia(params: {
    orgId: string;
    folder: string;
    dataUrl: string;
  }): Promise<{ assetId: string; objectKey: string; signedUrl: string; mimeType: string }> {
    const match = /^data:([^;]+);base64,(.+)$/.exec(params.dataUrl.trim());
    const rawBase64 = match ? match[2]! : params.dataUrl.trim();
    const buffer = Buffer.from(rawBase64, 'base64');

    if (buffer.length === 0 || buffer.length > MAX_PHOTO_BYTES) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Ukuran gambar tidak valid (maksimal 5 MB).',
      });
    }

    const detected = detectMimeFromMagicBytes(buffer.subarray(0, 64));
    if (!detected || !['image/jpeg', 'image/png', 'image/webp'].includes(detected)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Format gambar harus JPG, PNG, atau WebP yang valid.',
      });
    }

    const scanRes = await this.clamav.scanBuffer(buffer);
    if (!scanRes.clean) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Gambar ditolak karena terdeteksi potensi ancaman keamanan oleh antivirus.',
      });
    }

    const sanitized =
      detected === 'image/jpeg' || detected === 'image/png'
        ? stripImageMetadata(buffer, detected)
        : { buffer, stripped: false };

    const ext = detected === 'image/png' ? 'png' : detected === 'image/webp' ? 'webp' : 'jpg';
    const assetId = crypto.randomUUID();
    const objectKey = this.storage.buildTenantObjectKey(params.orgId, params.folder, assetId, ext);

    await this.storage.putObjectBuffer({
      objectKey,
      body: sanitized.buffer,
      contentType: detected,
    });

    const signedUrl = `/api/v1/public/media/${this.signPublicMediaToken(objectKey, detected)}`;
    return { assetId, objectKey, signedUrl, mimeType: detected };
  }

  /**
   * Unggah gambar publik lintas-konteks (artikel /guides, momen komunitas, komentar, foto profil anabul)
   * dengan validasi magic bytes, pemindaian ClamAV, penghapusan EXIF, dan tanda tangan HMAC.
   */
  async uploadGlobalPublicImage(params: {
    ownerUserId: string;
    folder: 'guide-media' | 'community-photos' | 'community-comments' | 'portal-pets';
    dataUrl: string;
  }): Promise<{ assetId: string; objectKey: string; signedUrl: string; mimeType: string; sizeBytes: number }> {
    const match = /^data:([^;]+);base64,(.+)$/.exec(params.dataUrl.trim());
    const rawBase64 = match ? match[2]! : params.dataUrl.trim();
    const buffer = Buffer.from(rawBase64, 'base64');

    if (buffer.length === 0 || buffer.length > MAX_PHOTO_BYTES) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Ukuran gambar tidak valid (maksimal 5 MB).',
      });
    }

    const detected = detectMimeFromMagicBytes(buffer.subarray(0, 64));
    if (!detected || !['image/jpeg', 'image/png', 'image/webp'].includes(detected)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Format gambar harus JPG, PNG, atau WebP yang valid.',
      });
    }

    const scanRes = await this.clamav.scanBuffer(buffer);
    if (!scanRes.clean) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Gambar ditolak karena terdeteksi potensi ancaman keamanan oleh antivirus.',
      });
    }

    const sanitized =
      detected === 'image/jpeg' || detected === 'image/png'
        ? stripImageMetadata(buffer, detected)
        : { buffer, stripped: false };

    const ext = detected === 'image/png' ? 'png' : detected === 'image/webp' ? 'webp' : 'jpg';
    const assetId = crypto.randomUUID();
    const safeOwner = params.ownerUserId.replace(/[^a-zA-Z0-9-]/g, '');
    const objectKey =
      params.folder === 'portal-pets'
        ? `portal-pets/${safeOwner}/${assetId}.${ext}`
        : `public/${params.folder}/${safeOwner}/${assetId}.${ext}`;

    await this.storage.putObjectBuffer({
      objectKey,
      body: sanitized.buffer,
      contentType: detected,
    });

    const signedUrl = `/api/v1/public/media/${this.signPublicMediaToken(objectKey, detected)}`;
    return {
      assetId,
      objectKey,
      signedUrl,
      mimeType: detected,
      sizeBytes: sanitized.buffer.length,
    };
  }

  /**
   * Unggah video pendek publik (< 30 detik, MP4/WebM, maks 20 MB) untuk media sosial komunitas.
   */
  async uploadGlobalPublicVideo(params: {
    ownerUserId: string;
    buffer: Buffer;
    declaredMimeType?: string;
    durationSeconds?: number;
  }): Promise<{
    assetId: string;
    objectKey: string;
    signedUrl: string;
    mimeType: string;
    sizeBytes: number;
    durationSeconds: number;
  }> {
    const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
    if (params.buffer.length === 0 || params.buffer.length > MAX_VIDEO_BYTES) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Ukuran video harus lebih dari 0 dan maksimal 20 MB.',
      });
    }

    const inspected = validateAndInspectVideoBuffer(params.buffer);
    if (!inspected) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message:
          'Format video tidak valid. Unggah berkas MP4 (ISO BMFF) atau WebM yang sah.',
      });
    }

    const validatedDuration = resolveValidatedVideoDurationSeconds(
      inspected.durationSeconds,
      params.durationSeconds,
    );

    const scanRes = await this.clamav.scanBuffer(params.buffer);
    if (!scanRes.clean) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Video ditolak karena terdeteksi potensi ancaman keamanan oleh antivirus.',
      });
    }

    const mimeType = inspected.mimeType;
    const ext = inspected.format;
    const assetId = crypto.randomUUID();
    const safeOwner = params.ownerUserId.replace(/[^a-zA-Z0-9-]/g, '');
    const objectKey = `public/community-videos/${safeOwner}/${assetId}.${ext}`;

    await this.storage.putObjectBuffer({
      objectKey,
      body: params.buffer,
      contentType: mimeType,
    });

    const signedUrl = `/api/v1/public/media/${this.signPublicMediaToken(objectKey, mimeType)}`;
    return {
      assetId,
      objectKey,
      signedUrl,
      mimeType,
      sizeBytes: params.buffer.length,
      durationSeconds: validatedDuration,
    };
  }

  private signPublicMediaToken(objectKey: string, mimeType: string): string {
    const payloadB64 = Buffer.from(JSON.stringify({ k: objectKey, m: mimeType })).toString(
      'base64url',
    );
    const sig = crypto
      .createHmac('sha256', this.config.get('JWT_ACCESS_SECRET'))
      .update(`pubmedia:${payloadB64}`)
      .digest('base64url');
    return `${payloadB64}.${sig}`;
  }

  tryExtractObjectKeyFromSignedMediaUrl(url: string): string | null {
    const prefix = '/api/v1/public/media/';
    if (!url.startsWith(prefix)) return null;
    const token = url.slice(prefix.length);
    const dotIdx = token.lastIndexOf('.');
    if (dotIdx <= 0) return null;
    try {
      const decoded = JSON.parse(
        Buffer.from(token.slice(0, dotIdx), 'base64url').toString('utf8'),
      ) as { k?: string };
      return typeof decoded.k === 'string' && decoded.k.length > 0 ? decoded.k : null;
    } catch {
      return null;
    }
  }

  private normalizeCategory(value: unknown): BranchGalleryCategory {
    const str = String(value ?? '').toUpperCase();
    if (
      str === 'EXTERIOR' ||
      str === 'INTERIOR' ||
      str === 'GROOMING' ||
      str === 'HOTEL' ||
      str === 'CLINIC' ||
      str === 'PRODUCTS' ||
      str === 'TEAM'
    ) {
      return str;
    }
    return 'INTERIOR';
  }

  private sanitizeUrl(url: string | null | undefined): string | null {
    const trimmed = url?.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
      return trimmed;
    }
    return null;
  }
}
