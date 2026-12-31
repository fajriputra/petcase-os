import { HttpStatus, Injectable } from '@nestjs/common';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  paginateArray,
  parsePaginationQuery,
} from '../../common/http/pagination.util';
import type { EnvelopedPayload } from '../../common/http/response-envelope.interceptor';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BranchShowcaseService } from '../ecommerce/branch-showcase.service';
import { SocialNotificationsService } from '../notifications/social-notifications.service';
import { PaymentGatewayAdapterService } from '../subscriptions/payment-gateway-adapter.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import {
  estimateReadingMinutes,
  normalizeSpeciesTag,
  resolveArticleContentPayload,
} from './article-richtext.util';
import {
  FALLBACK_ANNOUNCEMENT_BANNER,
  FALLBACK_HOME_LANDING_SECTIONS,
  FALLBACK_LEGAL_DOCUMENTS,
  FALLBACK_PAWRENT_APP_CONTENT,
  FALLBACK_PLAN_PRESENTATIONS,
} from './platform-cms-extended.defaults';
import {
  ACTIVE_SYNC_SUBSCRIPTION_STATUSES,
  ALLOWED_SETTING_KEYS,
  FALLBACK_ABOUT_CONFIG,
  FALLBACK_HELP_CONFIG,
  FALLBACK_HOME_HERO,
  FALLBACK_SITE_PROFILE,
  PLATFORM_ORG_SCAN_LIMIT,
} from './platform-cms.constants';
import type {
  UpdateBranchFeaturedAdDto,
  UpdateCmsArticleDto,
  UpdatePlatformPlanDto,
  UpdatePlatformSiteSettingDto,
  UpsertCmsArticleDto,
} from './platform-cms.dto';
import {
  COUNT_CMS_ARTICLES_SQL,
  DELETE_CMS_ARTICLE_SQL,
  FIND_ACTIVE_BRANCH_FOR_ORG_SQL,
  FIND_CMS_ARTICLE_BY_ID_SQL,
  FIND_CMS_ARTICLE_BY_SLUG_SQL,
  FIND_ORG_LATEST_SUBSCRIPTION_FOR_SYNC_SQL,
  FIND_TENANT_LATEST_SUBSCRIPTION_WITH_PRICE_SQL,
  FIND_TENANT_ORG_STATS_SQL,
  INSERT_CMS_ARTICLE_SQL,
  LIST_ALL_ACTIVE_ORG_IDS_SQL,
  LIST_CMS_ARTICLES_PAGED_SQL,
  LIST_PLATFORM_ORGANIZATION_OPTIONS_SQL,
  LIST_PLATFORM_SITE_SETTINGS_SQL,
  LIST_PLATFORM_TENANT_SUMMARIES_SQL,
  LIST_SYSTEM_AUDIT_LOGS_FOR_PLATFORM_SQL,
  LIST_TENANT_AUDIT_LOGS_FOR_PLATFORM_SQL,
  LIST_TENANT_BRANCHES_WITH_SHOWCASE_SQL,
  PLATFORM_OVERVIEW_COUNTS_SQL,
  SYNC_ORG_PLAN_ENTITLEMENT_LIMIT_SQL,
  UPDATE_CMS_ARTICLE_SQL,
  UPDATE_PLATFORM_PLAN_SQL,
  UPSERT_PLATFORM_PLAN_LIMIT_SQL,
  UPSERT_PLATFORM_SITE_SETTING_SQL,
} from './platform-cms.queries';
import type {
  BranchActiveCheckRow,
  CmsArticleFaq,
  CmsArticleSection,
  CmsRichTextBlock,
  DeleteCmsArticleRow,
  OrgLatestSubForSyncRow,
  PlatformAboutConfig,
  PlatformAnnouncementBannerConfig,
  PlatformAuditLogQueryInput,
  PlatformCmsArticleRow,
  PlatformCmsArticleView,
  PlatformGlobalAuditRow,
  PlatformGlobalAuditView,
  PlatformGlobalOverviewView,
  PlatformHelpGuidesConfig,
  PlatformHomeFaqItem,
  PlatformHomeHeroConfig,
  PlatformHomeLandingConfig,
  PlatformLegalDocumentsConfig,
  PlatformOrganizationOptionRow,
  PlatformOrganizationOptionView,
  PlatformOrgBasicRow,
  PlatformOrgIdRow,
  PlatformOverviewCountsRow,
  PlatformPawrentAppConfig,
  PlatformPlanPresentationsConfig,
  PlatformPlanUpdateResult,
  PlatformPlanUpdateRow,
  PlatformSiteProfileConfig,
  PlatformSiteSettingRow,
  PlatformTenantBranchRow,
  PlatformTenantSummaryView,
  PublicSiteConfigView,
  TenantLatestSubWithPriceRow,
  TenantOrgStatsRow,
} from './platform-cms.types';
import {
  buildAuditLogsCsv,
  normalizeFeaturedUntil,
  validateArticleFaqs,
  validateArticleKeywords,
  validateArticleSections,
  validateAuditDateFilter,
  validatePlanUpdateDto,
  validateSafeCoverImageUrl,
  validateSafeDiscoverHref,
  validateSiteSettingPayload,
} from './platform-cms.validators';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isRichTextBlock(value: unknown): value is CmsRichTextBlock {
  return isPlainRecord(value) && typeof value.html === 'string' && value.html.trim().length > 0;
}

function slugifyTitle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

