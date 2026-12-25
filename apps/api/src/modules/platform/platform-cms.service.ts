import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  paginateArray,
  parsePaginationQuery,
} from '../../common/http/pagination.util';
import type { EnvelopedPayload } from '../../common/http/response-envelope.interceptor';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BranchShowcaseService } from '../ecommerce/branch-showcase.service';
import { PaymentGatewayAdapterService } from '../subscriptions/payment-gateway-adapter.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import type {
  UpdateBranchFeaturedAdDto,
  UpdatePlatformPlanDto,
  UpdatePlatformSiteSettingDto,
  UpsertCmsArticleDto,
} from './platform-cms.dto';
import {
  COUNT_CMS_ARTICLES_SQL,
  DELETE_CMS_ARTICLE_SQL,
  FIND_CMS_ARTICLE_BY_ID_SQL,
  FIND_CMS_ARTICLE_BY_SLUG_SQL,
  FIND_TENANT_LATEST_SUBSCRIPTION_WITH_PRICE_SQL,
  FIND_TENANT_ORG_STATS_SQL,
  INSERT_CMS_ARTICLE_SQL,
  LIST_CMS_ARTICLES_PAGED_SQL,
  LIST_PLATFORM_SITE_SETTINGS_SQL,
  LIST_PLATFORM_TENANT_SUMMARIES_SQL,
  LIST_TENANT_AUDIT_LOGS_FOR_PLATFORM_SQL,
  LIST_TENANT_BRANCHES_WITH_SHOWCASE_SQL,
  PLATFORM_OVERVIEW_COUNTS_SQL,
  UPDATE_CMS_ARTICLE_SQL,
  UPDATE_PLATFORM_PLAN_LIMIT_SQL,
  UPDATE_PLATFORM_PLAN_SQL,
  UPSERT_PLATFORM_SITE_SETTING_SQL,
} from './platform-cms.queries';
import type {
  CmsArticleFaq,
  CmsArticleSection,
  DeleteCmsArticleRow,
  PlatformAboutConfig,
  PlatformCmsArticleRow,
  PlatformCmsArticleView,
  PlatformGlobalAuditRow,
  PlatformGlobalAuditView,
  PlatformGlobalOverviewView,
  PlatformHelpGuidesConfig,
  PlatformHomeFaqItem,
  PlatformOrgBasicRow,
  PlatformOverviewCountsRow,
  PlatformPlanUpdateRow,
  PlatformSiteProfileConfig,
  PlatformSiteSettingRow,
  PlatformTenantBranchRow,
  PlatformTenantSummaryView,
  PublicSiteConfigView,
  TenantLatestSubWithPriceRow,
  TenantOrgStatsRow,
} from './platform-cms.types';

const ALLOWED_SETTING_KEYS = new Set([
  'site_profile',
  'about_content',
  'help_guides',
  'home_faqs',
  'midtrans_payment_methods',
]);

const FALLBACK_SITE_PROFILE: PlatformSiteProfileConfig = {
  brand_name: 'Pawsnora',
  tagline: 'Direktori Klinik Hewan, Petshop & Platform Operasional Pet Care',
  description:
    'Temukan klinik hewan, IGD 24 jam, petshop, salon grooming & pet hotel terdekat dengan ulasan terverifikasi dan booking 24/7.',
  support_email: 'hellopawsnora@gmail.com',
  support_whatsapp: '+62 812-0000-0000',
  support_hours: 'Senin–Sabtu, 08.00–20.00 WIB',
  whatsapp_sla_label: 'Estimasi balas ±15 menit pada jam kerja',
  footer_summary:
    'Ekosistem digital untuk pemilik hewan dan pelaku usaha pet care di Indonesia—mendukung zona waktu WIB/WITA/WIT, pembayaran lokal QRIS, serta perlindungan data pribadi sesuai UU PDP.',
  country_served: 'Indonesia',
};

const FALLBACK_ABOUT_CONFIG: PlatformAboutConfig = {
  eyebrow: 'Tentang Pawsnora',
  headline: 'Infrastruktur Digital Terpadu untuk Ekosistem Perawatan Hewan Indonesia',
  lead: 'Pawsnora menjembatani pelaku usaha pet care dan pemilik hewan di seluruh Indonesia.',
  b2b_title: 'Untuk Mitra Bisnis (B2B)',
  b2b_description:
    'Sistem operasional multi-cabang dengan isolasi data per bisnis, POS, stok FEFO, rekam medis SOAP & akuntansi.',
  b2c_title: 'Untuk Pemilik Hewan (B2C)',
  b2c_description:
    'Direktori lokasi GPS, IGD 24 jam, belanja toko online cabang, buku vaksin digital & chat cabang gratis.',
};

