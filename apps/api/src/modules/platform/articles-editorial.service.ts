import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  parsePaginationQuery,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { parseCookieHeader, verifyAccessJwt } from '../../common/security/crypto.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../queue/redis.service';
import { AuditService } from '../audit/audit.service';
import { BranchShowcaseService } from '../ecommerce/branch-showcase.service';
import { SocialNotificationsService } from '../notifications/social-notifications.service';
import {
  assertPetParentCategoryAllowed,
  estimateReadingMinutes,
  normalizeSpeciesTag,
  PET_PARENT_ALLOWED_CATEGORIES,
  resolveArticleContentPayload,
  type ArticleAuthorType,
  type ArticleModerationStatus,
  type ArticleSpeciesTag,
} from './article-richtext.util';
import type {
  CreateBusinessArticleDto,
  CreatePetParentArticleDto,
  ModerateArticleDto,
  ReportGuideArticleDto,
  ResolveArticleReportDto,
  UpdateBusinessArticleDto,
  UpdatePetParentArticleDto,
  UploadArticleMediaDto,
} from './articles-editorial.dto';
import {
  CHECK_LISTED_BRANCHES_BY_IDS_SQL,
  CHECK_VIEWER_ARTICLE_INTERACTION_SQL,
  COUNT_ARTICLE_REPORTS_SQL,
  COUNT_ORG_ARTICLES_SQL,
  COUNT_PET_PARENT_ARTICLES_SQL,
  COUNT_PUBLIC_ARTICLES_ENRICHED_SQL,
  DELETE_ARTICLE_BOOKMARK_SQL,
  DELETE_ARTICLE_LIKE_SQL,
  FIND_ACTIVE_SESSION_FOR_OPTIONAL_AUTH_SQL,
  FIND_ARTICLE_FULL_BY_ID_SQL,
  FIND_ORG_FOR_ARTICLE_ATTR_SQL,
  FIND_PUBLIC_ARTICLE_BY_SLUG_ENRICHED_SQL,
  FIND_USER_BASIC_AND_VERIFICATION_SQL,
  FIND_USER_LIKED_ARTICLE_IDS_SQL,
  FIND_USER_ORG_PRIMARY_ROLE_SQL,
  INCREMENT_ARTICLE_VIEWS_SQL,
  INSERT_ARTICLE_BOOKMARK_SQL,
  INSERT_ARTICLE_LIKE_SQL,
  INSERT_ARTICLE_REPORT_SQL,
  INSERT_EDITORIAL_ARTICLE_SQL,
  LIST_ARTICLE_REPORTS_SQL,
  LIST_ORG_ARTICLES_SQL,
  LIST_ORG_BRANCHES_FOR_ARTICLE_SQL,
  LIST_PET_PARENT_ARTICLES_SQL,
  LIST_PUBLIC_ARTICLES_ENRICHED_SQL,
  LIST_USER_BOOKMARKED_ARTICLES_SQL,
  MODERATE_ARTICLE_SQL,
  RESOLVE_ARTICLE_REPORT_SQL,
  SYNC_ARTICLE_BOOKMARKS_COUNT_SQL,
  SYNC_ARTICLE_LIKES_COUNT_SQL,
  TOGGLE_ARTICLE_BOOKMARK_CHECK_SQL,
  TOGGLE_ARTICLE_LIKE_CHECK_SQL,
  UPDATE_EDITORIAL_ARTICLE_SQL,
  UPDATE_ORG_AUTO_PUBLISH_ARTICLES_SQL,
  COUNT_USER_BOOKMARKED_ARTICLES_SQL,
} from './articles-editorial.queries';
import { DELETE_CMS_ARTICLE_SQL } from './platform-cms.queries';
import type { CmsArticleFaq, CmsArticleSection } from './platform-cms.types';
import {
  validateArticleFaqs,
  validateArticleKeywords,
  validateSafeCoverImageUrl,
} from './platform-cms.validators';

export interface EditorialArticleRow {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  reading_minutes: number;
  cover_image_url: string | null;
  target_discover_href: string;
  target_discover_label: string;
  recommended_business_type: string;
  keywords_json: unknown;
  sections_json: unknown;
  faqs_json: unknown;
  content_json: unknown;
  content_html: string | null;
  author_type: ArticleAuthorType;
  author_user_id: string | null;
  author_organization_id: string | null;
  author_branch_id: string | null;
  author_name: string | null;
  author_role: string | null;
  author_org_slug: string | null;
  author_org_name: string | null;
  author_org_logo_url: string | null;
  author_branch_code: string | null;
  author_branch_name: string | null;
  author_branch_city: string | null;
  author_avatar_url: string | null;
  author_pet_name: string | null;
  species_tag: ArticleSpeciesTag;
  moderation_status: ArticleModerationStatus;
  moderation_note: string | null;
  reviewed_by_user_id: string | null;
  reviewed_at: Date | null;
  views_count: number;
  likes_count: number;
  bookmarks_count: number;
  is_published: boolean;
  published_at: Date;
  created_at: Date;
  updated_at: Date;
}

export interface EditorialArticleView {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  reading_minutes: number;
  cover_image_url: string | null;
  target_discover_href: string;
  target_discover_label: string;
  recommended_business_type: string;
  keywords: string[];
  sections: CmsArticleSection[];
  faqs: CmsArticleFaq[];
  content_json: Record<string, unknown> | null;
  content_html: string | null;
  author_type: ArticleAuthorType;
  author_user_id: string | null;
  author_organization_id: string | null;
  author_branch_id: string | null;
  author_name: string | null;
  author_role: string | null;
  author_org_slug: string | null;
  author_org_name: string | null;
  author_org_logo_url: string | null;
  author_branch_code: string | null;
  author_branch_name: string | null;
  author_branch_city: string | null;
  author_branch_is_listed: boolean;
  author_avatar_url: string | null;
  author_pet_name: string | null;
  species_tag: ArticleSpeciesTag;
  moderation_status: ArticleModerationStatus;
  moderation_note: string | null;
  reviewed_at: string | null;
  views_count: number;
  likes_count: number;
  bookmarks_count: number;
  viewer_liked?: boolean;
  viewer_bookmarked?: boolean;
  is_published: boolean;
  published_at: string;
  created_at: string;
  updated_at: string;
}

const ROLE_LABELS_ID: Record<string, string> = {
  VETERINARIAN: 'Dokter Hewan',
  ORG_OWNER: 'Pemilik Bisnis',
  BRANCH_MANAGER: 'Manajer Cabang',
  PHARMACIST: 'Apoteker Veteriner',
  VET_NURSE: 'Paramedis Veteriner',
  GROOMER: 'Groomer Profesional',
  RECEPTIONIST: 'Layanan Pelanggan',
  INVENTORY_MANAGER: 'Manajer Inventaris',
  CASHIER: 'Kasir',
};

function slugifyArticleTitle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110);
}