@Injectable()
export class PlatformCmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly authCache: AuthCacheService,
    private readonly paymentGateway: PaymentGatewayAdapterService,
    private readonly subscriptions: SubscriptionsService,
    private readonly showcase: BranchShowcaseService,
    private readonly config: AppConfigService,
    private readonly socialNotifications: SocialNotificationsService,
  ) {}

  private mapArticleRow(row: PlatformCmsArticleRow): PlatformCmsArticleView {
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
      content_html: row.content_html ?? null,
      author_type: row.author_type ?? 'PLATFORM',
      author_name: row.author_name,
      author_role: row.author_role,
      author_org_slug: row.author_org_slug,
      author_org_name: row.author_org_name ?? null,
      author_branch_code: row.author_branch_code,
      author_branch_name: row.author_branch_name ?? null,
      author_branch_city: row.author_branch_city ?? null,
      author_pet_name: row.author_pet_name ?? null,
      species_tag: row.species_tag ?? 'ALL',
      moderation_status: row.moderation_status ?? (row.is_published ? 'PUBLISHED' : 'DRAFT'),
      moderation_note: row.moderation_note ?? null,
      views_count: Number(row.views_count ?? 0),
      likes_count: Number(row.likes_count ?? 0),
      bookmarks_count: Number(row.bookmarks_count ?? 0),
      is_published: row.is_published,
      published_at: row.published_at.toISOString(),
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    };
  }

  // ==================== PUBLIC CMS & SITE CONFIG ====================

  private async listArticlesPaged(
    publishedFilter: boolean | null,
    query: {
      category?: string;
      moderation_status?: string;
      author_type?: string;
      q?: string;
      page?: string;
      page_size?: string;
    } = {},
  ): Promise<EnvelopedPayload<PlatformCmsArticleView[]>> {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 50,
      maxPageSize: 100,
    });
    const cat = query.category?.trim() || null;
    const modStatus = query.moderation_status?.trim().toUpperCase() || null;
    const authorType = query.author_type?.trim().toUpperCase() || null;
    const search = query.q?.trim() || null;
    const countRes = await this.prisma.queryGlobal<{ total: number }>(COUNT_CMS_ARTICLES_SQL, [
      publishedFilter,
      cat,
      modStatus,
      authorType,
      search,
    ]);
    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
    const safePage = Math.min(pag.page, totalPages);
    const safeOffset = (safePage - 1) * pag.pageSize;

    const res = await this.prisma.queryGlobal<PlatformCmsArticleRow>(LIST_CMS_ARTICLES_PAGED_SQL, [
      publishedFilter,
      cat,
      modStatus,
      authorType,
      search,
      pag.pageSize,
      safeOffset,
    ]);
    return envelopedPaginated(
      res.rows.map((r) => this.mapArticleRow(r)),
      safePage,
      pag.pageSize,
      total,
    );
  }

  async listPublicArticles(
    query: { category?: string; q?: string; page?: string; page_size?: string } = {},
  ) {
    return this.listArticlesPaged(true, query);
  }

  async getPublicArticleBySlug(slug: string): Promise<PlatformCmsArticleView> {
    const res = await this.prisma.queryGlobal<PlatformCmsArticleRow>(FIND_CMS_ARTICLE_BY_SLUG_SQL, [
      slug.trim(),
      true,
    ]);
    const row = res.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Artikel panduan tidak ditemukan.',
      });
    }
    return this.mapArticleRow(row);
  }

  async getPublicSiteConfig(): Promise<PublicSiteConfigView> {
    const [settingsRes, coolpayMethods, plans] = await Promise.all([
      this.prisma.queryGlobal<PlatformSiteSettingRow>(LIST_PLATFORM_SITE_SETTINGS_SQL),
      this.paymentGateway.listCoolpayPaymentMethodsAsync(),
      this.subscriptions.listAvailablePlans(),
    ]);

    const byKey = new Map(settingsRes.rows.map((r) => [r.key, r.value_json]));
    const rawProfile = (
      isPlainRecord(byKey.get('site_profile')) ? byKey.get('site_profile') : {}
    ) as Partial<PlatformSiteProfileConfig>;
    const rawAbout = (
      isPlainRecord(byKey.get('about_content')) ? byKey.get('about_content') : {}
    ) as Partial<PlatformAboutConfig>;
    const rawHero = (
      isPlainRecord(byKey.get('home_hero')) ? byKey.get('home_hero') : {}
    ) as Partial<PlatformHomeHeroConfig>;
    const rawHelp = (
      isPlainRecord(byKey.get('help_guides')) ? byKey.get('help_guides') : {}
    ) as Partial<PlatformHelpGuidesConfig>;
    const rawFaqs = byKey.get('home_faqs');
    const rawAnnouncement = (
      isPlainRecord(byKey.get('announcement_banner')) ? byKey.get('announcement_banner') : {}
    ) as Partial<PlatformAnnouncementBannerConfig>;
    const rawLegal = (
      isPlainRecord(byKey.get('legal_documents')) ? byKey.get('legal_documents') : {}
    ) as Partial<PlatformLegalDocumentsConfig>;
    const rawPlanPres = (
      isPlainRecord(byKey.get('plan_presentations')) ? byKey.get('plan_presentations') : {}
    ) as Partial<PlatformPlanPresentationsConfig>;
    const rawPawrent = (
      isPlainRecord(byKey.get('pawrent_app_content')) ? byKey.get('pawrent_app_content') : {}
    ) as Partial<PlatformPawrentAppConfig>;
    const rawHomeLanding = (
      isPlainRecord(byKey.get('home_landing_sections')) ? byKey.get('home_landing_sections') : {}
    ) as Partial<PlatformHomeLandingConfig>;

    const envAdminWa = this.config.get('ADMIN_WHATSAPP_NUMBER')?.trim();
    const mergedSiteProfile: PlatformSiteProfileConfig = {
      ...FALLBACK_SITE_PROFILE,
      ...rawProfile,
      ...(envAdminWa ? { support_whatsapp: envAdminWa } : {}),
    };

    const legalDocuments: PlatformLegalDocumentsConfig = {
      privacy: {
        ...FALLBACK_LEGAL_DOCUMENTS.privacy,
        ...(isPlainRecord(rawLegal.privacy) ? rawLegal.privacy : {}),
        content_rich: isRichTextBlock(rawLegal.privacy?.content_rich)
          ? rawLegal.privacy.content_rich
          : FALLBACK_LEGAL_DOCUMENTS.privacy.content_rich,
      },
      terms: {
        ...FALLBACK_LEGAL_DOCUMENTS.terms,
        ...(isPlainRecord(rawLegal.terms) ? rawLegal.terms : {}),
        content_rich: isRichTextBlock(rawLegal.terms?.content_rich)
          ? rawLegal.terms.content_rich
          : FALLBACK_LEGAL_DOCUMENTS.terms.content_rich,
      },
    };

    const planPresentations: PlatformPlanPresentationsConfig = {
      items:
        Array.isArray(rawPlanPres.items) && rawPlanPres.items.length > 0
          ? rawPlanPres.items
          : FALLBACK_PLAN_PRESENTATIONS.items,
    };

    const pawrentAppContent: PlatformPawrentAppConfig = {
      ...FALLBACK_PAWRENT_APP_CONTENT,
      ...rawPawrent,
      home_benefits: Array.isArray(rawPawrent.home_benefits)
        ? rawPawrent.home_benefits
        : FALLBACK_PAWRENT_APP_CONTENT.home_benefits,
      app_features: Array.isArray(rawPawrent.app_features)
        ? rawPawrent.app_features
        : FALLBACK_PAWRENT_APP_CONTENT.app_features,
      app_steps: Array.isArray(rawPawrent.app_steps)
        ? rawPawrent.app_steps
        : FALLBACK_PAWRENT_APP_CONTENT.app_steps,
      mobile_about_pillars: Array.isArray(rawPawrent.mobile_about_pillars)
        ? rawPawrent.mobile_about_pillars
        : FALLBACK_PAWRENT_APP_CONTENT.mobile_about_pillars,
    };

    const homeLandingSections: PlatformHomeLandingConfig = {
      ...FALLBACK_HOME_LANDING_SECTIONS,
      ...rawHomeLanding,
      modules: Array.isArray(rawHomeLanding.modules)
        ? rawHomeLanding.modules
        : FALLBACK_HOME_LANDING_SECTIONS.modules,
      advantages: Array.isArray(rawHomeLanding.advantages)
        ? rawHomeLanding.advantages
        : FALLBACK_HOME_LANDING_SECTIONS.advantages,
      trust_cards: Array.isArray(rawHomeLanding.trust_cards)
        ? rawHomeLanding.trust_cards
        : FALLBACK_HOME_LANDING_SECTIONS.trust_cards,
      onboarding_steps: Array.isArray(rawHomeLanding.onboarding_steps)
        ? rawHomeLanding.onboarding_steps
        : FALLBACK_HOME_LANDING_SECTIONS.onboarding_steps,
    };

    return {
      site_profile: mergedSiteProfile,
      about_content: { ...FALLBACK_ABOUT_CONFIG, ...rawAbout },
      home_hero: { ...FALLBACK_HOME_HERO, ...rawHero },
      help_guides: {
        headline: rawHelp.headline ?? FALLBACK_HELP_CONFIG.headline,
        business_guides: Array.isArray(rawHelp.business_guides) ? rawHelp.business_guides : [],
        pawrent_guides: Array.isArray(rawHelp.pawrent_guides) ? rawHelp.pawrent_guides : [],
      },
      home_faqs: Array.isArray(rawFaqs) ? (rawFaqs as PlatformHomeFaqItem[]) : [],
      announcement_banner: { ...FALLBACK_ANNOUNCEMENT_BANNER, ...rawAnnouncement },
      legal_documents: legalDocuments,
      plan_presentations: planPresentations,
      pawrent_app_content: pawrentAppContent,
      home_landing_sections: homeLandingSections,
      coolpay_enabled_methods: coolpayMethods,
      plans: plans.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description,
        price_amount: p.price_amount,
        annual_price_amount: p.annual_price_amount,
        annual_monthly_equivalent: p.annual_monthly_equivalent,
        annual_savings_amount: p.annual_savings_amount,
        max_branches: p.max_branches,
        max_staff: p.max_staff,
        enabled_modules: p.enabled_modules,
      })),
    };
  }

  // ==================== PLATFORM ADMIN: LIGHTWEIGHT ORG OPTIONS ====================

  async listOrganizationOptions(q?: string): Promise<PlatformOrganizationOptionView[]> {
    const search = q?.trim() || null;
    const res = await this.prisma.queryGlobal<PlatformOrganizationOptionRow>(
      LIST_PLATFORM_ORGANIZATION_OPTIONS_SQL,
      [search],
    );
    return res.rows;
  }

  // ==================== PLATFORM ADMIN: CMS ARTICLES ====================

  async listAllArticlesAdmin(
    query: {
      category?: string;
      status?: string;
      moderation_status?: string;
      author_type?: string;
      q?: string;
      page?: string;
      page_size?: string;
    } = {},
  ) {
    const rawStatus = query.status?.trim().toLowerCase();
    const publishedFilter =
      rawStatus === 'published' ? true : rawStatus === 'draft' ? false : null;
    return this.listArticlesPaged(publishedFilter, query);
  }

  async createCmsArticle(
    auth: AuthContext,
    dto: UpsertCmsArticleDto,
    correlationId?: string,
  ): Promise<PlatformCmsArticleView> {
    const slug = dto.slug?.trim() || slugifyTitle(dto.title);
    if (!slug) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Slug artikel tidak valid.',
      });
    }

    const safeHref = validateSafeDiscoverHref(dto.target_discover_href ?? '/discover');
    const safeCoverUrl = validateSafeCoverImageUrl(dto.cover_image_url);
    const validatedKeywords =
      dto.keywords !== undefined ? validateArticleKeywords(dto.keywords) : [];
    const validatedSections =
      dto.sections !== undefined ? validateArticleSections(dto.sections) : [];
    const validatedFaqs = dto.faqs !== undefined ? validateArticleFaqs(dto.faqs) : [];
    const resolvedRich = resolveArticleContentPayload({
      contentJson: dto.content_json,
      contentHtml: dto.content_html,
    });
    const speciesTag = normalizeSpeciesTag(dto.species_tag);
    const readingMinutes =
      dto.reading_minutes ??
      estimateReadingMinutes({
        contentJson: resolvedRich.contentJson,
        contentHtml: resolvedRich.contentHtml,
        sections: validatedSections,
      }).readingMinutes;

    try {
      const res = await this.prisma.queryGlobal<PlatformCmsArticleRow>(INSERT_CMS_ARTICLE_SQL, [
        slug,
        dto.title.trim(),
        dto.summary.trim(),
        dto.category.trim(),
        readingMinutes,
        safeCoverUrl,
        safeHref,
        dto.target_discover_label?.trim() || 'Cari Mitra Terdekat',
        dto.recommended_business_type?.trim() || 'VETERINARY_CLINIC',
        JSON.stringify(validatedKeywords),
        JSON.stringify(validatedSections),
        JSON.stringify(validatedFaqs),
        resolvedRich.contentJson ? JSON.stringify(resolvedRich.contentJson) : null,
        resolvedRich.contentHtml,
        speciesTag,
        dto.author_name?.trim() || null,
        dto.author_role?.trim() || null,
        dto.author_org_slug?.trim() || null,
        dto.author_branch_code?.trim() || null,
        dto.is_published ?? true,
      ]);
      const created = res.rows[0]!;
      await this.audit.recordBestEffort({
        actorUserId: auth.userId,
        actorType: 'PLATFORM_ADMIN',
        action: 'PLATFORM_CMS_ARTICLE_CREATED',
        resourceType: 'PlatformCmsArticle',
        resourceId: created.id,
        correlationId,
        metadata: { slug: created.slug, is_published: created.is_published },
      });
      if (created.is_published && dto.notify_users === true) {
        await this.socialNotifications.dispatchPublishedArticleNotifications({
          articleId: created.id,
          slug: created.slug,
          title: created.title,
          summary: created.summary,
          authorUserId: auth.userId,
          authorName: created.author_name ?? 'Tim Editorial Pawsnora',
          authorHandle: 'pawsnora',
          authorType: 'PLATFORM',
          notifyUsers: true,
        });
      }
      return this.mapArticleRow(created);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Slug artikel '${slug}' sudah digunakan.`,
        });
      }
      throw err;
    }
  }

  async updateCmsArticle(
    auth: AuthContext,
    id: string,
    dto: UpdateCmsArticleDto,
    correlationId?: string,
  ): Promise<PlatformCmsArticleView> {
    const existingRes = await this.prisma.queryGlobal<PlatformCmsArticleRow>(
      FIND_CMS_ARTICLE_BY_ID_SQL,
      [id],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Artikel CMS tidak ditemukan.',
      });
    }

    const safeHref =
      dto.target_discover_href !== undefined
        ? validateSafeDiscoverHref(dto.target_discover_href)
        : null;
    const safeCoverUrl =
      dto.cover_image_url !== undefined
        ? validateSafeCoverImageUrl(dto.cover_image_url)
        : existing.cover_image_url;
    const validatedKeywords =
      dto.keywords !== undefined ? validateArticleKeywords(dto.keywords) : null;
    const validatedSections =
      dto.sections !== undefined ? validateArticleSections(dto.sections) : null;
    const validatedFaqs = dto.faqs !== undefined ? validateArticleFaqs(dto.faqs) : null;
    const resolvedRich =
      dto.content_json !== undefined || dto.content_html !== undefined
        ? resolveArticleContentPayload({
            contentJson: dto.content_json,
            contentHtml: dto.content_html,
          })
        : null;
    const speciesTag =
      dto.species_tag !== undefined ? normalizeSpeciesTag(dto.species_tag) : null;

    try {
      const res = await this.prisma.queryGlobal<PlatformCmsArticleRow>(UPDATE_CMS_ARTICLE_SQL, [
        id,
        dto.slug !== undefined ? dto.slug.trim() : null,
        dto.title !== undefined ? dto.title.trim() : null,
        dto.summary !== undefined ? dto.summary.trim() : null,
        dto.category !== undefined ? dto.category.trim() : null,
        dto.reading_minutes ?? null,
        safeCoverUrl,
        safeHref,
        dto.target_discover_label !== undefined ? dto.target_discover_label.trim() : null,
        dto.recommended_business_type !== undefined ? dto.recommended_business_type.trim() : null,
        validatedKeywords !== null ? JSON.stringify(validatedKeywords) : null,
        validatedSections !== null ? JSON.stringify(validatedSections) : null,
        validatedFaqs !== null ? JSON.stringify(validatedFaqs) : null,
        resolvedRich?.contentJson ? JSON.stringify(resolvedRich.contentJson) : null,
        resolvedRich?.contentHtml ?? null,
        speciesTag,
        dto.author_name !== undefined ? dto.author_name?.trim() || null : existing.author_name,
        dto.author_role !== undefined ? dto.author_role?.trim() || null : existing.author_role,
        dto.author_org_slug !== undefined
          ? dto.author_org_slug?.trim() || null
          : existing.author_org_slug,
        dto.author_branch_code !== undefined
          ? dto.author_branch_code?.trim() || null
          : existing.author_branch_code,
        dto.is_published ?? null,
      ]);
      const updated = res.rows[0]!;
      await this.audit.recordBestEffort({
        actorUserId: auth.userId,
        actorType: 'PLATFORM_ADMIN',
        action: 'PLATFORM_CMS_ARTICLE_UPDATED',
        resourceType: 'PlatformCmsArticle',
        resourceId: updated.id,
        correlationId,
        metadata: { slug: updated.slug, is_published: updated.is_published },
      });
      if (updated.is_published && dto.notify_users === true) {
        await this.socialNotifications.dispatchPublishedArticleNotifications({
          articleId: updated.id,
          slug: updated.slug,
          title: updated.title,
          summary: updated.summary,
          authorUserId: auth.userId,
          authorName: updated.author_name ?? 'Tim Editorial Pawsnora',
          authorHandle: 'pawsnora',
          authorType: 'PLATFORM',
          notifyUsers: true,
        });
      }
      return this.mapArticleRow(updated);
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

  async deleteCmsArticle(auth: AuthContext, id: string, correlationId?: string) {
    const res = await this.prisma.queryGlobal<DeleteCmsArticleRow>(DELETE_CMS_ARTICLE_SQL, [id]);
    if (!res.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Artikel CMS tidak ditemukan.',
      });
    }
    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      actorType: 'PLATFORM_ADMIN',
      action: 'PLATFORM_CMS_ARTICLE_DELETED',
      resourceType: 'PlatformCmsArticle',
      resourceId: id,
      correlationId,
    });
    return { deleted: true, id };
  }

  // ==================== PLATFORM ADMIN: SETTINGS & PLANS ====================

  async getAdminCmsSettings() {
    const [publicConfig, allCoolpayCatalog, runtime] = await Promise.all([
      this.getPublicSiteConfig(),
      Promise.resolve(this.paymentGateway.getAllCoolpayPaymentMethodsCatalog()),
      Promise.resolve(this.paymentGateway.getCoolpayRuntimeStatus()),
    ]);
    return {
      ...publicConfig,
      coolpay_catalog: allCoolpayCatalog,
      coolpay_runtime: runtime,
      whatsapp_env_override_active: Boolean(this.config.get('ADMIN_WHATSAPP_NUMBER')?.trim()),
    };
  }

  async updateSiteSetting(
    auth: AuthContext,
    key: string,
    dto: UpdatePlatformSiteSettingDto,
    correlationId?: string,
  ) {
    const cleanKey = key.trim();
    if (!ALLOWED_SETTING_KEYS.has(cleanKey)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: `Kunci pengaturan '${cleanKey}' tidak dikenal.`,
      });
    }
    if (dto.value === undefined || dto.value === null || typeof dto.value !== 'object') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Nilai pengaturan wajib berupa objek atau array JSON valid.',
      });
    }

    const validCoolpayCodes = new Set(
      this.paymentGateway.getAllCoolpayPaymentMethodsCatalog().map((m) => m.code.toUpperCase()),
    );
    const sanitizedValue = validateSiteSettingPayload(cleanKey, dto.value, validCoolpayCodes);

    const res = await this.prisma.queryGlobal<PlatformSiteSettingRow>(
      UPSERT_PLATFORM_SITE_SETTING_SQL,
      [cleanKey, JSON.stringify(sanitizedValue), auth.userId],
    );

    if (cleanKey === 'coolpay_payment_methods') {
      this.paymentGateway.invalidateCoolpayMethodsCache();
    }

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      actorType: 'PLATFORM_ADMIN',
      action: 'PLATFORM_SITE_SETTING_UPDATED',
      resourceType: 'PlatformSiteSetting',
      resourceId: cleanKey,
      correlationId,
    });

    return {
      key: cleanKey,
      value: res.rows[0]?.value_json ?? sanitizedValue,
      updated_at: res.rows[0]?.updated_at?.toISOString() ?? new Date().toISOString(),
    };
  }

  async updatePlatformPlan(
    auth: AuthContext,
    planCode: string,
    dto: UpdatePlatformPlanDto,
    correlationId?: string,
  ): Promise<PlatformPlanUpdateResult> {
    const normalizedCode = planCode.trim().toUpperCase();
    validatePlanUpdateDto(normalizedCode, dto);

    const res = await this.prisma.queryGlobal<PlatformPlanUpdateRow>(UPDATE_PLATFORM_PLAN_SQL, [
      normalizedCode,
      dto.name?.trim() ?? null,
      dto.description?.trim() ?? null,
      dto.price_amount ?? null,
    ]);
    const updated = res.rows[0];
    if (!updated) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: `Paket '${normalizedCode}' tidak ditemukan.`,
      });
    }

    const limitsToSync: Array<{ featureCode: string; limitValue: number | null }> = [];
    if (dto.max_branches !== undefined) {
      await this.prisma.queryGlobal(UPSERT_PLATFORM_PLAN_LIMIT_SQL, [
        updated.id,
        'limit.max_branches',
        dto.max_branches,
      ]);
      limitsToSync.push({ featureCode: 'limit.max_branches', limitValue: dto.max_branches });
    }
    if (dto.max_staff !== undefined) {
      await this.prisma.queryGlobal(UPSERT_PLATFORM_PLAN_LIMIT_SQL, [
        updated.id,
        'limit.max_staff',
        dto.max_staff,
      ]);
      limitsToSync.push({ featureCode: 'limit.max_staff', limitValue: dto.max_staff });
    }

    // Sinkronkan kuota baru secara otomatis ke semua organisasi aktif yang menggunakan paket ini
    // (hanya baris dengan source = 'PLAN', menjaga OVERRIDE & ADDON kustom tetap utuh).
    const syncedOrgIds: string[] = [];
    if (limitsToSync.length > 0) {
      const orgsRes = await this.prisma.queryGlobal<PlatformOrgIdRow>(LIST_ALL_ACTIVE_ORG_IDS_SQL);
      for (const org of orgsRes.rows) {
        const synced = await this.prisma.withTenantTransaction(org.id, async (client) => {
          const subRes = await client.query<OrgLatestSubForSyncRow>(
            FIND_ORG_LATEST_SUBSCRIPTION_FOR_SYNC_SQL,
            [org.id],
          );
          const sub = subRes.rows[0];
          if (
            !sub ||
            sub.plan_id !== updated.id ||
            !ACTIVE_SYNC_SUBSCRIPTION_STATUSES.has(sub.status)
          ) {
            return false;
          }
          let touched = false;
          for (const lim of limitsToSync) {
            const syncRes = await client.query<{ id: string }>(
              SYNC_ORG_PLAN_ENTITLEMENT_LIMIT_SQL,
              [org.id, lim.featureCode, lim.limitValue],
            );
            if (syncRes.rows.length > 0) {
              touched = true;
            }
          }
          return touched;
        });
        if (synced) {
          syncedOrgIds.push(org.id);
        }
      }

      await Promise.all(
        syncedOrgIds.map((orgId) => this.authCache.invalidateOrgEntitlements(orgId)),
      );
    }

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      actorType: 'PLATFORM_ADMIN',
      action: 'PLATFORM_PLAN_UPDATED',
      resourceType: 'Plan',
      resourceId: updated.id,
      correlationId,
      metadata: {
        code: updated.code,
        price_amount: updated.price_amount,
        max_branches: dto.max_branches !== undefined ? dto.max_branches : undefined,
        max_staff: dto.max_staff !== undefined ? dto.max_staff : undefined,
        synced_organizations_count: syncedOrgIds.length,
      },
    });

    return {
      ...updated,
      synced_organizations_count: syncedOrgIds.length,
    };
  }

  // ==================== PLATFORM ADMIN: GLOBAL OVERVIEW, TENANTS & AUDIT ====================

  async getGlobalOverview(): Promise<PlatformGlobalOverviewView> {
    const [countsRes, orgsRes] = await Promise.all([
      this.prisma.queryGlobal<PlatformOverviewCountsRow>(PLATFORM_OVERVIEW_COUNTS_SQL),
      this.prisma.queryGlobal<PlatformOrgBasicRow>(LIST_PLATFORM_TENANT_SUMMARIES_SQL),
    ]);
    const base = countsRes.rows[0];
    const totalOrganizations = Number(base?.total_organizations ?? 0);

    let totalActiveBranches = 0;
    let listedPublicBranches = 0;
    let featuredBranches = 0;
    let pendingOutbox = 0;
    let failedOutbox = 0;
    let estimatedMrr = 0;
    const subStatusCounts: Record<string, number> = {
      TRIALING: 0,
      ACTIVE: 0,
      PAST_DUE: 0,
      GRACE_PERIOD: 0,
      SUSPENDED: 0,
      CANCELLED: 0,
    };

    for (const org of orgsRes.rows) {
      await this.prisma.withTenantTransaction(org.id, async (client) => {
        const statsRes = await client.query<TenantOrgStatsRow>(FIND_TENANT_ORG_STATS_SQL, [org.id]);
        const st = statsRes.rows[0];
        totalActiveBranches += Number(st?.active_branches ?? 0);
        pendingOutbox += Number(st?.pending_outbox ?? 0);
        failedOutbox += Number(st?.failed_outbox ?? 0);

        const subRes = await client.query<TenantLatestSubWithPriceRow>(
          FIND_TENANT_LATEST_SUBSCRIPTION_WITH_PRICE_SQL,
          [org.id],
        );
        const sub = subRes.rows[0];
        if (sub) {
          subStatusCounts[sub.status] = (subStatusCounts[sub.status] ?? 0) + 1;
          // Hanya hitung MRR dari langganan ACTIVE pada organisasi yang juga ACTIVE (tidak SUSPENDED)
          if (sub.status === 'ACTIVE' && org.status === 'ACTIVE') {
            estimatedMrr += Number(sub.price_amount ?? 0);
          }
        }

        const brRes = await client.query<PlatformTenantBranchRow>(
          LIST_TENANT_BRANCHES_WITH_SHOWCASE_SQL,
          [org.id],
        );
        for (const br of brRes.rows) {
          if (br.is_listed) listedPublicBranches += 1;
          const meta = this.showcase.parseShowcaseMeta(br.showcase_metadata);
          if (meta.is_featured) featuredBranches += 1;
        }
      });
    }

    const truncatedNotice =
      totalOrganizations > PLATFORM_ORG_SCAN_LIMIT
        ? `Metrik agregat cabang, MRR & antrean dihitung dari ${orgsRes.rows.length} dari ${totalOrganizations} organisasi terbaru (batas pemindaian ${PLATFORM_ORG_SCAN_LIMIT} organisasi).`
        : null;

    return {
      total_organizations: totalOrganizations,
      active_organizations: Number(base?.active_organizations ?? 0),
      total_active_branches: totalActiveBranches,
      listed_public_branches: listedPublicBranches,
      featured_branches: featuredBranches,
      total_users: Number(base?.total_users ?? 0),
      subscriptions_by_status: subStatusCounts,
      estimated_mrr_idr: estimatedMrr.toFixed(4),
      published_articles: Number(base?.published_articles ?? 0),
      draft_articles: Number(base?.draft_articles ?? 0),
      pending_outbox_events: pendingOutbox,
      failed_outbox_events: failedOutbox,
      truncated_notice: truncatedNotice,
    };
  }

  async listPlatformTenants(
    query: {
      q?: string;
      business_type?: string;
      subscription_status?: string;
      featured_only?: string;
      page?: string;
      page_size?: string;
    } = {},
  ): Promise<PlatformTenantSummaryView[] | EnvelopedPayload<PlatformTenantSummaryView[]>> {
    const orgsRes = await this.prisma.queryGlobal<PlatformOrgBasicRow>(
      LIST_PLATFORM_TENANT_SUMMARIES_SQL,
    );
    const items: PlatformTenantSummaryView[] = [];

    for (const org of orgsRes.rows) {
      const detail = await this.prisma.withTenantTransaction(org.id, async (client) => {
        const statsRes = await client.query<TenantOrgStatsRow>(FIND_TENANT_ORG_STATS_SQL, [org.id]);
        const subRes = await client.query<TenantLatestSubWithPriceRow>(
          FIND_TENANT_LATEST_SUBSCRIPTION_WITH_PRICE_SQL,
          [org.id],
        );
        const brRes = await client.query<PlatformTenantBranchRow>(
          LIST_TENANT_BRANCHES_WITH_SHOWCASE_SQL,
          [org.id],
        );
        return {
          stats: statsRes.rows[0],
          sub: subRes.rows[0] ?? null,
          branches: brRes.rows,
        };
      });

      items.push({
        id: org.id,
        slug: org.slug,
        name: org.name,
        business_type: org.business_type,
        status: org.status,
        auto_publish_articles: Boolean(org.auto_publish_articles),
        created_at: org.created_at.toISOString(),
        subscription_status: detail.sub?.status ?? null,
        plan_code: detail.sub?.plan_code ?? null,
        plan_name: detail.sub?.plan_name ?? null,
        price_amount: detail.sub?.price_amount ?? null,
        active_branches_count: Number(detail.stats?.active_branches ?? 0),
        active_staff_count: Number(detail.stats?.active_staff ?? 0),
        branches: detail.branches.map((br) => {
          const meta = this.showcase.parseShowcaseMeta(br.showcase_metadata);
          return {
            id: br.id,
            code: br.code,
            name: br.name,
            city: br.city,
            province: br.province,
            is_active: br.is_active,
            is_listed: Boolean(br.is_listed),
            is_featured: meta.is_featured,
            featured_tagline: meta.featured_tagline,
            featured_until: meta.featured_until,
          };
        }),
      });
    }

    const q = query.q?.trim().toLowerCase();
    const businessTypeFilter = query.business_type?.trim().toUpperCase() || null;
    const subStatusFilter = query.subscription_status?.trim().toUpperCase() || null;
    const featuredOnly = query.featured_only === 'true' || query.featured_only === '1';

    const filtered = items.filter((t) => {
      if (businessTypeFilter && t.business_type.toUpperCase() !== businessTypeFilter) {
        return false;
      }
      if (subStatusFilter && (t.subscription_status ?? '').toUpperCase() !== subStatusFilter) {
        return false;
      }
      if (featuredOnly && !t.branches.some((b) => b.is_featured)) {
        return false;
      }
      if (q) {
        const matchesOrg =
          t.name.toLowerCase().includes(q) ||
          t.slug.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q);
        const matchesBranch = t.branches.some(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.code.toLowerCase().includes(q) ||
            (b.city ?? '').toLowerCase().includes(q),
        );
        if (!matchesOrg && !matchesBranch) return false;
      }
      return true;
    });

    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 100,
    });
    if (!pag.requested) {
      return filtered;
    }
    const { slice, pagination } = paginateArray(filtered, pag.page, pag.pageSize);
    return { data: slice, meta: { ...pagination } };
  }

  async updateBranchFeaturedAd(
    auth: AuthContext,
    organizationId: string,
    branchId: string,
    dto: UpdateBranchFeaturedAdDto,
    correlationId?: string,
  ) {
    const normalizedUntil = normalizeFeaturedUntil(dto.featured_until, dto.is_featured);
    const normalizedTagline = dto.is_featured ? dto.featured_tagline?.trim() || null : null;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const branchRes = await client.query<BranchActiveCheckRow>(FIND_ACTIVE_BRANCH_FOR_ORG_SQL, [
        branchId,
        organizationId,
      ]);
      const branch = branchRes.rows[0];
      if (!branch) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Cabang tidak ditemukan pada organisasi yang dipilih.',
        });
      }
      if (!branch.is_active && dto.is_featured) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Cabang nonaktif tidak dapat dijadikan Mitra Unggulan.',
        });
      }

      const updated = await this.showcase.upsertShowcaseMetaInTx(client, organizationId, branchId, {
        is_featured: dto.is_featured,
        featured_tagline: normalizedTagline,
        featured_until: normalizedUntil,
      });

      await this.audit.recordInTx(client, {
        organizationId,
        branchId,
        actorUserId: auth.userId,
        actorType: 'PLATFORM_ADMIN',
        action: 'PLATFORM_BRANCH_FEATURED_UPDATED',
        resourceType: 'BranchPublicProfile',
        resourceId: branchId,
        correlationId,
        metadata: {
          is_featured: updated.is_featured,
          featured_tagline: updated.featured_tagline,
          featured_until: updated.featured_until,
        },
      });

      return {
        organization_id: organizationId,
        branch_id: branchId,
        is_featured: updated.is_featured,
        featured_tagline: updated.featured_tagline,
        featured_until: updated.featured_until,
      };
    });
  }

  private async collectGlobalAuditLogs(
    query: PlatformAuditLogQueryInput,
    fetchCap: number,
  ): Promise<PlatformGlobalAuditView[]> {
    const rawOrgFilter = query.organization_id?.trim() || null;
    const isSystemOnly = rawOrgFilter?.toUpperCase() === 'SYSTEM';

    if (rawOrgFilter && !isSystemOnly && !UUID_REGEX.test(rawOrgFilter)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Parameter organization_id harus berupa UUID valid atau SYSTEM.',
      });
    }

    const actionFilter = query.action?.trim() || null;
    const rawOutcome = query.outcome?.trim().toUpperCase() || null;
    const outcomeFilter = rawOutcome === 'FAILURE' ? 'FAILED' : rawOutcome;
    const searchFilter = query.q?.trim() || null;
    const dateFromIso = validateAuditDateFilter(query.date_from, 'tanggal mulai', false);
    const dateToIso = validateAuditDateFilter(query.date_to, 'tanggal akhir', true);

    if (dateFromIso && dateToIso && Date.parse(dateFromIso) > Date.parse(dateToIso)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Tanggal mulai tidak boleh melebihi tanggal akhir.',
      });
    }

    const collected: PlatformGlobalAuditView[] = [];

    // 1. Ambil log audit Sistem Global / Platform Admin (`organization_id IS NULL`) via withPlatformSystemTransaction
    if (!rawOrgFilter || isSystemOnly) {
      const systemLimit = isSystemOnly ? fetchCap : Math.min(120, fetchCap);
      const sysRows = await this.prisma.withPlatformSystemTransaction(async (client) => {
        const res = await client.query<PlatformGlobalAuditRow>(
          LIST_SYSTEM_AUDIT_LOGS_FOR_PLATFORM_SQL,
          [actionFilter, outcomeFilter, searchFilter, dateFromIso, dateToIso, systemLimit],
        );
        return res.rows;
      });
      for (const r of sysRows) {
        collected.push({
          ...r,
          created_at: r.created_at.toISOString(),
        });
      }
    }

    // 2. Ambil log audit tenant kecuali filter khusus SYSTEM
    if (!isSystemOnly) {
      const orgIds = rawOrgFilter
        ? [rawOrgFilter]
        : (
            await this.prisma.queryGlobal<PlatformOrgBasicRow>(LIST_PLATFORM_TENANT_SUMMARIES_SQL)
          ).rows.map((o) => o.id);
      const perOrgLimit = rawOrgFilter ? fetchCap : Math.min(80, fetchCap);

      for (const orgId of orgIds) {
        const rows = await this.prisma.withTenantTransaction(orgId, async (client) => {
          const res = await client.query<PlatformGlobalAuditRow>(
            LIST_TENANT_AUDIT_LOGS_FOR_PLATFORM_SQL,
            [orgId, actionFilter, outcomeFilter, searchFilter, dateFromIso, dateToIso, perOrgLimit],
          );
          return res.rows;
        });
        for (const r of rows) {
          collected.push({
            ...r,
            created_at: r.created_at.toISOString(),
          });
        }
      }
    }

    collected.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return collected;
  }

  async listGlobalAuditLogs(
    query: PlatformAuditLogQueryInput,
  ): Promise<PlatformGlobalAuditView[] | EnvelopedPayload<PlatformGlobalAuditView[]>> {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 100,
    });
    const rawLimit = Number(query.limit ?? 50);
    const safeLimit = Number.isFinite(rawLimit) ? rawLimit : 50;
    const fetchCap = pag.requested
      ? Math.min(Math.max(200, pag.page * pag.pageSize), 500)
      : Math.min(Math.max(1, Math.trunc(safeLimit)), 200);

    const collected = await this.collectGlobalAuditLogs(query, fetchCap);
    if (!pag.requested) {
      return collected.slice(0, fetchCap);
    }
    const { slice, pagination } = paginateArray(collected, pag.page, pag.pageSize);
    return { data: slice, meta: { ...pagination } };
  }

  async exportGlobalAuditLogsCsv(
    query: Omit<PlatformAuditLogQueryInput, 'page' | 'page_size' | 'limit'>,
  ): Promise<{ filename: string; content: string }> {
    const rows = await this.collectGlobalAuditLogs(query, 1000);
    const today = new Date().toISOString().slice(0, 10);
    return {
      filename: `pawsnora-audit-logs-${today}.csv`,
      content: buildAuditLogsCsv(rows.slice(0, 1000)),
    };
  }
}
