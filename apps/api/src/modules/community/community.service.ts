import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  parsePaginationQuery,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../queue/redis.service';
import { AuditService } from '../audit/audit.service';
import { BranchShowcaseService } from '../ecommerce/branch-showcase.service';
import { SocialNotificationsService } from '../notifications/social-notifications.service';
import {
  assertCleanCommunityText,
  COMMUNITY_REACTIONS,
  COMMUNITY_STICKERS,
  extractHashtags,
  extractMentions,
  isValidCustomHandle,
  resolveValidatedVideoDurationSeconds,
  validateAndInspectVideoBuffer,
  VALID_STICKER_ID_SET,
  type CommunityCategory,
  type CommunityReactionType,
} from './community.constants';
import type {
  CreateCommunityCommentDto,
  CreateCommunityPostDto,
  FollowCommunityTargetDto,
  ReactCommunityPostDto,
  ReportCommunityContentDto,
  ResolveCommunityReportDto,
  UpdateCommunityCommentDto,
  UpdateCommunityPostDto,
  UpdateMyCommunityProfileDto,
  UploadCommunityImageDto,
  VoteCommunityPollDto,
} from './community.dto';
import { CommunityIdentityService } from './community.identity.service';
import type {
  CommunityCommentView,
  CommunityPetTag,
  CommunityPollView,
  CommunityPostMediaView,
  CommunityPostSummaryForRepost,
  CommunityPostView,
  CommunityProfileView,
  CommunityStructuredMeta,
} from './community.types';

interface PostDbRow {
  id: string;
  author_user_id: string;
  author_identity: 'PERSONAL' | 'BUSINESS';
  author_organization_id: string | null;
  author_branch_id: string | null;
  author_name_snapshot: string;
  author_handle_snapshot: string;
  author_role_snapshot: string | null;
  author_avatar_url: string | null;
  author_org_name_snapshot: string | null;
  author_org_slug_snapshot: string | null;
  author_branch_name_snapshot: string | null;
  author_branch_code_snapshot: string | null;
  author_branch_city_snapshot: string | null;
  is_verified_vet: boolean;
  is_verified_business: boolean;
  category: CommunityCategory;
  content: string;
  city_label: string | null;
  tagged_branch_id: string | null;
  tagged_branch_name: string | null;
  tagged_branch_href: string | null;
  pet_tag_json: unknown;
  structured_meta_json: unknown;
  case_status: 'MASIH_HILANG' | 'SUDAH_KETEMU' | 'TERSEDIA' | 'SUDAH_DIADOPSI' | null;
  is_sensitive_medical: boolean;
  comments_policy: 'EVERYONE' | 'DISABLED';
  is_pinned: boolean;
  repost_of_post_id: string | null;
  visibility_status: string;
  reactions_count: number;
  comments_count: number;
  reposts_count: number;
  bookmarks_count: number;
  created_at: Date;
  updated_at: Date;
}

interface CommentDbRow {
  id: string;
  post_id: string;
  parent_comment_id: string | null;
  reply_to_user_id: string | null;
  reply_to_handle_snapshot: string | null;
  author_user_id: string;
  author_identity: 'PERSONAL' | 'BUSINESS';
  author_organization_id: string | null;
  author_branch_id: string | null;
  author_name_snapshot: string;
  author_handle_snapshot: string;
  author_role_snapshot: string | null;
  author_org_name_snapshot: string | null;
  author_branch_name_snapshot: string | null;
  author_org_slug_snapshot: string | null;
  author_branch_code_snapshot: string | null;
  is_vet_answer: boolean;
  is_pinned: boolean;
  content: string;
  sticker_id: string | null;
  photo_url: string | null;
  likes_count: number;
  created_at: Date;
  updated_at: Date;
}

const POST_SELECT_COLS = `
  p.id, p.author_user_id, p.author_identity, p.author_organization_id, p.author_branch_id,
  p.author_name_snapshot, p.author_handle_snapshot, p.author_role_snapshot, p.author_avatar_url,
  p.author_org_name_snapshot, p.author_org_slug_snapshot, p.author_branch_name_snapshot,
  p.author_branch_code_snapshot, p.author_branch_city_snapshot,
  p.is_verified_vet, p.is_verified_business, p.category, p.content, p.city_label,
  p.tagged_branch_id, p.tagged_branch_name, p.tagged_branch_href,
  p.pet_tag_json, p.structured_meta_json, p.case_status,
  p.is_sensitive_medical, p.comments_policy, p.is_pinned, p.repost_of_post_id,
  p.visibility_status, p.reactions_count, p.comments_count, p.reposts_count, p.bookmarks_count,
  p.created_at, p.updated_at
`;