@Injectable()
export class ArticlesEditorialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly showcase: BranchShowcaseService,
    private readonly config: AppConfigService,
    private readonly authCache: AuthCacheService,
    private readonly redis: RedisService,
    private readonly socialNotifications: SocialNotificationsService,
  ) {}

  async tryResolveOptionalUserId(req: {
    headers?: Record<string, string | string[] | undefined>;
  }): Promise<string | null> {
    try {
      const authHeader = req.headers?.authorization;
      const bearerRaw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
      let token: string | null = null;
      if (bearerRaw && bearerRaw.toLowerCase().startsWith('bearer ')) {
        token = bearerRaw.slice(7).trim();
      } else {
        const cookieHeader = req.headers?.cookie;
        const rawCookie = Array.isArray(cookieHeader) ? cookieHeader[0] : cookieHeader;
        if (rawCookie) {
          const cookies = parseCookieHeader(rawCookie);
          token = cookies['pc_access'] ?? null;
        }
      }
      if (!token) return null;
      const payload = verifyAccessJwt(token, this.config.get('JWT_ACCESS_SECRET'));
      if (!payload?.sub || !payload.sid) return null;

      if (await this.authCache.isSessionMarkedRevoked(payload.sid)) {
        return null;
      }

      const sessionRes = await this.prisma.queryGlobal<{
        revoked_at: Date | null;
        expires_at: Date;
        is_active: boolean;
      }>(FIND_ACTIVE_SESSION_FOR_OPTIONAL_AUTH_SQL, [payload.sid, payload.sub]);
      const session = sessionRes.rows[0];
      if (
        !session ||
        session.revoked_at !== null ||
        session.expires_at.getTime() <= Date.now() ||
        !session.is_active
      ) {
        return null;
      }

      return payload.sub;
    } catch {
      return null;
    }
  }

  private async resolveListedBranchIds(rows: EditorialArticleRow[]): Promise<Set<string>> {
    const ids = [
      ...new Set(
        rows
          .map((r) => r.author_branch_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (ids.length === 0) return new Set();

    const listedSet = new Set<string>();
    const byOrg = new Map<string, string[]>();
    for (const r of rows) {
      if (r.author_branch_id && r.author_organization_id) {
        const arr = byOrg.get(r.author_organization_id) ?? [];
        if (!arr.includes(r.author_branch_id)) arr.push(r.author_branch_id);
        byOrg.set(r.author_organization_id, arr);
      }
    }
    for (const [orgId, branchIds] of byOrg.entries()) {
      const found = await this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<{ branch_id: string }>(CHECK_LISTED_BRANCHES_BY_IDS_SQL, [
          branchIds,
        ]);
        return res.rows.map((row) => row.branch_id);
      });
      for (const bid of found) listedSet.add(bid);
    }
    return listedSet;
  }

  mapRow(
    row: EditorialArticleRow,
    listedBranchIds: Set<string>,
    viewer?: { liked: boolean; bookmarked: boolean },
  ): EditorialArticleView {
    const keywords = Array.isArray(row.keywords_json)
      ? row.keywords_json.filter((k): k is string => typeof k === 'string')
      : [];
    const sections = Array.isArray(row.sections_json)
      ? (row.sections_json as CmsArticleSection[])
      : [];
    const faqs = Array.isArray(row.faqs_json) ? (row.faqs_json as CmsArticleFaq[]) : [];
    const contentJson =
      row.content_json && typeof row.content_json === 'object' && !Array.isArray(row.content_json)
        ? (row.content_json as Record<string, unknown>)
        : null;

    const branchListed = row.author_branch_id
      ? listedBranchIds.has(row.author_branch_id)
      : Boolean(row.author_org_slug && row.author_branch_code);

    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      category: row.category,
      reading_minutes: row.reading_minutes,
      cover_image_url: row.cover_image_url,
      target_discover_href: row.target_discover_href,
      target_discover_label: row.target_discover_label,
      recommended_business_type: row.recommended_business_type,
      keywords,
      sections,
      faqs,
      content_json: contentJson,
      content_html: row.content_html,
      author_type: row.author_type ?? 'PLATFORM',
      author_user_id: row.author_user_id,
      author_organization_id: row.author_organization_id,
      author_branch_id: row.author_branch_id,
      author_name: row.author_name,
      author_role: row.author_role,
      author_org_slug: row.author_org_slug,
      author_org_name: row.author_org_name,
      author_org_logo_url: row.author_org_logo_url,
      author_branch_code: row.author_branch_code,
      author_branch_name: row.author_branch_name,
      author_branch_city: row.author_branch_city,
      author_branch_is_listed: branchListed,
      author_avatar_url: row.author_avatar_url,
      author_pet_name: row.author_pet_name,
      species_tag: row.species_tag ?? 'ALL',
      moderation_status: row.moderation_status ?? (row.is_published ? 'PUBLISHED' : 'DRAFT'),
      moderation_note: row.moderation_note,
      reviewed_at: row.reviewed_at ? row.reviewed_at.toISOString() : null,
      views_count: Number(row.views_count ?? 0),
      likes_count: Number(row.likes_count ?? 0),
      bookmarks_count: Number(row.bookmarks_count ?? 0),
      ...(viewer ? { viewer_liked: viewer.liked, viewer_bookmarked: viewer.bookmarked } : {}),
      is_published: row.is_published,
      published_at: row.published_at.toISOString(),
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    };
  }

  // ==================== MEDIA UPLOAD ====================

  async uploadArticleMedia(auth: AuthContext, dto: UploadArticleMediaDto) {
    if (auth.principalType !== 'PLATFORM_ADMIN') {
      await this.assertEmailVerified(auth.userId);
    }
    await this.enforceUserRateLimit({
      action: 'guide-media-upload-10m',
      userId: auth.userId,
      limit: auth.principalType === 'PLATFORM_ADMIN' ? 60 : 20,
      windowSeconds: 600,
      message: 'Terlalu banyak unggahan media artikel dalam waktu singkat.',
    });
    if (auth.principalType !== 'PLATFORM_ADMIN') {
      await this.enforceUserRateLimit({
        action: 'guide-media-upload-day',
        userId: auth.userId,
        limit: 100,
        windowSeconds: 86_400,
        message: 'Batas kuota harian unggahan media artikel Anda telah tercapai.',
      });
    }
    const uploaded = await this.showcase.uploadGlobalPublicImage({
      ownerUserId: auth.userId,
      folder: 'guide-media',
      dataUrl: dto.data_url,
    });
    return {
      asset_id: uploaded.assetId,
      url: uploaded.signedUrl,
      mime_type: uploaded.mimeType,
      size_bytes: uploaded.sizeBytes,
    };
  }

  // ==================== PUBLIC /guides ====================

  async listPublicArticles(query: {
    category?: string;
    author_type?: string;
    species_tag?: string;
    org_slug?: string;
    sort?: string;
    q?: string;
    page?: string;
    page_size?: string;
  } = {}): Promise<EnvelopedPayload<EditorialArticleView[]>> {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 12,
      maxPageSize: 100,
    });
    const cat = query.category?.trim() || null;
    const authorType = query.author_type?.trim().toUpperCase() || null;
    const speciesTag =
      query.species_tag?.trim().toUpperCase() && query.species_tag.trim().toUpperCase() !== 'ALL'
        ? query.species_tag.trim().toUpperCase()
        : null;
    const orgSlug = query.org_slug?.trim() || null;
    const search = query.q?.trim() || null;
    const sort = query.sort?.trim().toLowerCase() === 'popular' ? 'popular' : 'latest';

    const countRes = await this.prisma.queryGlobal<{ total: number }>(
      COUNT_PUBLIC_ARTICLES_ENRICHED_SQL,
      [cat, authorType, speciesTag, orgSlug, search],
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
    const safePage = Math.min(pag.page, totalPages);
    const safeOffset = (safePage - 1) * pag.pageSize;

    const res = await this.prisma.queryGlobal<EditorialArticleRow>(
      LIST_PUBLIC_ARTICLES_ENRICHED_SQL,
      [cat, authorType, speciesTag, orgSlug, search, sort, pag.pageSize, safeOffset],
    );
    const listedBranchIds = await this.resolveListedBranchIds(res.rows);
    return envelopedPaginated(
      res.rows.map((r) => this.mapRow(r, listedBranchIds)),
      safePage,
      pag.pageSize,
      total,
    );
  }

  async getPublicArticleBySlug(
    slug: string,
    viewerUserId: string | null,
  ): Promise<EditorialArticleView> {
    const res = await this.prisma.queryGlobal<EditorialArticleRow>(
      FIND_PUBLIC_ARTICLE_BY_SLUG_ENRICHED_SQL,
      [slug.trim()],
    );
    const row = res.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Artikel panduan tidak ditemukan.',
      });
    }

    // Best-effort increment views_count
    void this.prisma.queryGlobal(INCREMENT_ARTICLE_VIEWS_SQL, [row.id]).catch(() => undefined);

    const listedBranchIds = await this.resolveListedBranchIds([row]);
    let viewer = { liked: false, bookmarked: false };
    if (viewerUserId) {
      const vRes = await this.prisma.queryGlobal<{ liked: boolean; bookmarked: boolean }>(
        CHECK_VIEWER_ARTICLE_INTERACTION_SQL,
        [row.id, viewerUserId],
      );
      if (vRes.rows[0]) {
        viewer = {
          liked: Boolean(vRes.rows[0].liked),
          bookmarked: Boolean(vRes.rows[0].bookmarked),
        };
      }
    }
    return this.mapRow(
      { ...row, views_count: Number(row.views_count ?? 0) + 1 },
      listedBranchIds,
      viewer,
    );
  }

  // ==================== READER INTERACTIONS ====================

  async toggleLike(auth: AuthContext, slug: string) {
    const art = await this.requirePublishedArticleBySlug(slug);
    const existing = await this.prisma.queryGlobal(TOGGLE_ARTICLE_LIKE_CHECK_SQL, [
      art.id,
      auth.userId,
    ]);
    let liked = false;
    if (existing.rows.length > 0) {
      await this.prisma.queryGlobal(DELETE_ARTICLE_LIKE_SQL, [art.id, auth.userId]);
      liked = false;
    } else {
      await this.prisma.queryGlobal(INSERT_ARTICLE_LIKE_SQL, [art.id, auth.userId]);
      liked = true;
    }
    const sync = await this.prisma.queryGlobal<{ likes_count: number }>(
      SYNC_ARTICLE_LIKES_COUNT_SQL,
      [art.id],
    );
    if (liked && art.author_user_id && art.author_user_id !== auth.userId) {
      const actorHandleRes = await this.prisma
        .queryGlobal<{ community_handle: string | null }>(
          `SELECT community_handle FROM users WHERE id = $1::uuid LIMIT 1`,
          [auth.userId],
        )
        .catch(() => ({ rows: [] as Array<{ community_handle: string | null }> }));
      const actorHandle = actorHandleRes.rows[0]?.community_handle ?? 'pawrent';
      await this.socialNotifications.notifyUser({
        recipientUserId: art.author_user_id,
        actorUserId: auth.userId,
        actorName: auth.fullName,
        actorHandle,
        type: 'ARTICLE_LIKE',
        articleId: art.id,
        articleSlug: art.slug,
        targetHref: `/guides/${art.slug}`,
        excerpt: `Menyukai artikel Anda "${art.title}"`,
      });
    }
    return { liked, likes_count: Number(sync.rows[0]?.likes_count ?? 0) };
  }

  async toggleBookmark(auth: AuthContext, slug: string) {
    const art = await this.requirePublishedArticleBySlug(slug);
    const existing = await this.prisma.queryGlobal(TOGGLE_ARTICLE_BOOKMARK_CHECK_SQL, [
      art.id,
      auth.userId,
    ]);
    let bookmarked = false;
    if (existing.rows.length > 0) {
      await this.prisma.queryGlobal(DELETE_ARTICLE_BOOKMARK_SQL, [art.id, auth.userId]);
      bookmarked = false;
    } else {
      await this.prisma.queryGlobal(INSERT_ARTICLE_BOOKMARK_SQL, [art.id, auth.userId]);
      bookmarked = true;
    }
    const sync = await this.prisma.queryGlobal<{ bookmarks_count: number }>(
      SYNC_ARTICLE_BOOKMARKS_COUNT_SQL,
      [art.id],
    );
    return { bookmarked, bookmarks_count: Number(sync.rows[0]?.bookmarks_count ?? 0) };
  }

  async listMyBookmarks(auth: AuthContext, query: { page?: string; page_size?: string } = {}) {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 12,
      maxPageSize: 50,
    });
    const countRes = await this.prisma.queryGlobal<{ total: number }>(
      COUNT_USER_BOOKMARKED_ARTICLES_SQL,
      [auth.userId],
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
    const safePage = Math.min(pag.page, totalPages);
    const res = await this.prisma.queryGlobal<EditorialArticleRow>(
      LIST_USER_BOOKMARKED_ARTICLES_SQL,
      [auth.userId, pag.pageSize, (safePage - 1) * pag.pageSize],
    );
    const listedBranchIds = await this.resolveListedBranchIds(res.rows);
    const likedIds = new Set<string>();
    if (res.rows.length > 0) {
      const likeRes = await this.prisma.queryGlobal<{ article_id: string }>(
        FIND_USER_LIKED_ARTICLE_IDS_SQL,
        [auth.userId, res.rows.map((r) => r.id)],
      );
      for (const likeRow of likeRes.rows) {
        likedIds.add(likeRow.article_id);
      }
    }
    return envelopedPaginated(
      res.rows.map((r) =>
        this.mapRow(r, listedBranchIds, { liked: likedIds.has(r.id), bookmarked: true }),
      ),
      safePage,
      pag.pageSize,
      total,
    );
  }

  async reportArticle(auth: AuthContext, slug: string, dto: ReportGuideArticleDto) {
    const art = await this.requirePublishedArticleBySlug(slug);
    try {
      const res = await this.prisma.queryGlobal<{
        id: string;
        article_id: string;
        reason: string;
        details: string | null;
        status: string;
        created_at: Date;
      }>(INSERT_ARTICLE_REPORT_SQL, [
        art.id,
        auth.userId,
        dto.reason,
        dto.details?.trim() || null,
      ]);
      const created = res.rows[0]!;
      return {
        id: created.id,
        article_id: created.article_id,
        reason: created.reason,
        status: created.status,
        created_at: created.created_at.toISOString(),
      };
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: 'Anda sudah melaporkan artikel ini dan laporan masih dalam peninjauan.',
        });
      }
      throw err;
    }
  }

  // ==================== BUSINESS WORKSPACE ARTICLES ====================

  async getBusinessArticleWorkspaceMeta(auth: AuthContext) {
    const orgId = auth.organizationId!;
    const [orgRes, branches] = await Promise.all([
      this.prisma.queryGlobal<{
        id: string;
        name: string;
        slug: string;
        business_type: string;
        auto_publish_articles: boolean;
      }>(FIND_ORG_FOR_ARTICLE_ATTR_SQL, [orgId]),
      this.listAccessibleOrgBranches(auth),
    ]);
    const org = orgRes.rows[0];
    return {
      organization_id: orgId,
      organization_name: org?.name ?? '',
      organization_slug: org?.slug ?? '',
      auto_publish_articles: Boolean(org?.auto_publish_articles),
      branches,
    };
  }

  async listBusinessArticles(
    auth: AuthContext,
    query: { moderation_status?: string; q?: string; page?: string; page_size?: string } = {},
  ) {
    const orgId = auth.organizationId!;
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 12,
      maxPageSize: 50,
    });
    const modStatus = query.moderation_status?.trim().toUpperCase() || null;
    const search = query.q?.trim() || null;

    const countRes = await this.prisma.queryGlobal<{ total: number }>(COUNT_ORG_ARTICLES_SQL, [
      orgId,
      modStatus,
      search,
    ]);
    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
    const safePage = Math.min(pag.page, totalPages);

    const res = await this.prisma.queryGlobal<EditorialArticleRow>(LIST_ORG_ARTICLES_SQL, [
      orgId,
      modStatus,
      search,
      pag.pageSize,
      (safePage - 1) * pag.pageSize,
    ]);
    const listedBranchIds = await this.resolveListedBranchIds(res.rows);
    return envelopedPaginated(
      res.rows.map((r) => this.mapRow(r, listedBranchIds)),
      safePage,
      pag.pageSize,
      total,
    );
  }

  async createBusinessArticle(
    auth: AuthContext,
    dto: CreateBusinessArticleDto,
    correlationId?: string,
  ): Promise<EditorialArticleView> {
    const orgId = auth.organizationId!;
    const { org, user, roleLabel, branch } = await this.resolveBusinessAuthorContext(
      auth,
      dto.branch_id ?? null,
    );

    const { contentJson, contentHtml } = resolveArticleContentPayload({
      contentJson: dto.content_json,
      contentHtml: dto.content_html,
    });
    if (!contentHtml || contentHtml.replace(/<[^>]+>/g, '').trim().length < 20) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Isi artikel minimal 20 karakter teks.',
      });
    }

    const baseSlug = dto.slug?.trim() || slugifyArticleTitle(dto.title);
    const coverUrl = validateSafeCoverImageUrl(dto.cover_image_url);
    const keywords = dto.keywords ? validateArticleKeywords(dto.keywords) : [];
    const faqs = dto.faqs ? validateArticleFaqs(dto.faqs) : [];
    const speciesTag = normalizeSpeciesTag(dto.species_tag);
    const readingMinutes =
      dto.reading_minutes ?? estimateReadingMinutes({ contentJson, contentHtml }).readingMinutes;

    const action = dto.submit_action ?? 'SUBMIT';
    const moderationStatus: ArticleModerationStatus =
      action === 'DRAFT'
        ? 'DRAFT'
        : org.auto_publish_articles
          ? 'PUBLISHED'
          : 'PENDING_REVIEW';
    const isPublished = moderationStatus === 'PUBLISHED';

    const discoverHref =
      branch && branch.is_listed ? `/stores/${org.slug}/${branch.code}` : '/discover';
    const discoverLabel =
      branch && branch.is_listed ? `Kunjungi ${branch.name}` : `Cari Mitra ${org.name}`;

    const created = await this.insertEditorialArticleWithSlugRetry(baseSlug, (candidateSlug) => [
      candidateSlug,
      dto.title.trim(),
      dto.summary.trim(),
      dto.category.trim(),
      readingMinutes,
      coverUrl,
      discoverHref,
      discoverLabel,
      org.business_type || 'VETERINARY_CLINIC',
      JSON.stringify(keywords),
      JSON.stringify(faqs),
      contentJson ? JSON.stringify(contentJson) : null,
      contentHtml,
      'BUSINESS',
      user.id,
      org.id,
      branch?.id ?? null,
      user.full_name,
      roleLabel,
      org.slug,
      org.name,
      null,
      branch?.code ?? null,
      branch?.name ?? null,
      branch?.city ?? null,
      null,
      null,
      speciesTag,
      moderationStatus,
      isPublished,
    ]);
    await this.audit.recordBestEffort({
      organizationId: orgId,
      branchId: branch?.id ?? undefined,
      actorUserId: auth.userId,
      actorType: 'USER',
      action: 'BUSINESS_ARTICLE_CREATED',
      resourceType: 'PlatformCmsArticle',
      resourceId: created.id,
      correlationId,
      metadata: { slug: created.slug, moderation_status: moderationStatus },
    });
    if (created.moderation_status === 'PENDING_REVIEW') {
      await this.socialNotifications.notifyArticleSubmittedForModeration({
        articleId: created.id,
        slug: created.slug,
        title: created.title,
        authorUserId: auth.userId,
        authorName: created.author_name ?? user.full_name,
        authorHandle: user.community_handle ?? org.slug,
        authorType: 'BUSINESS',
      });
    } else if (created.moderation_status === 'PUBLISHED' && created.author_branch_id) {
      await this.socialNotifications.dispatchPublishedArticleNotifications({
        articleId: created.id,
        slug: created.slug,
        title: created.title,
        summary: created.summary,
        authorUserId: auth.userId,
        authorName: created.author_branch_name
          ? `${org.name} — ${created.author_branch_name}`
          : (created.author_name ?? org.name),
        authorHandle: org.slug,
        authorType: 'BUSINESS',
        authorBranchId: created.author_branch_id,
      });
    }
    const listedBranchIds = await this.resolveListedBranchIds([created]);
    return this.mapRow(created, listedBranchIds);
  }

  async updateBusinessArticle(
    auth: AuthContext,
    id: string,
    dto: UpdateBusinessArticleDto,
    correlationId?: string,
  ): Promise<EditorialArticleView> {
    const orgId = auth.organizationId!;
    const existing = await this.requireArticleById(id);
    if (existing.author_organization_id !== orgId || existing.author_type !== 'BUSINESS') {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Artikel bisnis tidak ditemukan.',
      });
    }
    if (
      auth.branchScopeMode === 'EXPLICIT' &&
      (!existing.author_branch_id || !auth.allowedBranchIds.includes(existing.author_branch_id))
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak memiliki akses cabang untuk mengubah artikel ini.',
      });
    }
    if (auth.branchScopeMode === 'EXPLICIT' && dto.branch_id === null) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Staf bercakupan cabang harus menautkan artikel ke cabang dalam cakupan aksesnya.',
      });
    }
    const isOrgManager =
      auth.effectivePermissions.includes('org.branch.manage') ||
      auth.effectivePermissions.includes('org.settings.update');
    if (existing.author_user_id !== auth.userId && !isOrgManager) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda hanya dapat mengubah artikel milik sendiri (kecuali Pemilik Bisnis / Manajer Cabang).',
      });
    }

    const { org, user, branch } = await this.resolveBusinessAuthorContext(
      auth,
      dto.branch_id !== undefined ? dto.branch_id : existing.author_branch_id,
    );

    const contentResolved =
      dto.content_json !== undefined || dto.content_html !== undefined
        ? resolveArticleContentPayload({
            contentJson: dto.content_json,
            contentHtml: dto.content_html,
          })
        : null;

    if (
      contentResolved &&
      (!contentResolved.contentHtml ||
        contentResolved.contentHtml.replace(/<[^>]+>/g, '').trim().length < 20)
    ) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Isi artikel minimal 20 karakter teks.',
      });
    }

    const coverUrl =
      dto.cover_image_url !== undefined
        ? validateSafeCoverImageUrl(dto.cover_image_url)
        : existing.cover_image_url;
    const keywords = dto.keywords !== undefined ? validateArticleKeywords(dto.keywords) : null;
    const faqs = dto.faqs !== undefined ? validateArticleFaqs(dto.faqs) : null;
    const speciesTag =
      dto.species_tag !== undefined ? normalizeSpeciesTag(dto.species_tag) : null;

    // Artikel yang pernah ditolak moderator (REJECTED, atau DRAFT turunan dari penolakan)
    // WAJIB melewati antrean PENDING_REVIEW dan tidak pernah auto-publish langsung.
    const wasPreviouslyRejected =
      existing.moderation_status === 'REJECTED' ||
      (existing.moderation_status === 'DRAFT' && Boolean(existing.moderation_note));

    let nextModStatus: ArticleModerationStatus = existing.moderation_status;
    if (dto.submit_action === 'DRAFT') {
      nextModStatus = 'DRAFT';
    } else if (dto.submit_action === 'SUBMIT') {
      nextModStatus = wasPreviouslyRejected
        ? 'PENDING_REVIEW'
        : org.auto_publish_articles
          ? 'PUBLISHED'
          : 'PENDING_REVIEW';
    } else if (existing.moderation_status === 'PUBLISHED' && !org.auto_publish_articles) {
      // Anti-bait-and-switch untuk tenant non-auto-publish
      nextModStatus = 'PENDING_REVIEW';
    }
    const nextIsPublished = nextModStatus === 'PUBLISHED';

    const readingMinutes =
      dto.reading_minutes ??
      (contentResolved
        ? estimateReadingMinutes({
            contentJson: contentResolved.contentJson,
            contentHtml: contentResolved.contentHtml,
          }).readingMinutes
        : null);

    const discoverHref =
      branch && branch.is_listed ? `/stores/${org.slug}/${branch.code}` : '/discover';
    const discoverLabel =
      branch && branch.is_listed ? `Kunjungi ${branch.name}` : `Cari Mitra ${org.name}`;

    try {
      const res = await this.prisma.queryGlobal<EditorialArticleRow>(UPDATE_EDITORIAL_ARTICLE_SQL, [
        id,
        dto.slug !== undefined ? dto.slug.trim() : null,
        dto.title !== undefined ? dto.title.trim() : null,
        dto.summary !== undefined ? dto.summary.trim() : null,
        dto.category !== undefined ? dto.category.trim() : null,
        readingMinutes,
        coverUrl,
        discoverHref,
        discoverLabel,
        keywords !== null ? JSON.stringify(keywords) : null,
        faqs !== null ? JSON.stringify(faqs) : null,
        contentResolved?.contentJson ? JSON.stringify(contentResolved.contentJson) : null,
        contentResolved?.contentHtml ?? null,
        branch?.id ?? null,
        branch?.code ?? null,
        branch?.name ?? null,
        branch?.city ?? null,
        existing.author_pet_name,
        speciesTag,
        nextModStatus,
        nextIsPublished,
      ]);
      const updated = res.rows[0]!;
      await this.audit.recordBestEffort({
        organizationId: orgId,
        branchId: branch?.id ?? undefined,
        actorUserId: auth.userId,
        actorType: 'USER',
        action: 'BUSINESS_ARTICLE_UPDATED',
        resourceType: 'PlatformCmsArticle',
        resourceId: updated.id,
        correlationId,
        metadata: {
          slug: updated.slug,
          moderation_status: nextModStatus,
          previous_moderation_status: existing.moderation_status,
          ...(existing.moderation_note
            ? { previous_moderation_note: existing.moderation_note }
            : {}),
        },
      });
      if (
        updated.moderation_status === 'PENDING_REVIEW' &&
        (existing.moderation_status !== 'PENDING_REVIEW' || dto.submit_action === 'SUBMIT')
      ) {
        await this.socialNotifications.notifyArticleSubmittedForModeration({
          articleId: updated.id,
          slug: updated.slug,
          title: updated.title,
          authorUserId: auth.userId,
          authorName: updated.author_name ?? user.full_name,
          authorHandle: user.community_handle ?? org.slug,
          authorType: 'BUSINESS',
        });
      } else if (updated.moderation_status === 'PUBLISHED' && updated.author_branch_id) {
        await this.socialNotifications.dispatchPublishedArticleNotifications({
          articleId: updated.id,
          slug: updated.slug,
          title: updated.title,
          summary: updated.summary,
          authorUserId: auth.userId,
          authorName: updated.author_branch_name
            ? `${org.name} — ${updated.author_branch_name}`
            : (updated.author_name ?? org.name),
          authorHandle: org.slug,
          authorType: 'BUSINESS',
          authorBranchId: updated.author_branch_id,
        });
      }
      const listedBranchIds = await this.resolveListedBranchIds([updated]);
      return this.mapRow(updated, listedBranchIds);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: 'Slug artikel sudah digunakan oleh artikel lain.',
        });
      }
      throw err;
    }
  }

  async deleteBusinessArticle(auth: AuthContext, id: string, correlationId?: string) {
    const orgId = auth.organizationId!;
    const existing = await this.requireArticleById(id);
    if (existing.author_organization_id !== orgId || existing.author_type !== 'BUSINESS') {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Artikel bisnis tidak ditemukan.',
      });
    }
    if (
      auth.branchScopeMode === 'EXPLICIT' &&
      (!existing.author_branch_id || !auth.allowedBranchIds.includes(existing.author_branch_id))
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak memiliki akses cabang untuk menghapus artikel ini.',
      });
    }
    const isOrgManager =
      auth.effectivePermissions.includes('org.branch.manage') ||
      auth.effectivePermissions.includes('org.settings.update');
    if (existing.author_user_id !== auth.userId && !isOrgManager) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda hanya dapat menghapus artikel milik sendiri (kecuali Pemilik Bisnis / Manajer Cabang).',
      });
    }
    await this.prisma.queryGlobal(DELETE_CMS_ARTICLE_SQL, [id]);
    await this.audit.recordBestEffort({
      organizationId: orgId,
      branchId: existing.author_branch_id ?? undefined,
      actorUserId: auth.userId,
      actorType: 'USER',
      action: 'BUSINESS_ARTICLE_DELETED',
      resourceType: 'PlatformCmsArticle',
      resourceId: id,
      correlationId,
    });
    return { deleted: true, id };
  }

  // ==================== PET PARENT PORTAL ARTICLES ====================

  async listPetParentArticles(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ) {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 12,
      maxPageSize: 50,
    });
    const countRes = await this.prisma.queryGlobal<{ total: number }>(
      COUNT_PET_PARENT_ARTICLES_SQL,
      [auth.userId],
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
    const safePage = Math.min(pag.page, totalPages);

    const res = await this.prisma.queryGlobal<EditorialArticleRow>(LIST_PET_PARENT_ARTICLES_SQL, [
      auth.userId,
      pag.pageSize,
      (safePage - 1) * pag.pageSize,
    ]);
    return envelopedPaginated(
      res.rows.map((r) => this.mapRow(r, new Set())),
      safePage,
      pag.pageSize,
      total,
    );
  }

  async createPetParentArticle(
    auth: AuthContext,
    dto: CreatePetParentArticleDto,
    correlationId?: string,
  ): Promise<EditorialArticleView> {
    const user = await this.assertEmailVerified(auth.userId);
    if (auth.principalType !== 'PLATFORM_ADMIN') {
      await this.enforceUserRateLimit({
        action: 'portal-article-create-1h',
        userId: auth.userId,
        limit: 5,
        windowSeconds: 3600,
        message: 'Anda terlalu sering membuat artikel baru dalam 1 jam terakhir.',
      });
      await this.enforceUserRateLimit({
        action: 'portal-article-create-day',
        userId: auth.userId,
        limit: 10,
        windowSeconds: 86_400,
        message: 'Batas pembuatan artikel harian Anda telah tercapai.',
      });
    }
    assertPetParentCategoryAllowed(dto.category);

    const { contentJson, contentHtml } = resolveArticleContentPayload({
      contentJson: dto.content_json,
      contentHtml: dto.content_html,
    });
    if (!contentHtml || contentHtml.replace(/<[^>]+>/g, '').trim().length < 20) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Isi artikel minimal 20 karakter teks.',
      });
    }

    const baseSlug = slugifyArticleTitle(dto.title);
    const coverUrl = validateSafeCoverImageUrl(dto.cover_image_url);
    const keywords = dto.keywords ? validateArticleKeywords(dto.keywords) : [];
    const speciesTag = normalizeSpeciesTag(dto.species_tag);
    const { readingMinutes } = estimateReadingMinutes({ contentJson, contentHtml });
    const moderationStatus: ArticleModerationStatus =
      dto.submit_action === 'DRAFT' ? 'DRAFT' : 'PENDING_REVIEW';

    const created = await this.insertEditorialArticleWithSlugRetry(baseSlug, (candidateSlug) => [
      candidateSlug,
      dto.title.trim(),
      dto.summary.trim(),
      dto.category.trim(),
      readingMinutes,
      coverUrl,
      '/discover',
      'Cari Mitra Terdekat',
      'PETSHOP',
      JSON.stringify(keywords),
      '[]',
      contentJson ? JSON.stringify(contentJson) : null,
      contentHtml,
      'PET_PARENT',
      user.id,
      null,
      null,
      user.full_name,
      'Pemilik Anabul',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      dto.author_pet_name?.trim() || null,
      speciesTag,
      moderationStatus,
      false,
    ]);
    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      actorType: auth.principalType === 'PLATFORM_ADMIN' ? 'PLATFORM_ADMIN' : 'USER',
      action: 'PET_PARENT_ARTICLE_CREATED',
      resourceType: 'PlatformCmsArticle',
      resourceId: created.id,
      correlationId,
      metadata: { slug: created.slug, moderation_status: moderationStatus },
    });
    if (created.moderation_status === 'PENDING_REVIEW') {
      await this.socialNotifications.notifyArticleSubmittedForModeration({
        articleId: created.id,
        slug: created.slug,
        title: created.title,
        authorUserId: auth.userId,
        authorName: created.author_name ?? user.full_name,
        authorHandle: user.community_handle ?? 'pawrent',
        authorType: 'PET_PARENT',
      });
    }
    return this.mapRow(created, new Set());
  }

  async updatePetParentArticle(
    auth: AuthContext,
    id: string,
    dto: UpdatePetParentArticleDto,
    correlationId?: string,
  ): Promise<EditorialArticleView> {
    const user = await this.assertEmailVerified(auth.userId);
    const existing = await this.requireArticleById(id);
    if (existing.author_user_id !== auth.userId || existing.author_type !== 'PET_PARENT') {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Artikel Anda tidak ditemukan.',
      });
    }
    if (dto.category !== undefined) {
      assertPetParentCategoryAllowed(dto.category);
    }

    const contentResolved =
      dto.content_json !== undefined || dto.content_html !== undefined
        ? resolveArticleContentPayload({
            contentJson: dto.content_json,
            contentHtml: dto.content_html,
          })
        : null;

    if (
      contentResolved &&
      (!contentResolved.contentHtml ||
        contentResolved.contentHtml.replace(/<[^>]+>/g, '').trim().length < 20)
    ) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Isi artikel minimal 20 karakter teks.',
      });
    }

    const coverUrl =
      dto.cover_image_url !== undefined
        ? validateSafeCoverImageUrl(dto.cover_image_url)
        : existing.cover_image_url;
    const keywords = dto.keywords !== undefined ? validateArticleKeywords(dto.keywords) : null;
    const speciesTag =
      dto.species_tag !== undefined ? normalizeSpeciesTag(dto.species_tag) : null;
    const readingMinutes = contentResolved
      ? estimateReadingMinutes({
          contentJson: contentResolved.contentJson,
          contentHtml: contentResolved.contentHtml,
        }).readingMinutes
      : null;

    // Anti-bait-and-switch: edit artikel pemilik anabul yang sudah PUBLISHED wajib masuk moderasi ulang
    let nextModStatus: ArticleModerationStatus = existing.moderation_status;
    if (dto.submit_action === 'DRAFT') {
      nextModStatus = 'DRAFT';
    } else if (dto.submit_action === 'SUBMIT' || existing.moderation_status === 'PUBLISHED') {
      nextModStatus = 'PENDING_REVIEW';
    }

    const res = await this.prisma.queryGlobal<EditorialArticleRow>(UPDATE_EDITORIAL_ARTICLE_SQL, [
      id,
      null,
      dto.title !== undefined ? dto.title.trim() : null,
      dto.summary !== undefined ? dto.summary.trim() : null,
      dto.category !== undefined ? dto.category.trim() : null,
      readingMinutes,
      coverUrl,
      null,
      null,
      keywords !== null ? JSON.stringify(keywords) : null,
      null,
      contentResolved?.contentJson ? JSON.stringify(contentResolved.contentJson) : null,
      contentResolved?.contentHtml ?? null,
      null,
      null,
      null,
      null,
      dto.author_pet_name !== undefined
        ? dto.author_pet_name?.trim() || null
        : existing.author_pet_name,
      speciesTag,
      nextModStatus,
      false,
    ]);
    const updated = res.rows[0]!;
    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      actorType: auth.principalType === 'PLATFORM_ADMIN' ? 'PLATFORM_ADMIN' : 'USER',
      action: 'PET_PARENT_ARTICLE_UPDATED',
      resourceType: 'PlatformCmsArticle',
      resourceId: updated.id,
      correlationId,
      metadata: { slug: updated.slug, moderation_status: nextModStatus },
    });
    if (
      updated.moderation_status === 'PENDING_REVIEW' &&
      (existing.moderation_status !== 'PENDING_REVIEW' || dto.submit_action === 'SUBMIT')
    ) {
      await this.socialNotifications.notifyArticleSubmittedForModeration({
        articleId: updated.id,
        slug: updated.slug,
        title: updated.title,
        authorUserId: auth.userId,
        authorName: updated.author_name ?? user.full_name,
        authorHandle: user.community_handle ?? 'pawrent',
        authorType: 'PET_PARENT',
      });
    }
    return this.mapRow(updated, new Set());
  }

  async deletePetParentArticle(auth: AuthContext, id: string, correlationId?: string) {
    const existing = await this.requireArticleById(id);
    if (existing.author_user_id !== auth.userId || existing.author_type !== 'PET_PARENT') {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Artikel Anda tidak ditemukan.',
      });
    }
    await this.prisma.queryGlobal(DELETE_CMS_ARTICLE_SQL, [id]);
    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      actorType: auth.principalType === 'PLATFORM_ADMIN' ? 'PLATFORM_ADMIN' : 'USER',
      action: 'PET_PARENT_ARTICLE_DELETED',
      resourceType: 'PlatformCmsArticle',
      resourceId: id,
      correlationId,
    });
    return { deleted: true, id };
  }

  getPetParentAllowedCategories() {
    return [...PET_PARENT_ALLOWED_CATEGORIES];
  }

  // ==================== PLATFORM ADMIN MODERATION & TENANT AUTO-PUBLISH ====================

  async moderateArticle(
    auth: AuthContext,
    id: string,
    dto: ModerateArticleDto,
    correlationId?: string,
  ): Promise<EditorialArticleView> {
    await this.requireArticleById(id);
    if (dto.decision === 'REJECT' && !dto.note?.trim()) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Alasan penolakan wajib diisi agar penulis mengetahui bagian yang perlu diperbaiki.',
      });
    }
    const nextStatus: ArticleModerationStatus =
      dto.decision === 'APPROVE' ? 'PUBLISHED' : 'REJECTED';
    const nextPublished = dto.decision === 'APPROVE';
    const res = await this.prisma.queryGlobal<EditorialArticleRow>(MODERATE_ARTICLE_SQL, [
      id,
      nextStatus,
      nextPublished,
      dto.note?.trim() || null,
      auth.userId,
    ]);
    const updated = res.rows[0]!;
    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      actorType: 'PLATFORM_ADMIN',
      action:
        dto.decision === 'APPROVE'
          ? 'PLATFORM_ARTICLE_APPROVED'
          : 'PLATFORM_ARTICLE_REJECTED',
      resourceType: 'PlatformCmsArticle',
      resourceId: updated.id,
      correlationId,
      metadata: { slug: updated.slug, note: dto.note?.trim() || null },
    });
    if (updated.author_user_id) {
      await this.socialNotifications.notifyArticleModerationResult({
        articleId: updated.id,
        slug: updated.slug,
        title: updated.title,
        decision: dto.decision,
        moderationNote: dto.note?.trim() || null,
        authorUserId: updated.author_user_id,
        authorType: updated.author_type,
        authorOrgId: updated.author_organization_id,
        authorOrgSlug: updated.author_org_slug,
        authorBranchId: updated.author_branch_id,
        actorUserId: auth.userId,
      });
    }
    if (dto.decision === 'APPROVE' && updated.author_branch_id) {
      await this.socialNotifications.dispatchPublishedArticleNotifications({
        articleId: updated.id,
        slug: updated.slug,
        title: updated.title,
        summary: updated.summary,
        authorUserId: updated.author_user_id ?? auth.userId,
        authorName:
          updated.author_org_name && updated.author_branch_name
            ? `${updated.author_org_name} — ${updated.author_branch_name}`
            : (updated.author_name ?? 'Mitra Pawsnora'),
        authorHandle: updated.author_org_slug ?? 'mitra',
        authorType: 'BUSINESS',
        authorBranchId: updated.author_branch_id,
      });
    }
    const listedBranchIds = await this.resolveListedBranchIds([updated]);
    return this.mapRow(updated, listedBranchIds);
  }

  async listArticleReports(query: { status?: string; page?: string; page_size?: string } = {}) {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 15,
      maxPageSize: 50,
    });
    const statusFilter = query.status?.trim().toUpperCase() || null;
    const countRes = await this.prisma.queryGlobal<{ total: number }>(COUNT_ARTICLE_REPORTS_SQL, [
      statusFilter,
    ]);
    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
    const safePage = Math.min(pag.page, totalPages);

    const res = await this.prisma.queryGlobal<{
      id: string;
      article_id: string;
      article_slug: string;
      article_title: string;
      author_name: string | null;
      author_type: string;
      moderation_status: string;
      reporter_user_id: string;
      reporter_name: string;
      reporter_email: string;
      reason: string;
      details: string | null;
      status: string;
      resolution_note: string | null;
      resolved_at: Date | null;
      created_at: Date;
    }>(LIST_ARTICLE_REPORTS_SQL, [statusFilter, pag.pageSize, (safePage - 1) * pag.pageSize]);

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

  async resolveArticleReport(
    auth: AuthContext,
    reportId: string,
    dto: ResolveArticleReportDto,
    correlationId?: string,
  ) {
    const res = await this.prisma.queryGlobal<{
      id: string;
      article_id: string;
      status: string;
      resolution_note: string | null;
      resolved_at: Date;
    }>(RESOLVE_ARTICLE_REPORT_SQL, [
      reportId,
      dto.status,
      dto.resolution_note?.trim() || null,
      auth.userId,
    ]);
    const updated = res.rows[0];
    if (!updated) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Laporan artikel tidak ditemukan.',
      });
    }

    if (dto.unpublish_article && dto.status === 'RESOLVED') {
      await this.prisma.queryGlobal(MODERATE_ARTICLE_SQL, [
        updated.article_id,
        'REJECTED',
        false,
        dto.resolution_note?.trim() || 'Artikel diturunkan berdasarkan laporan pembaca.',
        auth.userId,
      ]);
    }

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      actorType: 'PLATFORM_ADMIN',
      action: 'PLATFORM_ARTICLE_REPORT_RESOLVED',
      resourceType: 'PlatformCmsArticleReport',
      resourceId: reportId,
      correlationId,
      metadata: {
        status: dto.status,
        unpublish_article: Boolean(dto.unpublish_article),
      },
    });

    return {
      ...updated,
      resolved_at: updated.resolved_at.toISOString(),
    };
  }

  async toggleOrgAutoPublishArticles(
    auth: AuthContext,
    orgId: string,
    enabled: boolean,
    correlationId?: string,
  ) {
    const res = await this.prisma.queryGlobal<{
      id: string;
      slug: string;
      name: string;
      auto_publish_articles: boolean;
    }>(UPDATE_ORG_AUTO_PUBLISH_ARTICLES_SQL, [orgId, enabled]);
    const updated = res.rows[0];
    if (!updated) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Organisasi tidak ditemukan.',
      });
    }
    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      actorType: 'PLATFORM_ADMIN',
      action: 'PLATFORM_ORG_AUTO_PUBLISH_ARTICLES_UPDATED',
      resourceType: 'Organization',
      resourceId: orgId,
      correlationId,
      metadata: { auto_publish_articles: enabled },
    });
    return updated;
  }

  // ==================== INTERNAL HELPERS ====================

  private async requirePublishedArticleBySlug(slug: string): Promise<EditorialArticleRow> {
    const res = await this.prisma.queryGlobal<EditorialArticleRow>(
      FIND_PUBLIC_ARTICLE_BY_SLUG_ENRICHED_SQL,
      [slug.trim()],
    );
    const row = res.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Artikel panduan tidak ditemukan.',
      });
    }
    return row;
  }

  private async requireArticleById(id: string): Promise<EditorialArticleRow> {
    const res = await this.prisma.queryGlobal<EditorialArticleRow>(FIND_ARTICLE_FULL_BY_ID_SQL, [
      id,
    ]);
    const row = res.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Artikel tidak ditemukan.',
      });
    }
    return row;
  }

  private async assertEmailVerified(userId: string) {
    const res = await this.prisma.queryGlobal<{
      id: string;
      full_name: string;
      email: string;
      email_verified_at: Date | null;
      community_handle: string | null;
      principal_type: string;
    }>(FIND_USER_BASIC_AND_VERIFICATION_SQL, [userId]);
    const user = res.rows[0];
    if (!user) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Akun pengguna tidak ditemukan.',
      });
    }
    if (!user.email_verified_at) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Verifikasi email terlebih dahulu sebelum menulis atau mengunggah media artikel.',
      });
    }
    return user;
  }

  private async listAccessibleOrgBranches(auth: AuthContext) {
    const orgId = auth.organizationId!;
    const rows = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<{
        id: string;
        code: string;
        name: string;
        city: string | null;
        is_listed: boolean;
      }>(LIST_ORG_BRANCHES_FOR_ARTICLE_SQL, [orgId]);
      return res.rows;
    });
    if (auth.branchScopeMode === 'EXPLICIT') {
      return rows.filter((b) => auth.allowedBranchIds.includes(b.id));
    }
    return rows;
  }

  private async resolveBusinessAuthorContext(auth: AuthContext, requestedBranchId: string | null) {
    const orgId = auth.organizationId!;
    const [orgRes, userRes, branches, roleRow] = await Promise.all([
      this.prisma.queryGlobal<{
        id: string;
        name: string;
        slug: string;
        business_type: string;
        auto_publish_articles: boolean;
      }>(FIND_ORG_FOR_ARTICLE_ATTR_SQL, [orgId]),
      this.prisma.queryGlobal<{
        id: string;
        full_name: string;
        email: string;
        email_verified_at: Date | null;
        community_handle: string | null;
        principal_type: string;
      }>(FIND_USER_BASIC_AND_VERIFICATION_SQL, [auth.userId]),
      this.listAccessibleOrgBranches(auth),
      this.prisma.withTenantTransaction(orgId, async (client) => {
        const r = await client.query<{ code: string; name: string }>(
          FIND_USER_ORG_PRIMARY_ROLE_SQL,
          [orgId, auth.userId],
        );
        return r.rows[0] ?? null;
      }),
    ]);

    const org = orgRes.rows[0];
    const user = userRes.rows[0];
    if (!org || !user) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Konteks bisnis atau akun penulis tidak ditemukan.',
      });
    }

    let selectedBranch =
      requestedBranchId !== null
        ? branches.find((b) => b.id === requestedBranchId) ?? null
        : branches.length === 1
          ? branches[0]!
          : null;

    if (requestedBranchId !== null && !selectedBranch) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Cabang yang dipilih tidak tersedia dalam cakupan akses Anda.',
      });
    }
    if (!selectedBranch && auth.branchScopeMode === 'EXPLICIT') {
      selectedBranch =
        (auth.activeBranchId
          ? branches.find((b) => b.id === auth.activeBranchId) ?? null
          : null) ??
        branches[0] ??
        null;
      if (!selectedBranch) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Tidak ada cabang aktif dalam cakupan akses Anda untuk menerbitkan artikel.',
        });
      }
    }

    const roleLabel =
      (roleRow?.code ? ROLE_LABELS_ID[roleRow.code] : null) ??
      roleRow?.name ??
      'Praktisi Mitra Pawsnora';

    return { org, user, roleLabel, branch: selectedBranch };
  }

  private async enforceUserRateLimit(params: {
    action: string;
    userId: string;
    limit: number;
    windowSeconds: number;
    message: string;
  }): Promise<void> {
    if (this.config.get('NODE_ENV') === 'test') {
      return;
    }
    const redisKey = `rl:user:${params.action}:${params.userId}`;
    try {
      const count = await this.redis.cacheClient.incr(redisKey);
      if (count === 1) {
        await this.redis.cacheClient.expire(redisKey, params.windowSeconds);
      }
      if (count > params.limit) {
        const ttl = await this.redis.cacheClient.ttl(redisKey);
        const retryAfter = ttl > 0 ? ttl : params.windowSeconds;
        throw new DomainException({
          status: HttpStatus.TOO_MANY_REQUESTS,
          code: 'RATE_LIMITED',
          message: `${params.message} Coba lagi dalam ${retryAfter} detik.`,
        });
      }
    } catch (err) {
      if (err instanceof DomainException) {
        throw err;
      }
      // Fail-open jika Redis cache sementara tidak tersedia
    }
  }

  private async insertEditorialArticleWithSlugRetry(
    baseSlug: string,
    buildParams: (slug: string) => unknown[],
  ): Promise<EditorialArticleRow> {
    const firstSlug = await this.ensureUniqueSlug(baseSlug);
    try {
      const res = await this.prisma.queryGlobal<EditorialArticleRow>(
        INSERT_EDITORIAL_ARTICLE_SQL,
        buildParams(firstSlug),
      );
      return res.rows[0]!;
    } catch (err) {
      if (!isPgUniqueViolation(err)) {
        throw err;
      }
      const cleanBase = (baseSlug || 'artikel').slice(0, 100);
      const retrySlug = `${cleanBase}-${crypto.randomBytes(3).toString('hex')}`;
      try {
        const retryRes = await this.prisma.queryGlobal<EditorialArticleRow>(
          INSERT_EDITORIAL_ARTICLE_SQL,
          buildParams(retrySlug),
        );
        return retryRes.rows[0]!;
      } catch (retryErr) {
        if (isPgUniqueViolation(retryErr)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Slug artikel sudah digunakan oleh artikel lain. Silakan coba lagi.',
          });
        }
        throw retryErr;
      }
    }
  }

  private async ensureUniqueSlug(rawSlug: string): Promise<string> {
    const clean = rawSlug || `artikel-${crypto.randomBytes(3).toString('hex')}`;
    const existing = await this.prisma.queryGlobal<{ id: string }>(
      `SELECT id FROM platform_cms_articles WHERE slug = $1 LIMIT 1`,
      [clean],
    );
    if (existing.rows.length === 0) return clean;
    const suffix = crypto.randomBytes(3).toString('hex');
    return `${clean.slice(0, 100)}-${suffix}`;
  }
}