const FALLBACK_HELP_CONFIG: PlatformHelpGuidesConfig = {
  headline: 'Kami Siap Membantu Tim Bisnis & Pemilik Anabul',
  business_guides: [],
  pawrent_guides: [],
};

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
    private readonly paymentGateway: PaymentGatewayAdapterService,
    private readonly subscriptions: SubscriptionsService,
    private readonly showcase: BranchShowcaseService,
  ) {}

  private mapArticleRow(row: PlatformCmsArticleRow): PlatformCmsArticleView {
    const keywords = Array.isArray(row.keywords_json)
      ? row.keywords_json.filter((k): k is string => typeof k === 'string')
      : [];
    const sections = Array.isArray(row.sections_json)
      ? (row.sections_json as CmsArticleSection[])
      : [];
    const faqs = Array.isArray(row.faqs_json) ? (row.faqs_json as CmsArticleFaq[]) : [];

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
      author_name: row.author_name,
      author_role: row.author_role,
      author_org_slug: row.author_org_slug,
      author_branch_code: row.author_branch_code,
      is_published: row.is_published,
      published_at: row.published_at.toISOString(),
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    };
  }

  // ==================== PUBLIC CMS & SITE CONFIG ====================

  private async listArticlesPaged(
    publishedOnly: boolean,
    query: { category?: string; q?: string; page?: string; page_size?: string } = {},
  ): Promise<EnvelopedPayload<PlatformCmsArticleView[]>> {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 50,
      maxPageSize: 100,
    });
    const cat = query.category?.trim() || null;
    const search = query.q?.trim() || null;
    const countRes = await this.prisma.queryGlobal<{ total: number }>(COUNT_CMS_ARTICLES_SQL, [
      publishedOnly,
      cat,
      search,
    ]);
    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
    const safePage = Math.min(pag.page, totalPages);
    const safeOffset = (safePage - 1) * pag.pageSize;

    const res = await this.prisma.queryGlobal<PlatformCmsArticleRow>(LIST_CMS_ARTICLES_PAGED_SQL, [
      publishedOnly,
      cat,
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
    const [settingsRes, midtransMethods, plans] = await Promise.all([
      this.prisma.queryGlobal<PlatformSiteSettingRow>(LIST_PLATFORM_SITE_SETTINGS_SQL),
      this.paymentGateway.listMidtransPaymentMethodsAsync(),
      this.subscriptions.listAvailablePlans(),
    ]);

    const byKey = new Map(settingsRes.rows.map((r) => [r.key, r.value_json]));
    const rawProfile = (byKey.get('site_profile') ?? {}) as Partial<PlatformSiteProfileConfig>;
    const rawAbout = (byKey.get('about_content') ?? {}) as Partial<PlatformAboutConfig>;
    const rawHelp = (byKey.get('help_guides') ?? {}) as Partial<PlatformHelpGuidesConfig>;
    const rawFaqs = byKey.get('home_faqs');
    const envAdminWa = process.env['ADMIN_WHATSAPP_NUMBER']?.trim();
    const mergedSiteProfile: PlatformSiteProfileConfig = {
      ...FALLBACK_SITE_PROFILE,
      ...rawProfile,
      ...(envAdminWa ? { support_whatsapp: envAdminWa } : {}),
    };

    return {
      site_profile: mergedSiteProfile,
      about_content: { ...FALLBACK_ABOUT_CONFIG, ...rawAbout },
      help_guides: {
        headline: rawHelp.headline ?? FALLBACK_HELP_CONFIG.headline,
        business_guides: Array.isArray(rawHelp.business_guides) ? rawHelp.business_guides : [],
        pawrent_guides: Array.isArray(rawHelp.pawrent_guides) ? rawHelp.pawrent_guides : [],
      },
      home_faqs: Array.isArray(rawFaqs) ? (rawFaqs as PlatformHomeFaqItem[]) : [],
      midtrans_enabled_methods: midtransMethods,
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

  // ==================== PLATFORM ADMIN: CMS ARTICLES ====================

  async listAllArticlesAdmin(
    query: { category?: string; q?: string; page?: string; page_size?: string } = {},
  ) {
    return this.listArticlesPaged(false, query);
  }

  async createCmsArticle(
    auth: AuthContext,
    dto: UpsertCmsArticleDto,
    correlationId?: string,
  ): Promise<PlatformCmsArticleView> {
    const slug = dto.slug?.trim() || slugifyTitle(dto.title);
    if (!slug) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Slug artikel tidak valid.',
      });
    }

    try {
      const res = await this.prisma.queryGlobal<PlatformCmsArticleRow>(INSERT_CMS_ARTICLE_SQL, [
        slug,
        dto.title.trim(),
        dto.summary.trim(),
        dto.category.trim(),
        dto.reading_minutes ?? 5,
        dto.cover_image_url?.trim() || null,
        dto.target_discover_href?.trim() || '/discover',
        dto.target_discover_label?.trim() || 'Cari Mitra Terdekat',
        dto.recommended_business_type?.trim() || 'VETERINARY_CLINIC',
        JSON.stringify(dto.keywords ?? []),
        JSON.stringify(dto.sections ?? []),
        JSON.stringify(dto.faqs ?? []),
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
    dto: Partial<UpsertCmsArticleDto>,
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

    try {
      const res = await this.prisma.queryGlobal<PlatformCmsArticleRow>(UPDATE_CMS_ARTICLE_SQL, [
        id,
        dto.slug !== undefined ? dto.slug.trim() : null,
        dto.title !== undefined ? dto.title.trim() : null,
        dto.summary !== undefined ? dto.summary.trim() : null,
        dto.category !== undefined ? dto.category.trim() : null,
        dto.reading_minutes ?? null,
        dto.cover_image_url !== undefined
          ? dto.cover_image_url?.trim() || null
          : existing.cover_image_url,
        dto.target_discover_href !== undefined ? dto.target_discover_href.trim() : null,
        dto.target_discover_label !== undefined ? dto.target_discover_label.trim() : null,
        dto.recommended_business_type !== undefined ? dto.recommended_business_type.trim() : null,
        dto.keywords !== undefined ? JSON.stringify(dto.keywords) : null,
        dto.sections !== undefined ? JSON.stringify(dto.sections) : null,
        dto.faqs !== undefined ? JSON.stringify(dto.faqs) : null,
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
    const [publicConfig, allMidtransCatalog, runtime] = await Promise.all([
      this.getPublicSiteConfig(),
      Promise.resolve(this.paymentGateway.getAllMidtransPaymentMethodsCatalog()),
      Promise.resolve(this.paymentGateway.getMidtransRuntimeStatus()),
    ]);
    return {
      ...publicConfig,
      midtrans_catalog: allMidtransCatalog,
      midtrans_runtime: runtime,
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
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: `Kunci pengaturan '${cleanKey}' tidak dikenal.`,
      });
    }
    if (dto.value === undefined || dto.value === null || typeof dto.value !== 'object') {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Nilai pengaturan wajib berupa objek atau array JSON valid.',
      });
    }

    const res = await this.prisma.queryGlobal<PlatformSiteSettingRow>(
      UPSERT_PLATFORM_SITE_SETTING_SQL,
      [cleanKey, JSON.stringify(dto.value), auth.userId],
    );

    if (cleanKey === 'midtrans_payment_methods') {
      this.paymentGateway.invalidateMidtransMethodsCache();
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
      value: res.rows[0]?.value_json ?? dto.value,
      updated_at: res.rows[0]?.updated_at?.toISOString() ?? new Date().toISOString(),
    };
  }

  async updatePlatformPlan(
    auth: AuthContext,
    planCode: string,
    dto: UpdatePlatformPlanDto,
    correlationId?: string,
  ) {
    const res = await this.prisma.queryGlobal<PlatformPlanUpdateRow>(UPDATE_PLATFORM_PLAN_SQL, [
      planCode.trim(),
      dto.name?.trim() ?? null,
      dto.description?.trim() ?? null,
      dto.price_amount ?? null,
    ]);
    const updated = res.rows[0];
    if (!updated) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: `Paket '${planCode}' tidak ditemukan.`,
      });
    }

    if (dto.max_branches !== undefined) {
      await this.prisma.queryGlobal(UPDATE_PLATFORM_PLAN_LIMIT_SQL, [
        updated.id,
        'limit.max_branches',
        dto.max_branches,
      ]);
    }
    if (dto.max_staff !== undefined) {
      await this.prisma.queryGlobal(UPDATE_PLATFORM_PLAN_LIMIT_SQL, [
        updated.id,
        'limit.max_staff',
        dto.max_staff,
      ]);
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
        max_branches: dto.max_branches ?? null,
        max_staff: dto.max_staff ?? null,
      },
    });

    return updated;
  }

  // ==================== PLATFORM ADMIN: GLOBAL OVERVIEW, TENANTS & AUDIT ====================

  async getGlobalOverview(): Promise<PlatformGlobalOverviewView> {
    const [countsRes, orgsRes] = await Promise.all([
      this.prisma.queryGlobal<PlatformOverviewCountsRow>(PLATFORM_OVERVIEW_COUNTS_SQL),
      this.prisma.queryGlobal<PlatformOrgBasicRow>(LIST_PLATFORM_TENANT_SUMMARIES_SQL),
    ]);
    const base = countsRes.rows[0];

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
          if (sub.status === 'ACTIVE') {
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

    return {
      total_organizations: Number(base?.total_organizations ?? 0),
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
    };
  }

  async listPlatformTenants(
    query: { q?: string; page?: string; page_size?: string } = {},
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
    const filtered = q
      ? items.filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.slug.toLowerCase().includes(q) ||
            t.branches.some(
              (b) => b.name.toLowerCase().includes(q) || (b.city ?? '').toLowerCase().includes(q),
            ),
        )
      : items;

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
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const updated = await this.showcase.upsertShowcaseMetaInTx(client, organizationId, branchId, {
        is_featured: dto.is_featured,
        featured_tagline:
          dto.featured_tagline !== undefined ? dto.featured_tagline?.trim() || null : undefined,
        featured_until:
          dto.featured_until !== undefined ? dto.featured_until?.trim() || null : undefined,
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

  async listGlobalAuditLogs(query: {
    organization_id?: string;
    action?: string;
    outcome?: string;
    q?: string;
    limit?: number;
    page?: string;
    page_size?: string;
  }): Promise<PlatformGlobalAuditView[] | EnvelopedPayload<PlatformGlobalAuditView[]>> {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 100,
    });
    const rawLimit = Number(query.limit ?? 50);
    const safeLimit = Number.isFinite(rawLimit) ? rawLimit : 50;
    const fetchCap = pag.requested
      ? Math.min(Math.max(200, pag.page * pag.pageSize), 500)
      : Math.min(Math.max(1, Math.trunc(safeLimit)), 200);
    const rawOrgFilter = query.organization_id?.trim() || null;
    if (
      rawOrgFilter &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawOrgFilter)
    ) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Parameter organization_id harus berupa UUID valid.',
      });
    }
    const orgFilter = rawOrgFilter;
    const actionFilter = query.action?.trim() || null;
    const outcomeFilter = query.outcome?.trim() || null;
    const searchFilter = query.q?.trim() || null;

    const orgIds = orgFilter
      ? [orgFilter]
      : (
          await this.prisma.queryGlobal<PlatformOrgBasicRow>(LIST_PLATFORM_TENANT_SUMMARIES_SQL)
        ).rows.map((o) => o.id);

    const collected: PlatformGlobalAuditView[] = [];
    const perOrgLimit = orgFilter ? fetchCap : Math.min(80, fetchCap);

    for (const orgId of orgIds) {
      const rows = await this.prisma.withTenantTransaction(orgId, async (client) => {
        const res = await client.query<PlatformGlobalAuditRow>(
          LIST_TENANT_AUDIT_LOGS_FOR_PLATFORM_SQL,
          [orgId, actionFilter, outcomeFilter, searchFilter, perOrgLimit],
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

    collected.sort((a, b) => b.created_at.localeCompare(a.created_at));
    if (!pag.requested) {
      return collected.slice(0, fetchCap);
    }
    const { slice, pagination } = paginateArray(collected, pag.page, pag.pageSize);
    return { data: slice, meta: { ...pagination } };
  }
}