@Injectable()
export class CommunityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: CommunityIdentityService,
    private readonly showcase: BranchShowcaseService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    private readonly socialNotifications: SocialNotificationsService,
  ) {}

  getStickersCatalog() {
    return COMMUNITY_STICKERS;
  }

  private async assertUserRateLimit(
    keyPrefix: string,
    userId: string,
    limit: number,
    windowSeconds: number,
    message: string,
  ): Promise<void> {
    const redisKey = `rl:user:${keyPrefix}:${userId}`;
    try {
      const count = await this.redis.cacheClient.incr(redisKey);
      if (count === 1) {
        await this.redis.cacheClient.expire(redisKey, windowSeconds);
      }
      if (count > limit) {
        throw new DomainException({
          status: HttpStatus.TOO_MANY_REQUESTS,
          code: 'RATE_LIMITED',
          message,
        });
      }
    } catch (err) {
      if (err instanceof DomainException) {
        throw err;
      }
      // Fail-open bila Redis cache sementara tidak terjangkau
    }
  }

  // ==================== MEDIA UPLOADS ====================

  async uploadCommunityImage(auth: AuthContext, dto: UploadCommunityImageDto) {
    await this.identity.assertVerifiedUserAndEnsureHandle(auth.userId);
    await this.assertUserRateLimit(
      'community-upload-image',
      auth.userId,
      30,
      600,
      'Terlalu banyak unggahan gambar dalam 10 menit terakhir. Mohon tunggu sebentar.',
    );
    const folder = dto.purpose === 'COMMENT' ? 'community-comments' : 'community-photos';
    const uploaded = await this.showcase.uploadGlobalPublicImage({
      ownerUserId: auth.userId,
      folder,
      dataUrl: dto.data_url,
    });
    return {
      asset_id: uploaded.assetId,
      media_type: 'IMAGE' as const,
      url: uploaded.signedUrl,
      mime_type: uploaded.mimeType,
      size_bytes: uploaded.sizeBytes,
    };
  }

  async uploadCommunityVideo(
    auth: AuthContext,
    buffer: Buffer,
    declaredDurationSeconds?: number,
    declaredMimeType?: string,
  ) {
    await this.identity.assertVerifiedUserAndEnsureHandle(auth.userId);
    await this.assertUserRateLimit(
      'community-upload-video',
      auth.userId,
      10,
      600,
      'Terlalu banyak unggahan video dalam 10 menit terakhir. Mohon tunggu sebentar.',
    );

    const inspected = validateAndInspectVideoBuffer(buffer);
    if (!inspected) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message: 'Format video tidak valid. Unggah berkas MP4 (ISO BMFF) atau WebM yang sah.',
      });
    }

    const effectiveDuration = resolveValidatedVideoDurationSeconds(
      inspected.durationSeconds,
      declaredDurationSeconds,
    );

    const uploaded = await this.showcase.uploadGlobalPublicVideo({
      ownerUserId: auth.userId,
      buffer,
      declaredMimeType,
      durationSeconds: effectiveDuration,
    });

    return {
      asset_id: uploaded.assetId,
      media_type: 'VIDEO' as const,
      url: uploaded.signedUrl,
      mime_type: uploaded.mimeType,
      size_bytes: uploaded.sizeBytes,
      duration_seconds: uploaded.durationSeconds,
    };
  }

  // ==================== PUBLIC FEED & DISCOVERY ====================

  async listFeed(
    viewerUserId: string | null,
    query: {
      feed?: string;
      category?: string;
      tag?: string;
      city?: string;
      q?: string;
      author_handle?: string;
      pet_id?: string;
      page?: string;
      page_size?: string;
    } = {},
  ): Promise<EnvelopedPayload<CommunityPostView[]>> {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 30,
    });

    const feedMode = (query.feed ?? 'for_you').trim().toLowerCase();
    let categoryFilter = query.category?.trim().toUpperCase() || null;
    if (feedMode === 'vet_qa') categoryFilter = 'TANYA_DOKTER';
    else if (feedMode === 'lost_found') categoryFilter = 'HEWAN_HILANG';
    else if (feedMode === 'adoption') categoryFilter = 'ADOPSI';

    const tagFilter = query.tag?.trim().replace(/^#/, '').toLowerCase() || null;
    const cityFilter = query.city?.trim() || null;
    const search = query.q?.trim() || null;
    const authorHandle = query.author_handle?.trim().replace(/^@/, '').toLowerCase() || null;
    const petId = query.pet_id?.trim() || null;
    const followingOnly = feedMode === 'following';
    const bookmarksOnly = feedMode === 'bookmarks';
    if ((followingOnly || bookmarksOnly) && !viewerUserId) {
      return envelopedPaginated([], 1, pag.pageSize, 0);
    }

    // Resolusi author_handle lewat community_handle_registry (anti-campur & tahan ganti handle)
    let authorFilterKind: 'USER' | 'BRANCH' | null = null;
    let authorFilterId: string | null = null;
    if (authorHandle) {
      const resolved = await this.resolveAuthorHandleOwner(authorHandle);
      if (!resolved) {
        return envelopedPaginated([], 1, pag.pageSize, 0);
      }
      authorFilterKind = resolved.kind;
      authorFilterId = resolved.id;
    }

    const whereClause = `
      WHERE p.visibility_status = 'ACTIVE'
        AND ($1::text IS NULL OR p.category = $1::text)
        AND ($2::text IS NULL OR EXISTS (
          SELECT 1 FROM community_post_hashtags h WHERE h.post_id = p.id AND h.tag = $2::text
        ))
        AND ($3::text IS NULL OR COALESCE(p.city_label, p.author_branch_city_snapshot, '') ILIKE '%' || $3::text || '%')
        AND ($4::text IS NULL OR p.content ILIKE '%' || $4::text || '%' OR p.author_name_snapshot ILIKE '%' || $4::text || '%' OR p.author_handle_snapshot ILIKE '%' || $4::text || '%')
        AND (
          $5::text IS NULL
          OR ($5::text = 'USER' AND p.author_user_id = $6::uuid AND p.author_identity = 'PERSONAL')
          OR ($5::text = 'BRANCH' AND p.author_branch_id = $6::uuid AND p.author_identity = 'BUSINESS')
        )
        AND ($7::text IS NULL OR p.pet_tag_json->>'pet_id' = $7::text)
        AND (
          $8::uuid IS NULL
          OR (
            NOT EXISTS (
              SELECT 1 FROM community_blocks b
              WHERE (b.blocker_user_id = $8::uuid AND b.blocked_user_id = p.author_user_id)
                 OR (b.blocker_user_id = p.author_user_id AND b.blocked_user_id = $8::uuid)
            )
          )
        )
        AND (
          $9::boolean = false
          OR EXISTS (
            SELECT 1 FROM community_follows f
            WHERE f.follower_user_id = $8::uuid
              AND (
                (f.target_user_id = p.author_user_id AND p.author_identity = 'PERSONAL')
                OR (f.target_branch_id = p.author_branch_id AND p.author_identity = 'BUSINESS')
              )
          )
        )
        AND (
          $10::boolean = false
          OR EXISTS (
            SELECT 1 FROM community_bookmarks bm
            WHERE bm.user_id = $8::uuid AND bm.post_id = p.id
          )
        )
    `;

    const baseParams = [
      categoryFilter,
      tagFilter,
      cityFilter,
      search,
      authorFilterKind,
      authorFilterId,
      petId,
      viewerUserId,
      followingOnly,
      bookmarksOnly,
    ];

    const countRes = await this.prisma.queryGlobal<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM community_posts p ${whereClause}`,
      baseParams,
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
    const safePage = Math.min(pag.page, totalPages);

    const orderBy = authorHandle
      ? 'ORDER BY p.is_pinned DESC, p.created_at DESC'
      : 'ORDER BY p.created_at DESC';

    const rowsRes = await this.prisma.queryGlobal<PostDbRow>(
      `SELECT ${POST_SELECT_COLS}
       FROM community_posts p
       ${whereClause}
       ${orderBy}
       LIMIT $11 OFFSET $12`,
      [...baseParams, pag.pageSize, (safePage - 1) * pag.pageSize],
    );

    const enriched = await this.hydratePosts(rowsRes.rows, viewerUserId);
    return envelopedPaginated(enriched, safePage, pag.pageSize, total);
  }

  async getPostById(postId: string, viewerUserId: string | null): Promise<CommunityPostView> {
    const res = await this.prisma.queryGlobal<PostDbRow>(
      `SELECT ${POST_SELECT_COLS}
       FROM community_posts p
       WHERE p.id = $1::uuid AND p.visibility_status = 'ACTIVE'
       LIMIT 1`,
      [postId],
    );
    const row = res.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Postingan komunitas tidak ditemukan.',
      });
    }
    if (viewerUserId && (await this.isBlockedBetween(viewerUserId, row.author_user_id))) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Postingan komunitas tidak tersedia.',
      });
    }
    const [view] = await this.hydratePosts([row], viewerUserId);
    return view!;
  }

  async listTrendingHashtags() {
    const res = await this.prisma.queryGlobal<{ tag: string; posts_count: number }>(
      `SELECT h.tag, COUNT(*)::int AS posts_count
       FROM community_post_hashtags h
       JOIN community_posts p ON p.id = h.post_id
       WHERE p.visibility_status = 'ACTIVE'
         AND h.created_at >= NOW() - INTERVAL '30 days'
       GROUP BY h.tag
       ORDER BY posts_count DESC, MAX(h.created_at) DESC
       LIMIT 12`,
    );
    return res.rows;
  }

  async searchMentions(q?: string) {
    const search = q?.trim().replace(/^@/, '') || '';
    const userRes = await this.prisma.queryGlobal<{
      id: string;
      handle: string;
      display_name: string;
      kind: string;
    }>(
      `SELECT id, community_handle AS handle, full_name AS display_name, 'USER' AS kind
       FROM users
       WHERE is_active = true
         AND community_handle IS NOT NULL
         AND ($1::text = '' OR community_handle ILIKE $1 || '%' OR full_name ILIKE '%' || $1 || '%')
       ORDER BY community_handle ASC
       LIMIT 8`,
      [search],
    );

    const branchRes = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const r = await client.query<{
        id: string;
        handle: string;
        display_name: string;
        kind: string;
      }>(
        `SELECT bpp.branch_id AS id,
                bpp.community_handle AS handle,
                (bpp.org_name || ' — ' || bpp.branch_name) AS display_name,
                'BRANCH' AS kind
         FROM branch_public_profiles bpp
         JOIN organizations o ON o.id = bpp.organization_id
         WHERE bpp.is_listed = true
           AND o.status = 'ACTIVE'
           AND o.deleted_at IS NULL
           AND bpp.community_handle IS NOT NULL
           AND ($1::text = '' OR bpp.community_handle ILIKE $1 || '%' OR bpp.branch_name ILIKE '%' || $1 || '%' OR bpp.org_name ILIKE '%' || $1 || '%')
         ORDER BY bpp.community_handle ASC
         LIMIT 5`,
        [search],
      );
      return r.rows;
    });

    return [...branchRes, ...userRes.rows].slice(0, 10);
  }

  // ==================== CREATE / UPDATE / DELETE POST ====================

  async createPost(
    auth: AuthContext,
    dto: CreateCommunityPostDto,
    correlationId?: string,
  ): Promise<CommunityPostView> {
    const recentCount = await this.prisma.queryGlobal<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM community_posts
       WHERE author_user_id = $1::uuid AND created_at >= NOW() - INTERVAL '1 hour'`,
      [auth.userId],
    );
    if (Number(recentCount.rows[0]?.cnt ?? 0) >= 12) {
      throw new DomainException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: 'RATE_LIMITED',
        message: 'Terlalu banyak postingan dalam 1 jam terakhir. Mohon tunggu sebentar.',
      });
    }

    const author = await this.identity.resolveAuthorSnapshot({
      userId: auth.userId,
      identity: dto.author_identity,
      organizationId: dto.organization_id,
      branchId: dto.branch_id,
    });

    const content = (dto.content ?? '').trim();
    assertCleanCommunityText(content, 'Isi postingan');

    const mediaList = dto.media ?? [];
    if (mediaList.length > 6) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Maksimal 6 media (foto/video) per postingan.',
      });
    }
    const videoItems = mediaList.filter((m) => m.media_type === 'VIDEO');
    if (videoItems.length > 1) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Maksimal 1 video pendek (< 30 detik) per postingan.',
      });
    }
    const verifiedMediaList = mediaList.map((m) => {
      if (m.media_type === 'VIDEO') {
        const verified = this.showcase.verifySignedPublicMediaUrl(m.url, {
          expectedMimePrefixes: ['video/'],
          expectedObjectKeyPrefixes: ['public/community-videos/'],
        });
        if (
          m.duration_seconds !== undefined &&
          (!Number.isFinite(m.duration_seconds) ||
            m.duration_seconds <= 0 ||
            m.duration_seconds > 30)
        ) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Durasi video pendek harus lebih dari 0 dan maksimal 30 detik.',
          });
        }
        return {
          ...m,
          verifiedMimeType: verified.mimeType,
        };
      }

      const verified = this.showcase.verifySignedPublicMediaUrl(m.url, {
        expectedMimePrefixes: ['image/'],
        expectedObjectKeyPrefixes: [
          'public/community-photos/',
          'public/community-comments/',
          'public/guide-media/',
        ],
      });
      return {
        ...m,
        duration_seconds: undefined,
        verifiedMimeType: verified.mimeType,
      };
    });

    if (!content && verifiedMediaList.length === 0 && !dto.poll && !dto.repost_of_post_id) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Tulis cerita, unggah foto/video, buat polling, atau kutip postingan terlebih dahulu.',
      });
    }

    // Validasi polling secara menyeluruh SEBELUM mulai menulis ke database (anti orphan post)
    let validatedPoll: {
      question: string;
      options: string[];
      durationDays: number;
    } | null = null;
    if (dto.poll) {
      const cleanQuestion = dto.poll.question.trim();
      if (cleanQuestion.length < 4) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Pertanyaan polling minimal 4 karakter.',
        });
      }
      assertCleanCommunityText(cleanQuestion, 'Pertanyaan polling');

      const trimmedOptions = dto.poll.options.map((o) => o.trim()).filter(Boolean);
      if (trimmedOptions.length < 2 || trimmedOptions.length > 4) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Polling wajib memiliki 2 hingga 4 pilihan yang tidak kosong.',
        });
      }
      const seenOptions = new Set<string>();
      for (const opt of trimmedOptions) {
        if (opt.length > 120) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Setiap opsi polling maksimal 120 karakter.',
          });
        }
        const key = opt.toLowerCase();
        if (seenOptions.has(key)) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Opsi polling tidak boleh duplikat.',
          });
        }
        seenOptions.add(key);
        assertCleanCommunityText(opt, 'Opsi polling');
      }

      const days = dto.poll.duration_days ?? 3;
      if (!Number.isInteger(days) || days < 1 || days > 7) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Durasi polling harus antara 1 hingga 7 hari.',
        });
      }
      validatedPoll = {
        question: cleanQuestion,
        options: trimmedOptions,
        durationDays: days,
      };
    }

    let repostTarget: { id: string; author_user_id: string } | null = null;
    if (dto.repost_of_post_id) {
      const rp = await this.prisma.queryGlobal<{ id: string; author_user_id: string }>(
        `SELECT id, author_user_id FROM community_posts WHERE id = $1::uuid AND visibility_status = 'ACTIVE' LIMIT 1`,
        [dto.repost_of_post_id],
      );
      if (!rp.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Postingan yang ingin di-repost tidak ditemukan.',
        });
      }
      if (await this.isBlockedBetween(auth.userId, rp.rows[0].author_user_id)) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Anda tidak dapat membagikan ulang postingan ini.',
        });
      }
      repostTarget = rp.rows[0];
    }

    const category = dto.category ?? 'MOMEN_LUCU';
    let caseStatus: string | null = null;
    if (category === 'HEWAN_HILANG') caseStatus = 'MASIH_HILANG';
    else if (category === 'ADOPSI') caseStatus = 'TERSEDIA';

    let taggedBranch: { id: string; name: string; href: string } | null = null;
    if (dto.tagged_branch_id) {
      taggedBranch = await this.identity.resolveListedBranchTag(dto.tagged_branch_id);
    }

    let petTag: CommunityPetTag | null = null;
    if (dto.pet_tag) {
      let validatedPetId: string | null = dto.pet_tag.pet_id ?? null;
      if (validatedPetId) {
        const canLinkPet = await this.identity.canUserLinkPetId(auth, validatedPetId);
        if (!canLinkPet) {
          validatedPetId = null;
        }
      }
      let validatedPetPhotoUrl: string | null = null;
      if (dto.pet_tag.photo_url?.trim()) {
        const trimmedUrl = dto.pet_tag.photo_url.trim();
        this.showcase.verifySignedPublicMediaUrl(trimmedUrl, {
          expectedMimePrefixes: ['image/'],
        });
        validatedPetPhotoUrl = trimmedUrl;
      }
      petTag = {
        pet_id: validatedPetId,
        name: dto.pet_tag.name.trim(),
        species: dto.pet_tag.species.trim(),
        breed: dto.pet_tag.breed?.trim() || null,
        age_label: dto.pet_tag.age_label?.trim() || null,
        photo_url: validatedPetPhotoUrl,
      };
    }

    const structuredMeta: CommunityStructuredMeta | null = dto.structured_meta
      ? {
          last_seen_area: dto.structured_meta.last_seen_area?.trim() || null,
          last_seen_date: dto.structured_meta.last_seen_date?.trim() || null,
          pet_traits: dto.structured_meta.pet_traits?.trim() || null,
          contact_note: dto.structured_meta.contact_note?.trim() || null,
          adoption_age: dto.structured_meta.adoption_age?.trim() || null,
          adoption_gender: dto.structured_meta.adoption_gender?.trim() || null,
          adoption_sterilized: dto.structured_meta.adoption_sterilized ?? null,
          adoption_vaccinated: dto.structured_meta.adoption_vaccinated ?? null,
        }
      : null;

    const hashtags = extractHashtags(content);

    const post = await this.prisma.withGlobalTransaction(async (client) => {
      const insertRes = await client.query<PostDbRow>(
        `INSERT INTO community_posts (
           id, author_user_id, author_identity, author_organization_id, author_branch_id,
           author_name_snapshot, author_handle_snapshot, author_role_snapshot, author_avatar_url,
           author_org_name_snapshot, author_org_slug_snapshot, author_branch_name_snapshot,
           author_branch_code_snapshot, author_branch_city_snapshot,
           is_verified_vet, is_verified_business, category, content, city_label,
           tagged_branch_id, tagged_branch_name, tagged_branch_href,
           pet_tag_json, structured_meta_json, case_status,
           is_sensitive_medical, comments_policy, repost_of_post_id,
           created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1::uuid, $2, $3::uuid, $4::uuid,
           $5, $6, $7, $8,
           $9, $10, $11, $12, $13,
           $14, $15, $16, $17, $18,
           $19::uuid, $20, $21,
           $22::jsonb, $23::jsonb, $24,
           $25, $26, $27::uuid,
           NOW(), NOW()
         )
         RETURNING ${POST_SELECT_COLS.replace(/\bp\./g, '')}`,
        [
          author.userId,
          author.identity,
          author.organizationId,
          author.branchId,
          author.authorName,
          author.authorHandle,
          author.authorRole,
          author.authorAvatarUrl,
          author.orgName,
          author.orgSlug,
          author.branchName,
          author.branchCode,
          author.branchCity,
          author.isVerifiedVet,
          author.isVerifiedBusiness,
          category,
          content,
          dto.city_label?.trim() || author.branchCity || null,
          taggedBranch?.id ?? null,
          taggedBranch?.name ?? null,
          taggedBranch?.href ?? null,
          petTag ? JSON.stringify(petTag) : null,
          structuredMeta ? JSON.stringify(structuredMeta) : null,
          caseStatus,
          Boolean(dto.is_sensitive_medical),
          dto.comments_policy ?? 'EVERYONE',
          repostTarget?.id ?? null,
        ],
      );

      const created = insertRes.rows[0]!;

      for (let i = 0; i < verifiedMediaList.length; i++) {
        const m = verifiedMediaList[i]!;
        await client.query(
          `INSERT INTO community_post_media (id, post_id, media_type, url, mime_type, alt_text, duration_seconds, sort_order)
           VALUES (gen_random_uuid(), $1::uuid, $2, $3, $4, $5, $6, $7)`,
          [
            created.id,
            m.media_type,
            m.url,
            m.verifiedMimeType,
            m.alt_text?.trim() || null,
            m.duration_seconds ?? null,
            i,
          ],
        );
      }

      for (const tag of hashtags) {
        await client.query(
          `INSERT INTO community_post_hashtags (post_id, tag) VALUES ($1::uuid, $2) ON CONFLICT DO NOTHING`,
          [created.id, tag],
        );
      }

      if (validatedPoll) {
        const pollRes = await client.query<{ id: string }>(
          `INSERT INTO community_polls (id, post_id, question, ends_at)
           VALUES (gen_random_uuid(), $1::uuid, $2, NOW() + ($3::int || ' days')::interval)
           RETURNING id`,
          [created.id, validatedPoll.question, validatedPoll.durationDays],
        );
        const pollId = pollRes.rows[0]!.id;
        for (let i = 0; i < validatedPoll.options.length; i++) {
          await client.query(
            `INSERT INTO community_poll_options (id, poll_id, label, sort_order)
             VALUES (gen_random_uuid(), $1::uuid, $2, $3)`,
            [pollId, validatedPoll.options[i]!, i],
          );
        }
      }

      if (repostTarget) {
        await client.query(
          `UPDATE community_posts
           SET reposts_count = (SELECT COUNT(*)::int FROM community_posts WHERE repost_of_post_id = $1::uuid AND visibility_status = 'ACTIVE')
           WHERE id = $1::uuid`,
          [repostTarget.id],
        );
      }

      return created;
    });

    if (repostTarget && repostTarget.author_user_id !== auth.userId) {
      await this.socialNotifications.notifyUser({
        recipientUserId: repostTarget.author_user_id,
        actorUserId: auth.userId,
        actorName: author.authorName,
        actorHandle: author.authorHandle,
        type: 'REPOST',
        postId: post.id,
        targetHref: `/community/post/${post.id}`,
        excerpt: content.slice(0, 120) || 'Membagikan ulang postingan Anda',
      });
    }

    // Notify @mentioned users & official branches
    const mentionedUserIds = await this.dispatchMentionNotifications({
      handles: extractMentions(content),
      actorUserId: auth.userId,
      actorName: author.authorName,
      actorHandle: author.authorHandle,
      postId: post.id,
      excerpt: content.slice(0, 140),
    });

    // Fan-out to followers (NEW_POST) & same-city opt-in Lost Pet Alerts (LOST_PET_ALERT)
    await this.socialNotifications.dispatchNewPostNotifications({
      postId: post.id,
      category,
      content,
      cityLabel: post.city_label,
      authorUserId: auth.userId,
      authorIdentity: author.identity,
      authorBranchId: author.branchId,
      authorName: author.authorName,
      authorHandle: author.authorHandle,
      mentionedUserIds,
    });

    await this.audit.recordBestEffort({
      organizationId: author.organizationId ?? undefined,
      branchId: author.branchId ?? undefined,
      actorUserId: auth.userId,
      actorType: auth.principalType === 'PLATFORM_ADMIN' ? 'PLATFORM_ADMIN' : 'USER',
      action: 'COMMUNITY_POST_CREATED',
      resourceType: 'CommunityPost',
      resourceId: post.id,
      correlationId,
      metadata: { category, identity: author.identity, media_count: verifiedMediaList.length },
    });

    const [view] = await this.hydratePosts([post], auth.userId);
    return view!;
  }

  async updatePost(
    auth: AuthContext,
    postId: string,
    dto: UpdateCommunityPostDto,
  ): Promise<CommunityPostView> {
    const existing = await this.requireOwnedActivePost(auth, postId);
    let nextContent: string | null = null;
    if (dto.content !== undefined) {
      nextContent = dto.content.trim();
      assertCleanCommunityText(nextContent, 'Isi postingan');
      if (!nextContent) {
        const attachmentRes = await this.prisma.queryGlobal<{
          has_media: boolean;
          has_poll: boolean;
        }>(
          `SELECT
             EXISTS(SELECT 1 FROM community_post_media WHERE post_id = $1::uuid) AS has_media,
             EXISTS(SELECT 1 FROM community_polls WHERE post_id = $1::uuid) AS has_poll`,
          [postId],
        );
        const att = attachmentRes.rows[0];
        if (!att?.has_media && !att?.has_poll && !existing.repost_of_post_id) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Postingan tidak boleh kosong tanpa teks, media, polling, atau kutipan.',
          });
        }
      }
    }

    if (dto.case_status !== undefined) {
      if (existing.category === 'HEWAN_HILANG') {
        if (dto.case_status !== 'MASIH_HILANG' && dto.case_status !== 'SUDAH_KETEMU') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Status kasus untuk kategori Hewan Hilang harus MASIH_HILANG atau SUDAH_KETEMU.',
          });
        }
      } else if (existing.category === 'ADOPSI') {
        if (dto.case_status !== 'TERSEDIA' && dto.case_status !== 'SUDAH_DIADOPSI') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Status kasus untuk kategori Adopsi harus TERSEDIA atau SUDAH_DIADOPSI.',
          });
        }
      } else {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Status kasus hanya dapat diatur pada postingan kategori Hewan Hilang atau Adopsi.',
        });
      }
    }

    if (dto.is_pinned === true) {
      // Unpin post lain milik penulis/cabang yang sama
      if (existing.author_identity === 'BUSINESS' && existing.author_branch_id) {
        await this.prisma.queryGlobal(
          `UPDATE community_posts SET is_pinned = false
           WHERE author_branch_id = $1::uuid AND author_identity = 'BUSINESS' AND id <> $2::uuid`,
          [existing.author_branch_id, postId],
        );
      } else {
        await this.prisma.queryGlobal(
          `UPDATE community_posts SET is_pinned = false
           WHERE author_user_id = $1::uuid AND author_identity = 'PERSONAL' AND id <> $2::uuid`,
          [existing.author_user_id, postId],
        );
      }
    }

    const res = await this.prisma.queryGlobal<PostDbRow>(
      `UPDATE community_posts
       SET content = COALESCE($2, content),
           city_label = COALESCE($3, city_label),
           is_sensitive_medical = COALESCE($4, is_sensitive_medical),
           comments_policy = COALESCE($5, comments_policy),
           case_status = COALESCE($6, case_status),
           is_pinned = COALESCE($7, is_pinned),
           updated_at = NOW()
       WHERE id = $1::uuid
       RETURNING ${POST_SELECT_COLS.replace(/\bp\./g, '')}`,
      [
        postId,
        nextContent,
        dto.city_label !== undefined ? dto.city_label.trim() || null : null,
        dto.is_sensitive_medical ?? null,
        dto.comments_policy ?? null,
        dto.case_status ?? null,
        dto.is_pinned ?? null,
      ],
    );

    if (nextContent !== null) {
      await this.prisma.queryGlobal(`DELETE FROM community_post_hashtags WHERE post_id = $1::uuid`, [
        postId,
      ]);
      for (const tag of extractHashtags(nextContent)) {
        await this.prisma.queryGlobal(
          `INSERT INTO community_post_hashtags (post_id, tag) VALUES ($1::uuid, $2) ON CONFLICT DO NOTHING`,
          [postId, tag],
        );
      }
    }

    const [view] = await this.hydratePosts([res.rows[0]!], auth.userId);
    return view!;
  }

  async deletePost(auth: AuthContext, postId: string) {
    const existing = await this.requireOwnedActivePost(auth, postId);
    await this.prisma.queryGlobal(
      `UPDATE community_posts SET visibility_status = 'DELETED', updated_at = NOW() WHERE id = $1::uuid`,
      [postId],
    );
    if (existing.repost_of_post_id) {
      await this.prisma.queryGlobal(
        `UPDATE community_posts
         SET reposts_count = (SELECT COUNT(*)::int FROM community_posts WHERE repost_of_post_id = $1::uuid AND visibility_status = 'ACTIVE')
         WHERE id = $1::uuid`,
        [existing.repost_of_post_id],
      );
    }
    return { deleted: true, id: postId };
  }

  // ==================== REACTIONS, POLLS & BOOKMARKS ====================

  async toggleReaction(auth: AuthContext, postId: string, dto: ReactCommunityPostDto) {
    const actor = await this.identity.assertVerifiedUserAndEnsureHandle(auth.userId);
    const post = await this.requireActivePostBasic(postId);
    if (await this.isBlockedBetween(auth.userId, post.author_user_id)) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak dapat berinteraksi dengan postingan ini.',
      });
    }
    const existing = await this.prisma.queryGlobal<{ reaction_type: CommunityReactionType }>(
      `SELECT reaction_type FROM community_reactions WHERE post_id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [postId, auth.userId],
    );

    let activeReaction: CommunityReactionType | null = null;
    if (existing.rows[0]?.reaction_type === dto.reaction_type) {
      await this.prisma.queryGlobal(
        `DELETE FROM community_reactions WHERE post_id = $1::uuid AND user_id = $2::uuid`,
        [postId, auth.userId],
      );
      activeReaction = null;
    } else {
      await this.prisma.queryGlobal(
        `INSERT INTO community_reactions (post_id, user_id, reaction_type, created_at)
         VALUES ($1::uuid, $2::uuid, $3, NOW())
         ON CONFLICT (post_id, user_id) DO UPDATE SET reaction_type = EXCLUDED.reaction_type, created_at = NOW()`,
        [postId, auth.userId, dto.reaction_type],
      );
      activeReaction = dto.reaction_type;
      if (post.author_user_id !== auth.userId && !existing.rows[0]) {
        await this.socialNotifications.notifyUser({
          recipientUserId: post.author_user_id,
          actorUserId: auth.userId,
          actorName: actor.full_name,
          actorHandle: actor.community_handle,
          type: 'REACTION',
          postId,
          targetHref: `/community/post/${postId}`,
          excerpt: `Memberikan reaksi ${dto.reaction_type} pada postingan Anda`,
        });
      }
    }

    const sync = await this.prisma.queryGlobal<{ reactions_count: number }>(
      `UPDATE community_posts
       SET reactions_count = (SELECT COUNT(*)::int FROM community_reactions WHERE post_id = $1::uuid)
       WHERE id = $1::uuid
       RETURNING reactions_count`,
      [postId],
    );
    const breakdown = await this.getReactionBreakdownForPost(postId);
    return {
      viewer_reaction: activeReaction,
      reactions_count: Number(sync.rows[0]?.reactions_count ?? 0),
      reaction_breakdown: breakdown,
    };
  }

  async votePoll(auth: AuthContext, postId: string, dto: VoteCommunityPollDto) {
    await this.identity.assertVerifiedUserAndEnsureHandle(auth.userId);
    const post = await this.requireActivePostBasic(postId);
    if (await this.isBlockedBetween(auth.userId, post.author_user_id)) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak dapat mengikuti polling pada postingan ini.',
      });
    }
    const pollRes = await this.prisma.queryGlobal<{ id: string; ends_at: Date }>(
      `SELECT id, ends_at FROM community_polls WHERE post_id = $1::uuid LIMIT 1`,
      [postId],
    );
    const poll = pollRes.rows[0];
    if (!poll) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Polling tidak ditemukan pada postingan ini.',
      });
    }
    if (poll.ends_at.getTime() < Date.now()) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Waktu pemilihan polling ini telah berakhir.',
      });
    }

    const optRes = await this.prisma.queryGlobal<{ id: string }>(
      `SELECT id FROM community_poll_options WHERE id = $1::uuid AND poll_id = $2::uuid LIMIT 1`,
      [dto.option_id, poll.id],
    );
    if (!optRes.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Opsi polling tidak valid.',
      });
    }

    await this.prisma.queryGlobal(
      `INSERT INTO community_poll_votes (poll_id, user_id, option_id, created_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, NOW())
       ON CONFLICT (poll_id, user_id) DO UPDATE SET option_id = EXCLUDED.option_id, created_at = NOW()`,
      [poll.id, auth.userId, dto.option_id],
    );

    await this.prisma.queryGlobal(
      `UPDATE community_poll_options o
       SET votes_count = (SELECT COUNT(*)::int FROM community_poll_votes v WHERE v.option_id = o.id)
       WHERE o.poll_id = $1::uuid`,
      [poll.id],
    );
    await this.prisma.queryGlobal(
      `UPDATE community_polls
       SET total_votes = (SELECT COUNT(*)::int FROM community_poll_votes WHERE poll_id = $1::uuid)
       WHERE id = $1::uuid`,
      [poll.id],
    );

    const pollsMap = await this.hydratePolls([postId], auth.userId);
    return pollsMap.get(postId) ?? null;
  }

  async toggleBookmark(auth: AuthContext, postId: string) {
    await this.identity.assertVerifiedUserAndEnsureHandle(auth.userId);
    const post = await this.requireActivePostBasic(postId);
    if (await this.isBlockedBetween(auth.userId, post.author_user_id)) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak dapat menyimpan postingan ini.',
      });
    }
    const exists = await this.prisma.queryGlobal(
      `SELECT 1 FROM community_bookmarks WHERE post_id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [postId, auth.userId],
    );
    let bookmarked = false;
    if (exists.rows.length > 0) {
      await this.prisma.queryGlobal(
        `DELETE FROM community_bookmarks WHERE post_id = $1::uuid AND user_id = $2::uuid`,
        [postId, auth.userId],
      );
      bookmarked = false;
    } else {
      await this.prisma.queryGlobal(
        `INSERT INTO community_bookmarks (post_id, user_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING`,
        [postId, auth.userId],
      );
      bookmarked = true;
    }
    const sync = await this.prisma.queryGlobal<{ bookmarks_count: number }>(
      `UPDATE community_posts
       SET bookmarks_count = (SELECT COUNT(*)::int FROM community_bookmarks WHERE post_id = $1::uuid)
       WHERE id = $1::uuid
       RETURNING bookmarks_count`,
      [postId],
    );
    return { bookmarked, bookmarks_count: Number(sync.rows[0]?.bookmarks_count ?? 0) };
  }

  // ==================== 2-LEVEL COMMENTS (REPLY, @MENTION, STICKERS, VET ANSWER, PIN) ====================

  async listComments(
    postId: string,
    viewerUserId: string | null,
    query: { page?: string; page_size?: string } = {},
  ): Promise<EnvelopedPayload<CommunityCommentView[]>> {
    const post = await this.requireActivePostBasic(postId);
    if (viewerUserId && (await this.isBlockedBetween(viewerUserId, post.author_user_id))) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Postingan komunitas tidak tersedia.',
      });
    }
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 15,
      maxPageSize: 50,
    });

    const countRes = await this.prisma.queryGlobal<{ total: number }>(
      `SELECT COUNT(*)::int AS total
       FROM community_comments c
       WHERE c.post_id = $1::uuid AND c.parent_comment_id IS NULL AND c.visibility_status = 'ACTIVE'
         AND (
           $2::uuid IS NULL OR NOT EXISTS (
             SELECT 1 FROM community_blocks b
             WHERE (b.blocker_user_id = $2::uuid AND b.blocked_user_id = c.author_user_id)
                OR (b.blocker_user_id = c.author_user_id AND b.blocked_user_id = $2::uuid)
           )
         )`,
      [postId, viewerUserId],
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
    const safePage = Math.min(pag.page, totalPages);

    const topRes = await this.prisma.queryGlobal<CommentDbRow>(
      `SELECT c.id, c.post_id, c.parent_comment_id, c.reply_to_user_id, c.reply_to_handle_snapshot,
              c.author_user_id, c.author_identity, c.author_organization_id, c.author_branch_id,
              c.author_name_snapshot, c.author_handle_snapshot,
              c.author_role_snapshot, c.author_org_name_snapshot, c.author_branch_name_snapshot,
              c.author_org_slug_snapshot, c.author_branch_code_snapshot,
              c.is_vet_answer, c.is_pinned, c.content, c.sticker_id, c.photo_url, c.likes_count,
              c.created_at, c.updated_at
       FROM community_comments c
       WHERE c.post_id = $1::uuid AND c.parent_comment_id IS NULL AND c.visibility_status = 'ACTIVE'
         AND (
           $2::uuid IS NULL OR NOT EXISTS (
             SELECT 1 FROM community_blocks b
             WHERE (b.blocker_user_id = $2::uuid AND b.blocked_user_id = c.author_user_id)
                OR (b.blocker_user_id = c.author_user_id AND b.blocked_user_id = $2::uuid)
           )
         )
       ORDER BY c.is_pinned DESC, c.is_vet_answer DESC, c.created_at ASC
       LIMIT $3 OFFSET $4`,
      [postId, viewerUserId, pag.pageSize, (safePage - 1) * pag.pageSize],
    );

    const topIds = topRes.rows.map((r) => r.id);
    const repliesMap = new Map<string, CommentDbRow[]>();
    if (topIds.length > 0) {
      const repRes = await this.prisma.queryGlobal<CommentDbRow>(
        `SELECT c.id, c.post_id, c.parent_comment_id, c.reply_to_user_id, c.reply_to_handle_snapshot,
                c.author_user_id, c.author_identity, c.author_organization_id, c.author_branch_id,
                c.author_name_snapshot, c.author_handle_snapshot,
                c.author_role_snapshot, c.author_org_name_snapshot, c.author_branch_name_snapshot,
                c.author_org_slug_snapshot, c.author_branch_code_snapshot,
                c.is_vet_answer, c.is_pinned, c.content, c.sticker_id, c.photo_url, c.likes_count,
                c.created_at, c.updated_at
         FROM community_comments c
         WHERE c.parent_comment_id = ANY($1::uuid[]) AND c.visibility_status = 'ACTIVE'
           AND (
             $2::uuid IS NULL OR NOT EXISTS (
               SELECT 1 FROM community_blocks b
               WHERE (b.blocker_user_id = $2::uuid AND b.blocked_user_id = c.author_user_id)
                  OR (b.blocker_user_id = c.author_user_id AND b.blocked_user_id = $2::uuid)
             )
           )
         ORDER BY c.created_at ASC`,
        [topIds, viewerUserId],
      );
      for (const rep of repRes.rows) {
        const list = repliesMap.get(rep.parent_comment_id!) ?? [];
        list.push(rep);
        repliesMap.set(rep.parent_comment_id!, list);
      }
    }

    const allComments = [...topRes.rows, ...[...repliesMap.values()].flat()];
    const allCommentIds = allComments.map((r) => r.id);
    const likedSet = new Set<string>();
    if (viewerUserId && allCommentIds.length > 0) {
      const lkRes = await this.prisma.queryGlobal<{ comment_id: string }>(
        `SELECT comment_id FROM community_comment_likes
         WHERE user_id = $1::uuid AND comment_id = ANY($2::uuid[])`,
        [viewerUserId, allCommentIds],
      );
      for (const row of lkRes.rows) likedSet.add(row.comment_id);
    }

    const needsBizScope =
      Boolean(viewerUserId) &&
      (post.author_identity === 'BUSINESS' ||
        allComments.some((c) => c.author_identity === 'BUSINESS'));
    const bizScope =
      viewerUserId && needsBizScope
        ? await this.identity.getUserManageableBusinessScope(viewerUserId)
        : null;

    const canManagePost = Boolean(
      viewerUserId &&
        (post.author_identity === 'BUSINESS'
          ? this.matchesBusinessScope(bizScope, post.author_organization_id, post.author_branch_id)
          : viewerUserId === post.author_user_id),
    );

    const mapComment = (c: CommentDbRow): CommunityCommentView => {
      const canManageComment = Boolean(
        viewerUserId &&
          (c.author_identity === 'BUSINESS'
            ? this.matchesBusinessScope(bizScope, c.author_organization_id, c.author_branch_id)
            : viewerUserId === c.author_user_id),
      );
      return {
        id: c.id,
        post_id: c.post_id,
        parent_comment_id: c.parent_comment_id,
        reply_to_user_id: c.reply_to_user_id,
        reply_to_handle: c.reply_to_handle_snapshot,
        author_user_id: c.author_user_id,
        author_identity: c.author_identity,
        author_name: c.author_name_snapshot,
        author_handle: c.author_handle_snapshot,
        author_role: c.author_role_snapshot,
        author_org_name: c.author_org_name_snapshot,
        author_branch_name: c.author_branch_name_snapshot,
        author_store_href:
          c.author_org_slug_snapshot && c.author_branch_code_snapshot
            ? `/stores/${c.author_org_slug_snapshot}/${c.author_branch_code_snapshot}`
            : null,
        is_vet_answer: c.is_vet_answer,
        is_pinned: c.is_pinned,
        content: c.content,
        sticker_id: c.sticker_id,
        photo_url: c.photo_url,
        likes_count: Number(c.likes_count ?? 0),
        viewer_liked: likedSet.has(c.id),
        viewer_can_delete: canManageComment || canManagePost,
        viewer_can_edit: canManageComment,
        created_at: c.created_at.toISOString(),
        updated_at: c.updated_at.toISOString(),
      };
    };

    const items = topRes.rows.map((top) => ({
      ...mapComment(top),
      replies: (repliesMap.get(top.id) ?? []).map(mapComment),
    }));

    return envelopedPaginated(items, safePage, pag.pageSize, total);
  }

  async createComment(
    auth: AuthContext,
    postId: string,
    dto: CreateCommunityCommentDto,
  ): Promise<CommunityCommentView> {
    const post = await this.requireActivePostBasic(postId);
    if (post.comments_policy === 'DISABLED') {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Komentar dinonaktifkan oleh penulis pada postingan ini.',
      });
    }
    if (await this.isBlockedBetween(auth.userId, post.author_user_id)) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak dapat mengomentari postingan ini.',
      });
    }

    const recentCnt = await this.prisma.queryGlobal<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM community_comments
       WHERE author_user_id = $1::uuid AND created_at >= NOW() - INTERVAL '10 minutes'`,
      [auth.userId],
    );
    if (Number(recentCnt.rows[0]?.cnt ?? 0) >= 40) {
      throw new DomainException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: 'RATE_LIMITED',
        message: 'Terlalu banyak komentar dalam waktu singkat. Mohon tunggu sebentar.',
      });
    }

    const content = (dto.content ?? '').trim();
    assertCleanCommunityText(content, 'Komentar');

    const stickerId = dto.sticker_id?.trim() || null;
    if (stickerId && !VALID_STICKER_ID_SET.has(stickerId)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Stiker hewan tidak ditemukan pada paket resmi Pawsnora.',
      });
    }

    const photoUrl = dto.photo_url?.trim() || null;
    if (photoUrl) {
      this.showcase.verifySignedPublicMediaUrl(photoUrl, {
        expectedMimePrefixes: ['image/'],
        expectedObjectKeyPrefixes: [
          'public/community-comments/',
          'public/community-photos/',
          'public/guide-media/',
        ],
      });
    }

    if (!content && !stickerId && !photoUrl) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Tulis komentar, pilih stiker, atau unggah foto terlebih dahulu.',
      });
    }

    // Flatten reply ke 2 level maksimal; abaikan reply_to_user_id bila bukan balasan
    let resolvedParentId: string | null = null;
    let replyToUserId: string | null = null;
    let replyToHandle: string | null = null;
    if (dto.parent_comment_id) {
      const parentRes = await this.prisma.queryGlobal<{
        id: string;
        parent_comment_id: string | null;
        author_user_id: string;
        author_handle_snapshot: string;
      }>(
        `SELECT id, parent_comment_id, author_user_id, author_handle_snapshot
         FROM community_comments
         WHERE id = $1::uuid AND post_id = $2::uuid AND visibility_status = 'ACTIVE'
         LIMIT 1`,
        [dto.parent_comment_id, postId],
      );
      const parent = parentRes.rows[0];
      if (!parent) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Komentar yang dibalas tidak ditemukan.',
        });
      }
      resolvedParentId = parent.parent_comment_id ?? parent.id;
      replyToUserId = parent.author_user_id;
      replyToHandle = parent.author_handle_snapshot;

      if (dto.reply_to_user_id) {
        const participantRes = await this.prisma.queryGlobal<{
          author_user_id: string;
          author_handle_snapshot: string;
        }>(
          `SELECT author_user_id, author_handle_snapshot
           FROM community_comments
           WHERE post_id = $1::uuid
             AND visibility_status = 'ACTIVE'
             AND (id = $2::uuid OR parent_comment_id = $2::uuid)
             AND author_user_id = $3::uuid
           ORDER BY created_at DESC
           LIMIT 1`,
          [postId, resolvedParentId, dto.reply_to_user_id],
        );
        if (participantRes.rows[0]) {
          replyToUserId = participantRes.rows[0].author_user_id;
          replyToHandle = participantRes.rows[0].author_handle_snapshot;
        }
      }
    }

    const author = await this.identity.resolveAuthorSnapshot({
      userId: auth.userId,
      identity: dto.author_identity,
      organizationId: dto.organization_id,
      branchId: dto.branch_id,
    });

    const isVetAnswer = author.isVerifiedVet;

    const inserted = await this.prisma.queryGlobal<CommentDbRow>(
      `INSERT INTO community_comments (
         id, post_id, parent_comment_id, reply_to_user_id, reply_to_handle_snapshot,
         author_user_id, author_identity, author_organization_id, author_branch_id,
         author_name_snapshot, author_handle_snapshot, author_role_snapshot,
         author_org_name_snapshot, author_branch_name_snapshot,
         author_org_slug_snapshot, author_branch_code_snapshot,
         is_vet_answer, content, sticker_id, photo_url, created_at, updated_at
       )
       VALUES (
         gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4,
         $5::uuid, $6, $7::uuid, $8::uuid,
         $9, $10, $11, $12, $13, $14, $15,
         $16, $17, $18, $19, NOW(), NOW()
       )
       RETURNING id, post_id, parent_comment_id, reply_to_user_id, reply_to_handle_snapshot,
                 author_user_id, author_identity, author_organization_id, author_branch_id,
                 author_name_snapshot, author_handle_snapshot,
                 author_role_snapshot, author_org_name_snapshot, author_branch_name_snapshot,
                 author_org_slug_snapshot, author_branch_code_snapshot,
                 is_vet_answer, is_pinned, content, sticker_id, photo_url, likes_count,
                 created_at, updated_at`,
      [
        postId,
        resolvedParentId,
        replyToUserId,
        replyToHandle,
        author.userId,
        author.identity,
        author.organizationId,
        author.branchId,
        author.authorName,
        author.authorHandle,
        author.authorRole,
        author.orgName,
        author.branchName,
        author.orgSlug,
        author.branchCode,
        isVetAnswer,
        content,
        stickerId,
        photoUrl,
      ],
    );
    const comment = inserted.rows[0]!;

    await this.prisma.queryGlobal(
      `UPDATE community_posts
       SET comments_count = (SELECT COUNT(*)::int FROM community_comments WHERE post_id = $1::uuid AND visibility_status = 'ACTIVE')
       WHERE id = $1::uuid`,
      [postId],
    );

    const excerpt = content.slice(0, 140) || (stickerId ? 'Mengirim stiker hewan' : 'Mengirim foto');
    // Notify post author
    if (post.author_user_id !== auth.userId) {
      await this.socialNotifications.notifyUser({
        recipientUserId: post.author_user_id,
        actorUserId: auth.userId,
        actorName: author.authorName,
        actorHandle: author.authorHandle,
        type: isVetAnswer ? 'VET_ANSWER' : 'COMMENT',
        postId,
        commentId: comment.id,
        targetHref: `/community/post/${postId}`,
        excerpt,
      });
    }
    // Notify replied-to user
    if (
      replyToUserId &&
      replyToUserId !== auth.userId &&
      replyToUserId !== post.author_user_id
    ) {
      await this.socialNotifications.notifyUser({
        recipientUserId: replyToUserId,
        actorUserId: auth.userId,
        actorName: author.authorName,
        actorHandle: author.authorHandle,
        type: 'REPLY',
        postId,
        commentId: comment.id,
        targetHref: `/community/post/${postId}`,
        excerpt,
      });
    }
    // Notify @mentioned handles
    await this.dispatchMentionNotifications({
      handles: extractMentions(content),
      actorUserId: auth.userId,
      actorName: author.authorName,
      actorHandle: author.authorHandle,
      postId,
      commentId: comment.id,
      excerpt,
    });

    return {
      id: comment.id,
      post_id: comment.post_id,
      parent_comment_id: comment.parent_comment_id,
      reply_to_user_id: comment.reply_to_user_id,
      reply_to_handle: comment.reply_to_handle_snapshot,
      author_user_id: comment.author_user_id,
      author_identity: comment.author_identity,
      author_name: comment.author_name_snapshot,
      author_handle: comment.author_handle_snapshot,
      author_role: comment.author_role_snapshot,
      author_org_name: comment.author_org_name_snapshot,
      author_branch_name: comment.author_branch_name_snapshot,
      author_store_href:
        comment.author_org_slug_snapshot && comment.author_branch_code_snapshot
          ? `/stores/${comment.author_org_slug_snapshot}/${comment.author_branch_code_snapshot}`
          : null,
      is_vet_answer: comment.is_vet_answer,
      is_pinned: comment.is_pinned,
      content: comment.content,
      sticker_id: comment.sticker_id,
      photo_url: comment.photo_url,
      likes_count: 0,
      viewer_liked: false,
      viewer_can_delete: true,
      viewer_can_edit: true,
      created_at: comment.created_at.toISOString(),
      updated_at: comment.updated_at.toISOString(),
      replies: [],
    };
  }

  async updateComment(auth: AuthContext, commentId: string, dto: UpdateCommunityCommentDto) {
    await this.identity.assertVerifiedUserAndEnsureHandle(auth.userId);
    const trimmed = dto.content.trim();
    if (!trimmed) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Isi komentar tidak boleh kosong.',
      });
    }
    assertCleanCommunityText(trimmed, 'Komentar');

    const cRes = await this.prisma.queryGlobal<{
      id: string;
      author_user_id: string;
      author_identity: 'PERSONAL' | 'BUSINESS';
      author_organization_id: string | null;
      author_branch_id: string | null;
      post_author_user_id: string;
    }>(
      `SELECT c.id, c.author_user_id, c.author_identity, c.author_organization_id, c.author_branch_id,
              p.author_user_id AS post_author_user_id
       FROM community_comments c
       JOIN community_posts p ON p.id = c.post_id
       WHERE c.id = $1::uuid
         AND c.visibility_status = 'ACTIVE'
         AND p.visibility_status = 'ACTIVE'
       LIMIT 1`,
      [commentId],
    );
    const row = cRes.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Komentar tidak ditemukan atau postingan tidak aktif.',
      });
    }
    if (await this.isBlockedBetween(auth.userId, row.post_author_user_id)) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak dapat mengubah komentar pada postingan ini.',
      });
    }

    const canEdit =
      auth.principalType === 'PLATFORM_ADMIN' ||
      (row.author_identity === 'BUSINESS'
        ? await this.identity.canUserManageBusinessPost(
            auth.userId,
            row.author_organization_id,
            row.author_branch_id,
          )
        : row.author_user_id === auth.userId);
    if (!canEdit) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak memiliki izin untuk mengubah komentar ini.',
      });
    }

    const res = await this.prisma.queryGlobal<{ id: string; content: string; updated_at: Date }>(
      `UPDATE community_comments
       SET content = $2, updated_at = NOW()
       WHERE id = $1::uuid AND visibility_status = 'ACTIVE'
       RETURNING id, content, updated_at`,
      [commentId, trimmed],
    );
    return {
      id: res.rows[0]!.id,
      content: res.rows[0]!.content,
      updated_at: res.rows[0]!.updated_at.toISOString(),
    };
  }

  async deleteComment(auth: AuthContext, commentId: string) {
    const cRes = await this.prisma.queryGlobal<{
      id: string;
      post_id: string;
      author_user_id: string;
      author_identity: 'PERSONAL' | 'BUSINESS';
      author_organization_id: string | null;
      author_branch_id: string | null;
      post_author_user_id: string;
      post_author_identity: 'PERSONAL' | 'BUSINESS';
      post_author_organization_id: string | null;
      post_author_branch_id: string | null;
    }>(
      `SELECT c.id, c.post_id, c.author_user_id, c.author_identity, c.author_organization_id, c.author_branch_id,
              p.author_user_id AS post_author_user_id,
              p.author_identity AS post_author_identity,
              p.author_organization_id AS post_author_organization_id,
              p.author_branch_id AS post_author_branch_id
       FROM community_comments c
       JOIN community_posts p ON p.id = c.post_id
       WHERE c.id = $1::uuid AND c.visibility_status = 'ACTIVE'
       LIMIT 1`,
      [commentId],
    );
    const row = cRes.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Komentar tidak ditemukan.',
      });
    }

    const ownsComment =
      row.author_identity === 'BUSINESS'
        ? await this.identity.canUserManageBusinessPost(
            auth.userId,
            row.author_organization_id,
            row.author_branch_id,
          )
        : auth.userId === row.author_user_id;

    const ownsPost =
      row.post_author_identity === 'BUSINESS'
        ? await this.identity.canUserManageBusinessPost(
            auth.userId,
            row.post_author_organization_id,
            row.post_author_branch_id,
          )
        : auth.userId === row.post_author_user_id;

    const canDelete = auth.principalType === 'PLATFORM_ADMIN' || ownsComment || ownsPost;
    if (!canDelete) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak memiliki izin untuk menghapus komentar ini.',
      });
    }

    await this.prisma.queryGlobal(
      `UPDATE community_comments
       SET visibility_status = 'DELETED', updated_at = NOW()
       WHERE id = $1::uuid OR parent_comment_id = $1::uuid`,
      [commentId],
    );
    await this.prisma.queryGlobal(
      `UPDATE community_posts
       SET comments_count = (SELECT COUNT(*)::int FROM community_comments WHERE post_id = $1::uuid AND visibility_status = 'ACTIVE')
       WHERE id = $1::uuid`,
      [row.post_id],
    );
    return { deleted: true, id: commentId };
  }

  async toggleCommentLike(auth: AuthContext, commentId: string) {
    await this.identity.assertVerifiedUserAndEnsureHandle(auth.userId);
    const cExists = await this.prisma.queryGlobal<{
      id: string;
      comment_author_user_id: string;
      post_author_user_id: string;
    }>(
      `SELECT c.id, c.author_user_id AS comment_author_user_id, p.author_user_id AS post_author_user_id
       FROM community_comments c
       JOIN community_posts p ON p.id = c.post_id
       WHERE c.id = $1::uuid
         AND c.visibility_status = 'ACTIVE'
         AND p.visibility_status = 'ACTIVE'
       LIMIT 1`,
      [commentId],
    );
    const target = cExists.rows[0];
    if (!target) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Komentar tidak ditemukan.',
      });
    }
    if (
      (await this.isBlockedBetween(auth.userId, target.comment_author_user_id)) ||
      (await this.isBlockedBetween(auth.userId, target.post_author_user_id))
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak dapat menyukai komentar ini.',
      });
    }
    const exists = await this.prisma.queryGlobal(
      `SELECT 1 FROM community_comment_likes WHERE comment_id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
      [commentId, auth.userId],
    );
    let liked = false;
    if (exists.rows.length > 0) {
      await this.prisma.queryGlobal(
        `DELETE FROM community_comment_likes WHERE comment_id = $1::uuid AND user_id = $2::uuid`,
        [commentId, auth.userId],
      );
      liked = false;
    } else {
      await this.prisma.queryGlobal(
        `INSERT INTO community_comment_likes (comment_id, user_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING`,
        [commentId, auth.userId],
      );
      liked = true;
    }
    const sync = await this.prisma.queryGlobal<{ likes_count: number }>(
      `UPDATE community_comments
       SET likes_count = (SELECT COUNT(*)::int FROM community_comment_likes WHERE comment_id = $1::uuid)
       WHERE id = $1::uuid
       RETURNING likes_count`,
      [commentId],
    );
    return { liked, likes_count: Number(sync.rows[0]?.likes_count ?? 0) };
  }

  async togglePinComment(auth: AuthContext, postId: string, commentId: string) {
    await this.requireOwnedActivePost(auth, postId);
    const cRes = await this.prisma.queryGlobal<{ id: string; is_pinned: boolean }>(
      `SELECT id, is_pinned FROM community_comments
       WHERE id = $1::uuid AND post_id = $2::uuid AND parent_comment_id IS NULL AND visibility_status = 'ACTIVE'
       LIMIT 1`,
      [commentId, postId],
    );
    const target = cRes.rows[0];
    if (!target) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Hanya komentar utama aktif pada postingan ini yang dapat disematkan.',
      });
    }
    const nextPinned = !target.is_pinned;
    await this.prisma.queryGlobal(
      `UPDATE community_comments SET is_pinned = false WHERE post_id = $1::uuid`,
      [postId],
    );
    if (nextPinned) {
      await this.prisma.queryGlobal(
        `UPDATE community_comments SET is_pinned = true WHERE id = $1::uuid`,
        [commentId],
      );
    }
    return { id: commentId, is_pinned: nextPinned };
  }

  // ==================== PROFILES, FOLLOW, BLOCK, NOTIFICATIONS & REPORTS ====================

  async getPublicProfileByHandle(
    rawHandle: string,
    viewerUserId: string | null,
  ): Promise<CommunityProfileView> {
    const handle = rawHandle.trim().replace(/^@/, '').toLowerCase();
    // 1. Check user handle
    const uRes = await this.prisma.queryGlobal<{
      id: string;
      full_name: string;
      community_handle: string;
      community_bio: string | null;
      community_avatar_url: string | null;
    }>(
      `SELECT id, full_name, community_handle, community_bio, community_avatar_url
       FROM users
       WHERE lower(community_handle) = $1 AND is_active = true
       LIMIT 1`,
      [handle],
    );
    const u = uRes.rows[0];
    if (u) {
      const [affs, counts, viewerState] = await Promise.all([
        this.identity.getUserStaffAffiliations(u.id),
        this.prisma.queryGlobal<{ posts: number; followers: number; following: number }>(
          `SELECT
             (SELECT COUNT(*)::int FROM community_posts WHERE author_user_id = $1::uuid AND author_identity = 'PERSONAL' AND visibility_status = 'ACTIVE') AS posts,
             (SELECT COUNT(*)::int FROM community_follows WHERE target_user_id = $1::uuid) AS followers,
             (SELECT COUNT(*)::int FROM community_follows WHERE follower_user_id = $1::uuid) AS following`,
          [u.id],
        ),
        viewerUserId
          ? this.prisma.queryGlobal<{ following: boolean; blocked: boolean }>(
              `SELECT
                 EXISTS(SELECT 1 FROM community_follows WHERE follower_user_id = $1::uuid AND target_user_id = $2::uuid) AS following,
                 EXISTS(SELECT 1 FROM community_blocks WHERE blocker_user_id = $1::uuid AND blocked_user_id = $2::uuid) AS blocked`,
              [viewerUserId, u.id],
            )
          : Promise.resolve({ rows: [{ following: false, blocked: false }] }),
      ]);
      const primary = affs[0] ?? null;
      const primaryBranch = primary?.branches[0] ?? null;
      const isVet = affs.some((a) => a.role_code === 'VETERINARIAN');
      return {
        kind: 'USER',
        id: u.id,
        handle: u.community_handle,
        display_name: u.full_name,
        bio: u.community_bio,
        avatar_url: u.community_avatar_url,
        role_label: isVet ? 'Dokter Hewan' : primary ? primary.role_name : 'Pemilik Anabul',
        org_name: primary?.org_name ?? null,
        org_slug: primary?.org_slug ?? null,
        branch_name: primaryBranch?.name ?? null,
        branch_code: primaryBranch?.code ?? null,
        city: primaryBranch?.city ?? null,
        store_href:
          primary && primaryBranch && primaryBranch.is_listed
            ? `/stores/${primary.org_slug}/${primaryBranch.code}`
            : null,
        is_verified_vet: isVet,
        is_verified_business: false,
        posts_count: Number(counts.rows[0]?.posts ?? 0),
        followers_count: Number(counts.rows[0]?.followers ?? 0),
        following_count: Number(counts.rows[0]?.following ?? 0),
        viewer_following: Boolean(viewerState.rows[0]?.following),
        viewer_blocked: Boolean(viewerState.rows[0]?.blocked),
        viewer_is_self: viewerUserId === u.id,
      };
    }

    // 2. Check official branch handle via branch_public_profiles (is_listed = true)
    const brRows = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const r = await client.query<{
        id: string;
        code: string;
        name: string;
        community_handle: string;
        org_name: string;
        org_slug: string;
        city: string | null;
        is_listed: boolean;
        headline: string | null;
        description: string | null;
      }>(
        `SELECT bpp.branch_id AS id,
                bpp.branch_code AS code,
                bpp.branch_name AS name,
                bpp.community_handle,
                bpp.org_name,
                bpp.org_slug,
                bpp.city,
                bpp.is_listed,
                bpp.headline,
                bpp.description
         FROM branch_public_profiles bpp
         JOIN organizations o ON o.id = bpp.organization_id
         WHERE lower(bpp.community_handle) = $1
           AND bpp.is_listed = true
           AND o.status = 'ACTIVE'
           AND o.deleted_at IS NULL
         LIMIT 1`,
        [handle],
      );
      return r.rows;
    });
    const br = brRows[0];
    if (!br) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: `Profil komunitas @${handle} tidak ditemukan.`,
      });
    }

    const [counts, viewerState] = await Promise.all([
      this.prisma.queryGlobal<{ posts: number; followers: number }>(
        `SELECT
           (SELECT COUNT(*)::int FROM community_posts WHERE author_branch_id = $1::uuid AND author_identity = 'BUSINESS' AND visibility_status = 'ACTIVE') AS posts,
           (SELECT COUNT(*)::int FROM community_follows WHERE target_branch_id = $1::uuid) AS followers`,
        [br.id],
      ),
      viewerUserId
        ? this.prisma.queryGlobal<{ following: boolean }>(
            `SELECT EXISTS(SELECT 1 FROM community_follows WHERE follower_user_id = $1::uuid AND target_branch_id = $2::uuid) AS following`,
            [viewerUserId, br.id],
          )
        : Promise.resolve({ rows: [{ following: false }] }),
    ]);

    return {
      kind: 'BRANCH',
      id: br.id,
      handle: br.community_handle,
      display_name: `${br.org_name} — ${br.name}`,
      bio:
        br.headline ??
        (br.description ? br.description.slice(0, 240) : null) ??
        `Akun resmi mitra ${br.org_name}`,
      avatar_url: null,
      role_label: 'Mitra Resmi Pawsnora',
      org_name: br.org_name,
      org_slug: br.org_slug,
      branch_name: br.name,
      branch_code: br.code,
      city: br.city,
      store_href: br.is_listed ? `/stores/${br.org_slug}/${br.code}` : null,
      is_verified_vet: false,
      is_verified_business: true,
      posts_count: Number(counts.rows[0]?.posts ?? 0),
      followers_count: Number(counts.rows[0]?.followers ?? 0),
      following_count: 0,
      viewer_following: Boolean(viewerState.rows[0]?.following),
      viewer_blocked: false,
      viewer_is_self: false,
    };
  }

  async updateMyCommunityProfile(auth: AuthContext, dto: UpdateMyCommunityProfileDto) {
    await this.identity.assertVerifiedUserAndEnsureHandle(auth.userId);
    if (dto.community_bio !== undefined && dto.community_bio !== null) {
      assertCleanCommunityText(dto.community_bio, 'Bio profil');
    }

    let nextHandle: string | null = null;
    if (dto.community_handle !== undefined) {
      const clean = dto.community_handle.trim().toLowerCase();
      if (!isValidCustomHandle(clean)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message:
            'Handle tidak valid atau termasuk kata yang dipesan sistem (3–24 karakter huruf kecil, angka, garis bawah).',
        });
      }
      nextHandle = clean;
    }

    try {
      return await this.prisma.withGlobalTransaction(async (client) => {
        const curRes = await client.query<{ community_handle: string | null }>(
          `SELECT community_handle FROM users WHERE id = $1::uuid FOR UPDATE`,
          [auth.userId],
        );
        const currentHandle = curRes.rows[0]?.community_handle ?? null;
        const isHandleChanging =
          nextHandle !== null && (currentHandle ?? '').toLowerCase() !== nextHandle;

        if (isHandleChanging) {
          await client.query(
            `DELETE FROM community_handle_registry
             WHERE owner_user_id = $1::uuid AND owner_type = 'USER'`,
            [auth.userId],
          );
          await client.query(
            `INSERT INTO community_handle_registry (handle_lower, owner_type, owner_user_id)
             VALUES (lower($2), 'USER', $1::uuid)`,
            [auth.userId, nextHandle],
          );
        } else if (nextHandle !== null) {
          await client.query(
            `INSERT INTO community_handle_registry (handle_lower, owner_type, owner_user_id)
             VALUES (lower($2), 'USER', $1::uuid)
             ON CONFLICT DO NOTHING`,
            [auth.userId, nextHandle],
          );
        }

        const res = await client.query<{
          community_handle: string;
          community_bio: string | null;
        }>(
          `UPDATE users
           SET community_handle = COALESCE($2, community_handle),
               community_bio = CASE WHEN $3::boolean THEN $4 ELSE community_bio END,
               updated_at = NOW()
           WHERE id = $1::uuid
           RETURNING community_handle, community_bio`,
          [
            auth.userId,
            nextHandle,
            dto.community_bio !== undefined,
            dto.community_bio?.trim() || null,
          ],
        );

        if (isHandleChanging && nextHandle) {
          await client.query(
            `UPDATE community_posts
             SET author_handle_snapshot = $2
             WHERE author_user_id = $1::uuid AND author_identity = 'PERSONAL'`,
            [auth.userId, nextHandle],
          );
          await client.query(
            `UPDATE community_comments
             SET author_handle_snapshot = $2
             WHERE author_user_id = $1::uuid AND author_identity = 'PERSONAL'`,
            [auth.userId, nextHandle],
          );
          await client.query(
            `UPDATE community_comments
             SET reply_to_handle_snapshot = $2
             WHERE reply_to_user_id = $1::uuid`,
            [auth.userId, nextHandle],
          );
        }

        return res.rows[0]!;
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Handle @${nextHandle} sudah digunakan oleh akun atau mitra lain.`,
        });
      }
      throw err;
    }
  }

  async toggleFollow(auth: AuthContext, dto: FollowCommunityTargetDto) {
    const actor = await this.identity.assertVerifiedUserAndEnsureHandle(auth.userId);
    if (dto.target_type === 'USER') {
      if (dto.target_id === auth.userId) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Anda tidak dapat mengikuti akun Anda sendiri.',
        });
      }
      const targetUser = await this.prisma.queryGlobal<{ id: string }>(
        `SELECT id FROM users WHERE id = $1::uuid AND is_active = true LIMIT 1`,
        [dto.target_id],
      );
      if (!targetUser.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Akun pengguna tujuan tidak ditemukan.',
        });
      }
      if (await this.isBlockedBetween(auth.userId, dto.target_id)) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Tidak dapat mengikuti akun ini.',
        });
      }
      const ex = await this.prisma.queryGlobal(
        `SELECT id FROM community_follows WHERE follower_user_id = $1::uuid AND target_user_id = $2::uuid LIMIT 1`,
        [auth.userId, dto.target_id],
      );
      if (ex.rows.length > 0) {
        await this.prisma.queryGlobal(
          `DELETE FROM community_follows WHERE follower_user_id = $1::uuid AND target_user_id = $2::uuid`,
          [auth.userId, dto.target_id],
        );
        return { following: false };
      }
      await this.prisma.queryGlobal(
        `INSERT INTO community_follows (id, follower_user_id, target_user_id) VALUES (gen_random_uuid(), $1::uuid, $2::uuid) ON CONFLICT DO NOTHING`,
        [auth.userId, dto.target_id],
      );
      await this.socialNotifications.notifyUser({
        recipientUserId: dto.target_id,
        actorUserId: auth.userId,
        actorName: actor.full_name,
        actorHandle: actor.community_handle,
        type: 'FOLLOW',
        targetHref: `/community/u/${actor.community_handle}`,
        excerpt: 'Mulai mengikuti profil komunitas Anda',
      });
      return { following: true };
    }

    const targetBranch = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const r = await client.query<{
        id: string;
        organization_id: string;
        branch_name: string;
        org_name: string;
      }>(
        `SELECT bpp.branch_id AS id, bpp.organization_id, bpp.branch_name, bpp.org_name
         FROM branch_public_profiles bpp
         JOIN organizations o ON o.id = bpp.organization_id
         WHERE bpp.branch_id = $1::uuid
           AND bpp.is_listed = true
           AND o.status = 'ACTIVE'
           AND o.deleted_at IS NULL
         LIMIT 1`,
        [dto.target_id],
      );
      return r.rows[0] ?? null;
    });
    const ex = await this.prisma.queryGlobal(
      `SELECT id FROM community_follows WHERE follower_user_id = $1::uuid AND target_branch_id = $2::uuid LIMIT 1`,
      [auth.userId, dto.target_id],
    );
    if (ex.rows.length > 0) {
      await this.prisma.queryGlobal(
        `DELETE FROM community_follows WHERE follower_user_id = $1::uuid AND target_branch_id = $2::uuid`,
        [auth.userId, dto.target_id],
      );
      return { following: false };
    }
    if (!targetBranch) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cabang mitra tujuan tidak ditemukan atau tidak terdaftar di direktori publik.',
      });
    }
    await this.prisma.queryGlobal(
      `INSERT INTO community_follows (id, follower_user_id, target_branch_id) VALUES (gen_random_uuid(), $1::uuid, $2::uuid) ON CONFLICT DO NOTHING`,
      [auth.userId, dto.target_id],
    );
    await this.socialNotifications.notifyBranchStaff({
      organizationId: targetBranch.organization_id,
      branchId: targetBranch.id,
      actorUserId: auth.userId,
      subject: 'Pengikut Baru di Komunitas',
      body: `${actor.full_name} (@${actor.community_handle}) mulai mengikuti akun resmi ${targetBranch.org_name} — ${targetBranch.branch_name}.`,
      idempotencyKey: `community-follow:${targetBranch.id}:${auth.userId}`,
      eventTitle: 'Pengikut Baru di Komunitas',
      eventMessage: `${actor.full_name} mulai mengikuti ${targetBranch.branch_name}`,
    });
    return { following: true };
  }

  async toggleBlockUser(auth: AuthContext, targetUserId: string) {
    if (targetUserId === auth.userId) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Anda tidak dapat memblokir akun Anda sendiri.',
      });
    }
    const targetUser = await this.prisma.queryGlobal<{ id: string }>(
      `SELECT id FROM users WHERE id = $1::uuid AND is_active = true LIMIT 1`,
      [targetUserId],
    );
    if (!targetUser.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Akun pengguna tidak ditemukan.',
      });
    }
    const ex = await this.prisma.queryGlobal(
      `SELECT 1 FROM community_blocks WHERE blocker_user_id = $1::uuid AND blocked_user_id = $2::uuid LIMIT 1`,
      [auth.userId, targetUserId],
    );
    if (ex.rows.length > 0) {
      await this.prisma.queryGlobal(
        `DELETE FROM community_blocks WHERE blocker_user_id = $1::uuid AND blocked_user_id = $2::uuid`,
        [auth.userId, targetUserId],
      );
      return { blocked: false };
    }
    await this.prisma.queryGlobal(
      `INSERT INTO community_blocks (blocker_user_id, blocked_user_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING`,
      [auth.userId, targetUserId],
    );
    // Hapus follow dua arah
    await this.prisma.queryGlobal(
      `DELETE FROM community_follows
       WHERE (follower_user_id = $1::uuid AND target_user_id = $2::uuid)
          OR (follower_user_id = $2::uuid AND target_user_id = $1::uuid)`,
      [auth.userId, targetUserId],
    );
    return { blocked: true };
  }

  async listMyNotifications(
    auth: AuthContext,
    query: { page?: string; page_size?: string; unread_only?: string } = {},
  ) {
    return this.socialNotifications.listMyNotifications(auth, query);
  }

  async markNotificationsRead(auth: AuthContext) {
    return this.socialNotifications.markAllRead(auth);
  }

  async reportContent(auth: AuthContext, dto: ReportCommunityContentDto) {
    if ((!dto.post_id && !dto.comment_id) || (dto.post_id && dto.comment_id)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Pilih tepat satu target laporan: postingan atau komentar.',
      });
    }
    if (dto.post_id) {
      await this.requireActivePostBasic(dto.post_id);
    } else if (dto.comment_id) {
      const c = await this.prisma.queryGlobal<{ id: string }>(
        `SELECT id FROM community_comments WHERE id = $1::uuid AND visibility_status = 'ACTIVE' LIMIT 1`,
        [dto.comment_id],
      );
      if (!c.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Komentar yang dilaporkan tidak ditemukan.',
        });
      }
    }
    try {
      const res = await this.prisma.queryGlobal<{ id: string; status: string; created_at: Date }>(
        `INSERT INTO community_reports (id, reporter_user_id, post_id, comment_id, reason, details, status)
         VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4, $5, 'OPEN')
         RETURNING id, status, created_at`,
        [
          auth.userId,
          dto.post_id ?? null,
          dto.comment_id ?? null,
          dto.reason,
          dto.details?.trim() || null,
        ],
      );
      return {
        id: res.rows[0]!.id,
        status: res.rows[0]!.status,
        created_at: res.rows[0]!.created_at.toISOString(),
      };
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: 'Anda sudah melaporkan konten ini dan laporan sedang ditinjau.',
        });
      }
      throw err;
    }
  }

  // ==================== PLATFORM MODERATION ====================

  async listModerationReports(query: { status?: string; page?: string; page_size?: string } = {}) {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 15,
      maxPageSize: 50,
    });
    const statusFilter = query.status?.trim().toUpperCase() || null;
    const countRes = await this.prisma.queryGlobal<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM community_reports WHERE ($1::text IS NULL OR status = $1::text)`,
      [statusFilter],
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
    const safePage = Math.min(pag.page, totalPages);

    const res = await this.prisma.queryGlobal<{
      id: string;
      post_id: string | null;
      comment_id: string | null;
      reason: string;
      details: string | null;
      status: string;
      resolution_note: string | null;
      resolved_at: Date | null;
      created_at: Date;
      reporter_name: string;
      reporter_email: string;
      post_content: string | null;
      post_author: string | null;
      comment_content: string | null;
      comment_author: string | null;
    }>(
      `SELECT r.id, r.post_id, r.comment_id, r.reason, r.details, r.status,
              r.resolution_note, r.resolved_at, r.created_at,
              u.full_name AS reporter_name, u.email AS reporter_email,
              p.content AS post_content, p.author_name_snapshot AS post_author,
              c.content AS comment_content, c.author_name_snapshot AS comment_author
       FROM community_reports r
       JOIN users u ON u.id = r.reporter_user_id
       LEFT JOIN community_posts p ON p.id = r.post_id
       LEFT JOIN community_comments c ON c.id = r.comment_id
       WHERE ($1::text IS NULL OR r.status = $1::text)
       ORDER BY CASE r.status WHEN 'OPEN' THEN 0 ELSE 1 END ASC, r.created_at DESC
       LIMIT $2 OFFSET $3`,
      [statusFilter, pag.pageSize, (safePage - 1) * pag.pageSize],
    );

    return envelopedPaginated(
      res.rows.map((r) => ({
        ...r,
        resolved_at: r.resolved_at ? r.resolved_at.toISOString() : null,
        created_at: r.created_at.toISOString(),
      })),
      safePage,
      pag.pageSize,
      total,
    );
  }

  async resolveModerationReport(
    auth: AuthContext,
    reportId: string,
    dto: ResolveCommunityReportDto,
    correlationId?: string,
  ) {
    const updated = await this.prisma.withGlobalTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        post_id: string | null;
        comment_id: string | null;
        status: string;
        resolution_note: string | null;
        resolved_at: Date;
      }>(
        `UPDATE community_reports
         SET status = $2, resolution_note = $3, resolved_by_user_id = $4::uuid, resolved_at = NOW()
         WHERE id = $1::uuid
         RETURNING id, post_id, comment_id, status, resolution_note, resolved_at`,
        [reportId, dto.status, dto.resolution_note?.trim() || null, auth.userId],
      );
      const report = res.rows[0];
      if (!report) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Laporan komunitas tidak ditemukan.',
        });
      }

      if (dto.hide_target && dto.status === 'RESOLVED') {
        if (report.post_id) {
          const hiddenPostRes = await client.query<{ repost_of_post_id: string | null }>(
            `UPDATE community_posts
             SET visibility_status = 'HIDDEN_BY_MOD', moderation_reason = $2, updated_at = NOW()
             WHERE id = $1::uuid
             RETURNING repost_of_post_id`,
            [report.post_id, dto.resolution_note?.trim() || 'Disembunyikan oleh moderator'],
          );
          const originalPostId = hiddenPostRes.rows[0]?.repost_of_post_id ?? null;
          if (originalPostId) {
            await client.query(
              `UPDATE community_posts
               SET reposts_count = (
                 SELECT COUNT(*)::int FROM community_posts
                 WHERE repost_of_post_id = $1::uuid AND visibility_status = 'ACTIVE'
               )
               WHERE id = $1::uuid`,
              [originalPostId],
            );
          }
        }
        if (report.comment_id) {
          const hiddenCommentRes = await client.query<{ post_id: string }>(
            `UPDATE community_comments
             SET visibility_status = 'HIDDEN_BY_MOD', updated_at = NOW()
             WHERE id = $1::uuid
             RETURNING post_id`,
            [report.comment_id],
          );
          await client.query(
            `UPDATE community_comments
             SET visibility_status = 'HIDDEN_BY_MOD', updated_at = NOW()
             WHERE parent_comment_id = $1::uuid AND visibility_status = 'ACTIVE'`,
            [report.comment_id],
          );
          const targetPostId = hiddenCommentRes.rows[0]?.post_id ?? null;
          if (targetPostId) {
            await client.query(
              `UPDATE community_posts
               SET comments_count = (
                 SELECT COUNT(*)::int FROM community_comments
                 WHERE post_id = $1::uuid AND visibility_status = 'ACTIVE'
               )
               WHERE id = $1::uuid`,
              [targetPostId],
            );
          }
        }
      }

      return report;
    });

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      actorType: 'PLATFORM_ADMIN',
      action: 'PLATFORM_COMMUNITY_REPORT_RESOLVED',
      resourceType: 'CommunityReport',
      resourceId: reportId,
      correlationId,
      metadata: { status: dto.status, hide_target: Boolean(dto.hide_target) },
    });

    return {
      ...updated,
      resolved_at: updated.resolved_at.toISOString(),
    };
  }

  // ==================== HYDRATION & HELPERS ====================

  private async hydratePosts(
    rows: PostDbRow[],
    viewerUserId: string | null,
  ): Promise<CommunityPostView[]> {
    if (rows.length === 0) return [];
    const postIds = rows.map((r) => r.id);
    const repostIds = [
      ...new Set(rows.map((r) => r.repost_of_post_id).filter((id): id is string => Boolean(id))),
    ];

    const needsBizScope =
      Boolean(viewerUserId) && rows.some((r) => r.author_identity === 'BUSINESS');

    const [
      mediaRes,
      tagRes,
      reactBreakdownRes,
      viewerReactRes,
      viewerBookmarkRes,
      pollsMap,
      repostsMap,
      bizScope,
    ] = await Promise.all([
      this.prisma.queryGlobal<{
        id: string;
        post_id: string;
        media_type: 'IMAGE' | 'VIDEO';
        url: string;
        mime_type: string;
        alt_text: string | null;
        duration_seconds: string | null;
        sort_order: number;
      }>(
        `SELECT id, post_id, media_type, url, mime_type, alt_text, duration_seconds::text, sort_order
         FROM community_post_media
         WHERE post_id = ANY($1::uuid[])
         ORDER BY sort_order ASC`,
        [postIds],
      ),
      this.prisma.queryGlobal<{ post_id: string; tag: string }>(
        `SELECT post_id, tag FROM community_post_hashtags WHERE post_id = ANY($1::uuid[])`,
        [postIds],
      ),
      this.prisma.queryGlobal<{
        post_id: string;
        reaction_type: CommunityReactionType;
        cnt: number;
      }>(
        `SELECT post_id, reaction_type, COUNT(*)::int AS cnt
         FROM community_reactions
         WHERE post_id = ANY($1::uuid[])
         GROUP BY post_id, reaction_type`,
        [postIds],
      ),
      viewerUserId
        ? this.prisma.queryGlobal<{ post_id: string; reaction_type: CommunityReactionType }>(
            `SELECT post_id, reaction_type FROM community_reactions
             WHERE user_id = $1::uuid AND post_id = ANY($2::uuid[])`,
            [viewerUserId, postIds],
          )
        : Promise.resolve({ rows: [] }),
      viewerUserId
        ? this.prisma.queryGlobal<{ post_id: string }>(
            `SELECT post_id FROM community_bookmarks
             WHERE user_id = $1::uuid AND post_id = ANY($2::uuid[])`,
            [viewerUserId, postIds],
          )
        : Promise.resolve({ rows: [] }),
      this.hydratePolls(postIds, viewerUserId),
      this.hydrateRepostSummaries(repostIds, viewerUserId),
      viewerUserId && needsBizScope
        ? this.identity.getUserManageableBusinessScope(viewerUserId)
        : Promise.resolve(null),
    ]);

    const mediaByPost = new Map<string, CommunityPostMediaView[]>();
    for (const m of mediaRes.rows) {
      const list = mediaByPost.get(m.post_id) ?? [];
      list.push({
        id: m.id,
        media_type: m.media_type,
        url: m.url,
        mime_type: m.mime_type,
        alt_text: m.alt_text,
        duration_seconds: m.duration_seconds ? Number(m.duration_seconds) : null,
        sort_order: m.sort_order,
      });
      mediaByPost.set(m.post_id, list);
    }

    const tagsByPost = new Map<string, string[]>();
    for (const t of tagRes.rows) {
      const list = tagsByPost.get(t.post_id) ?? [];
      list.push(t.tag);
      tagsByPost.set(t.post_id, list);
    }

    const breakdownByPost = new Map<string, Record<CommunityReactionType, number>>();
    for (const r of reactBreakdownRes.rows) {
      const rec = breakdownByPost.get(r.post_id) ?? this.emptyReactionBreakdown();
      rec[r.reaction_type] = Number(r.cnt ?? 0);
      breakdownByPost.set(r.post_id, rec);
    }

    const viewerReactByPost = new Map(viewerReactRes.rows.map((r) => [r.post_id, r.reaction_type]));
    const viewerBookmarkSet = new Set(viewerBookmarkRes.rows.map((r) => r.post_id));

    return rows.map((p) => ({
      id: p.id,
      author_user_id: p.author_user_id,
      author_identity: p.author_identity,
      author_organization_id: p.author_organization_id,
      author_branch_id: p.author_branch_id,
      author_name: p.author_name_snapshot,
      author_handle: p.author_handle_snapshot,
      author_role: p.author_role_snapshot,
      author_avatar_url: p.author_avatar_url,
      author_org_name: p.author_org_name_snapshot,
      author_org_slug: p.author_org_slug_snapshot,
      author_branch_name: p.author_branch_name_snapshot,
      author_branch_code: p.author_branch_code_snapshot,
      author_branch_city: p.author_branch_city_snapshot,
      author_store_href:
        p.author_org_slug_snapshot && p.author_branch_code_snapshot
          ? `/stores/${p.author_org_slug_snapshot}/${p.author_branch_code_snapshot}`
          : null,
      is_verified_vet: p.is_verified_vet,
      is_verified_business: p.is_verified_business,
      category: p.category,
      content: p.content,
      hashtags: tagsByPost.get(p.id) ?? [],
      city_label: p.city_label,
      tagged_branch_id: p.tagged_branch_id,
      tagged_branch_name: p.tagged_branch_name,
      tagged_branch_href: p.tagged_branch_href,
      pet_tag: (p.pet_tag_json as CommunityPetTag | null) ?? null,
      structured_meta: (p.structured_meta_json as CommunityStructuredMeta | null) ?? null,
      case_status: p.case_status,
      is_sensitive_medical: p.is_sensitive_medical,
      comments_policy: p.comments_policy,
      is_pinned: p.is_pinned,
      repost_of_post_id: p.repost_of_post_id,
      repost_of: p.repost_of_post_id ? (repostsMap.get(p.repost_of_post_id) ?? null) : null,
      media: mediaByPost.get(p.id) ?? [],
      poll: pollsMap.get(p.id) ?? null,
      reactions_count: Number(p.reactions_count ?? 0),
      reaction_breakdown: breakdownByPost.get(p.id) ?? this.emptyReactionBreakdown(),
      comments_count: Number(p.comments_count ?? 0),
      reposts_count: Number(p.reposts_count ?? 0),
      bookmarks_count: Number(p.bookmarks_count ?? 0),
      viewer_reaction: viewerReactByPost.get(p.id) ?? null,
      viewer_bookmarked: viewerBookmarkSet.has(p.id),
      viewer_is_author: Boolean(
        viewerUserId &&
          (p.author_identity === 'BUSINESS'
            ? this.matchesBusinessScope(bizScope, p.author_organization_id, p.author_branch_id)
            : viewerUserId === p.author_user_id),
      ),
      created_at: p.created_at.toISOString(),
      updated_at: p.updated_at.toISOString(),
    }));
  }

  private async hydratePolls(
    postIds: string[],
    viewerUserId: string | null,
  ): Promise<Map<string, CommunityPollView>> {
    const map = new Map<string, CommunityPollView>();
    if (postIds.length === 0) return map;
    const pollRes = await this.prisma.queryGlobal<{
      id: string;
      post_id: string;
      question: string;
      ends_at: Date;
      total_votes: number;
    }>(
      `SELECT id, post_id, question, ends_at, total_votes
       FROM community_polls WHERE post_id = ANY($1::uuid[])`,
      [postIds],
    );
    if (pollRes.rows.length === 0) return map;
    const pollIds = pollRes.rows.map((p) => p.id);
    const [optRes, voteRes] = await Promise.all([
      this.prisma.queryGlobal<{
        id: string;
        poll_id: string;
        label: string;
        votes_count: number;
        sort_order: number;
      }>(
        `SELECT id, poll_id, label, votes_count, sort_order
         FROM community_poll_options WHERE poll_id = ANY($1::uuid[]) ORDER BY sort_order ASC`,
        [pollIds],
      ),
      viewerUserId
        ? this.prisma.queryGlobal<{ poll_id: string; option_id: string }>(
            `SELECT poll_id, option_id FROM community_poll_votes
             WHERE user_id = $1::uuid AND poll_id = ANY($2::uuid[])`,
            [viewerUserId, pollIds],
          )
        : Promise.resolve({ rows: [] }),
    ]);

    const voteByPoll = new Map(voteRes.rows.map((v) => [v.poll_id, v.option_id]));
    const optsByPoll = new Map<string, typeof optRes.rows>();
    for (const o of optRes.rows) {
      const arr = optsByPoll.get(o.poll_id) ?? [];
      arr.push(o);
      optsByPoll.set(o.poll_id, arr);
    }

    for (const p of pollRes.rows) {
      const total = Number(p.total_votes ?? 0);
      const opts = (optsByPoll.get(p.id) ?? []).map((o) => ({
        id: o.id,
        label: o.label,
        votes_count: Number(o.votes_count ?? 0),
        percentage: total > 0 ? Math.round((Number(o.votes_count ?? 0) / total) * 100) : 0,
      }));
      map.set(p.post_id, {
        id: p.id,
        question: p.question,
        ends_at: p.ends_at.toISOString(),
        is_expired: p.ends_at.getTime() < Date.now(),
        total_votes: total,
        viewer_voted_option_id: voteByPoll.get(p.id) ?? null,
        options: opts,
      });
    }
    return map;
  }

  private async hydrateRepostSummaries(
    repostIds: string[],
    viewerUserId: string | null,
  ): Promise<Map<string, CommunityPostSummaryForRepost>> {
    const map = new Map<string, CommunityPostSummaryForRepost>();
    if (repostIds.length === 0) return map;
    const [postsRes, mediaRes] = await Promise.all([
      this.prisma.queryGlobal<PostDbRow>(
        `SELECT ${POST_SELECT_COLS} FROM community_posts p
         WHERE p.id = ANY($1::uuid[])
           AND p.visibility_status = 'ACTIVE'
           AND (
             $2::uuid IS NULL
             OR NOT EXISTS (
               SELECT 1 FROM community_blocks b
               WHERE (b.blocker_user_id = $2::uuid AND b.blocked_user_id = p.author_user_id)
                  OR (b.blocker_user_id = p.author_user_id AND b.blocked_user_id = $2::uuid)
             )
           )`,
        [repostIds, viewerUserId],
      ),
      this.prisma.queryGlobal<{
        id: string;
        post_id: string;
        media_type: 'IMAGE' | 'VIDEO';
        url: string;
        mime_type: string;
        alt_text: string | null;
        duration_seconds: string | null;
        sort_order: number;
      }>(
        `SELECT id, post_id, media_type, url, mime_type, alt_text, duration_seconds::text, sort_order
         FROM community_post_media WHERE post_id = ANY($1::uuid[]) ORDER BY sort_order ASC`,
        [repostIds],
      ),
    ]);
    const mediaByPost = new Map<string, CommunityPostMediaView[]>();
    for (const m of mediaRes.rows) {
      const list = mediaByPost.get(m.post_id) ?? [];
      list.push({
        id: m.id,
        media_type: m.media_type,
        url: m.url,
        mime_type: m.mime_type,
        alt_text: m.alt_text,
        duration_seconds: m.duration_seconds ? Number(m.duration_seconds) : null,
        sort_order: m.sort_order,
      });
      mediaByPost.set(m.post_id, list);
    }
    for (const p of postsRes.rows) {
      map.set(p.id, {
        id: p.id,
        author_identity: p.author_identity,
        author_name: p.author_name_snapshot,
        author_handle: p.author_handle_snapshot,
        author_role: p.author_role_snapshot,
        author_org_name: p.author_org_name_snapshot,
        author_branch_name: p.author_branch_name_snapshot,
        is_verified_vet: p.is_verified_vet,
        is_verified_business: p.is_verified_business,
        category: p.category,
        content: p.content,
        media: (mediaByPost.get(p.id) ?? []).slice(0, 2),
        created_at: p.created_at.toISOString(),
      });
    }
    return map;
  }

  private emptyReactionBreakdown(): Record<CommunityReactionType, number> {
    const out = {} as Record<CommunityReactionType, number>;
    for (const r of COMMUNITY_REACTIONS) out[r] = 0;
    return out;
  }

  private async getReactionBreakdownForPost(
    postId: string,
  ): Promise<Record<CommunityReactionType, number>> {
    const res = await this.prisma.queryGlobal<{
      reaction_type: CommunityReactionType;
      cnt: number;
    }>(
      `SELECT reaction_type, COUNT(*)::int AS cnt FROM community_reactions WHERE post_id = $1::uuid GROUP BY reaction_type`,
      [postId],
    );
    const out = this.emptyReactionBreakdown();
    for (const r of res.rows) out[r.reaction_type] = Number(r.cnt ?? 0);
    return out;
  }

  private matchesBusinessScope(
    scope: { orgWideIds: Set<string>; branchIds: Set<string> } | null,
    orgId: string | null,
    branchId: string | null,
  ): boolean {
    if (!scope || !orgId) return false;
    if (branchId) {
      return scope.branchIds.has(branchId);
    }
    return scope.orgWideIds.has(orgId);
  }

  private async resolveAuthorHandleOwner(
    handleLower: string,
  ): Promise<{ kind: 'USER' | 'BRANCH'; id: string } | null> {
    const regRes = await this.prisma.queryGlobal<{
      owner_type: 'USER' | 'BRANCH';
      owner_user_id: string | null;
      owner_branch_id: string | null;
    }>(
      `SELECT owner_type, owner_user_id, owner_branch_id
       FROM community_handle_registry
       WHERE handle_lower = $1
       LIMIT 1`,
      [handleLower],
    );
    const reg = regRes.rows[0];
    if (reg?.owner_type === 'USER' && reg.owner_user_id) {
      const activeUser = await this.prisma.queryGlobal<{ id: string }>(
        `SELECT id FROM users WHERE id = $1::uuid AND is_active = true LIMIT 1`,
        [reg.owner_user_id],
      );
      return activeUser.rows[0] ? { kind: 'USER', id: reg.owner_user_id } : null;
    }
    if (reg?.owner_type === 'BRANCH' && reg.owner_branch_id) {
      const listedBranch = await this.prisma.withPublicDirectoryTransaction(async (client) => {
        const r = await client.query<{ branch_id: string }>(
          `SELECT bpp.branch_id
           FROM branch_public_profiles bpp
           JOIN organizations o ON o.id = bpp.organization_id
           WHERE bpp.branch_id = $1::uuid
             AND bpp.is_listed = true
             AND o.status = 'ACTIVE'
             AND o.deleted_at IS NULL
           LIMIT 1`,
          [reg.owner_branch_id],
        );
        return r.rows[0] ?? null;
      });
      return listedBranch ? { kind: 'BRANCH', id: reg.owner_branch_id } : null;
    }

    // Fallback: cek users lalu branch_public_profiles (is_listed = true)
    const userRes = await this.prisma.queryGlobal<{ id: string }>(
      `SELECT id FROM users WHERE lower(community_handle) = $1 AND is_active = true LIMIT 1`,
      [handleLower],
    );
    if (userRes.rows[0]) {
      return { kind: 'USER', id: userRes.rows[0].id };
    }
    const branchRes = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const r = await client.query<{ branch_id: string }>(
        `SELECT bpp.branch_id
         FROM branch_public_profiles bpp
         JOIN organizations o ON o.id = bpp.organization_id
         WHERE lower(bpp.community_handle) = $1
           AND bpp.is_listed = true
           AND o.status = 'ACTIVE'
           AND o.deleted_at IS NULL
         LIMIT 1`,
        [handleLower],
      );
      return r.rows[0] ?? null;
    });
    if (branchRes) {
      return { kind: 'BRANCH', id: branchRes.branch_id };
    }
    return null;
  }

  private async requireActivePostBasic(postId: string) {
    const res = await this.prisma.queryGlobal<{
      id: string;
      author_user_id: string;
      comments_policy: string;
      repost_of_post_id: string | null;
      author_identity: 'PERSONAL' | 'BUSINESS';
      author_organization_id: string | null;
      author_branch_id: string | null;
      category: CommunityCategory;
    }>(
      `SELECT id, author_user_id, comments_policy, repost_of_post_id,
              author_identity, author_organization_id, author_branch_id, category
       FROM community_posts WHERE id = $1::uuid AND visibility_status = 'ACTIVE' LIMIT 1`,
      [postId],
    );
    if (!res.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Postingan komunitas tidak ditemukan.',
      });
    }
    return res.rows[0];
  }

  private async requireOwnedActivePost(auth: AuthContext, postId: string) {
    const post = await this.requireActivePostBasic(postId);
    if (auth.principalType === 'PLATFORM_ADMIN') {
      return post;
    }
    if (post.author_identity === 'BUSINESS') {
      const canManage = await this.identity.canUserManageBusinessPost(
        auth.userId,
        post.author_organization_id,
        post.author_branch_id,
      );
      if (!canManage) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message:
            'Hanya staf aktif yang memiliki izin pada cabang resmi ini yang dapat mengelola postingan bisnis.',
        });
      }
      return post;
    }
    if (post.author_user_id !== auth.userId) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda hanya dapat mengubah atau menghapus postingan milik sendiri.',
      });
    }
    return post;
  }

  private async isBlockedBetween(userA: string, userB: string): Promise<boolean> {
    if (userA === userB) return false;
    const res = await this.prisma.queryGlobal<{ blocked: boolean }>(
      `SELECT EXISTS(
         SELECT 1 FROM community_blocks
         WHERE (blocker_user_id = $1::uuid AND blocked_user_id = $2::uuid)
            OR (blocker_user_id = $2::uuid AND blocked_user_id = $1::uuid)
       ) AS blocked`,
      [userA, userB],
    );
    return Boolean(res.rows[0]?.blocked);
  }

  private async dispatchMentionNotifications(params: {
    handles: string[];
    actorUserId: string;
    actorName: string;
    actorHandle: string;
    postId: string;
    commentId?: string;
    excerpt: string;
  }): Promise<string[]> {
    if (params.handles.length === 0) return [];
    const normalizedHandles = [
      ...new Set(params.handles.map((h) => h.trim().toLowerCase()).filter(Boolean)),
    ];
    if (normalizedHandles.length === 0) return [];

    const mentionedUserIds: string[] = [];
    const users = await this.prisma.queryGlobal<{ id: string }>(
      `SELECT id FROM users WHERE lower(community_handle) = ANY($1::text[]) AND is_active = true`,
      [normalizedHandles],
    );
    for (const u of users.rows) {
      mentionedUserIds.push(u.id);
      await this.socialNotifications.notifyUser({
        recipientUserId: u.id,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
        actorHandle: params.actorHandle,
        type: 'MENTION',
        postId: params.postId,
        commentId: params.commentId,
        targetHref: `/community/post/${params.postId}`,
        excerpt: params.excerpt,
      });
    }

    const mentionedBranches = await this.prisma.withPublicDirectoryTransaction(async (client) => {
      const res = await client.query<{
        organization_id: string;
        branch_id: string;
        branch_name: string;
        org_name: string;
        community_handle: string;
      }>(
        `SELECT bpp.organization_id, bpp.branch_id, bpp.branch_name, bpp.org_name, bpp.community_handle
         FROM branch_public_profiles bpp
         JOIN organizations o ON o.id = bpp.organization_id
         WHERE lower(bpp.community_handle) = ANY($1::text[])
           AND bpp.is_listed = true
           AND o.status = 'ACTIVE'
           AND o.deleted_at IS NULL`,
        [normalizedHandles],
      );
      return res.rows;
    });

    for (const br of mentionedBranches) {
      await this.socialNotifications.notifyBranchStaff({
        organizationId: br.organization_id,
        branchId: br.branch_id,
        actorUserId: params.actorUserId,
        subject: `@${params.actorHandle} menyebut cabang Anda di Komunitas`,
        body: `${params.actorName} menyebut @${br.community_handle}: "${params.excerpt}"`,
        idempotencyKey: `community-mention:${params.commentId ?? params.postId}:${br.branch_id}`,
        eventTitle: 'Sebutan Baru di Komunitas',
        eventMessage: `${params.actorName} menyebut @${br.community_handle}`,
      });
    }

    return mentionedUserIds;
  }
}
