import type { ReactNode } from 'react';
import type {
  CanonicalPlanCode,
  CmsRichTextBlock,
  PlatformAboutConfig,
  PlatformAnnouncementBannerConfig,
  PlatformAnnouncementTone,
  PlatformFeatureCardItem,
  PlatformHelpGuideEntry,
  PlatformHelpGuidesConfig,
  PlatformHomeFaqItem,
  PlatformHomeHeroConfig,
  PlatformHomeLandingConfig,
  PlatformHomeModuleTabItem,
  PlatformLegalDocumentEntry,
  PlatformLegalDocumentsConfig,
  PlatformMobileAboutPillar,
  PlatformPawrentAppConfig,
  PlatformPlanPresentationItem,
  PlatformPlanPresentationsConfig,
  PlatformSiteProfileConfig,
  PlatformStepCardItem,
} from '@/lib/cms-site-config.types';

export type {
  CanonicalPlanCode,
  CmsRichTextBlock,
  PlatformAboutConfig,
  PlatformAnnouncementBannerConfig,
  PlatformAnnouncementTone,
  PlatformFeatureCardItem,
  PlatformHelpGuideEntry,
  PlatformHelpGuidesConfig,
  PlatformHomeFaqItem,
  PlatformHomeHeroConfig,
  PlatformHomeLandingConfig,
  PlatformHomeModuleTabItem,
  PlatformLegalDocumentEntry,
  PlatformLegalDocumentsConfig,
  PlatformMobileAboutPillar,
  PlatformPawrentAppConfig,
  PlatformPlanPresentationItem,
  PlatformPlanPresentationsConfig,
  PlatformSiteProfileConfig,
  PlatformStepCardItem,
};

export interface MaintenanceCycleSummary {
  executed_at: string;
  outbox: {
    published: number;
    failed: number;
  };
  webhooks: {
    enqueued: number;
    delivered: number;
    simulated: number;
    failed: number;
    circuit_broken: number;
  };
  whatsapp: {
    skipped_quiet_hours: boolean;
    sent: number;
    simulated: number;
    failed: number;
    deferred: number;
  };
  files: {
    orphans_deleted: number;
    scanned_clean: number;
    scanned_rejected: number;
    clamav_enabled: boolean;
    expired_sessions_removed: number;
  };
  subscriptions: {
    reminders_sent: number;
    marked_past_due: number;
    suspended: number;
  };
  storefront_orders: {
    expired_orders: number;
    released_reservations: number;
  };
}

export interface PlatformGlobalOverview {
  total_organizations: number;
  active_organizations: number;
  total_active_branches: number;
  listed_public_branches: number;
  featured_branches: number;
  total_users: number;
  subscriptions_by_status: Record<string, number>;
  estimated_mrr_idr: string;
  published_articles: number;
  draft_articles: number;
  pending_outbox_events: number;
  failed_outbox_events: number;
  truncated_notice?: string | null;
}

export interface PlatformOrganizationOption {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export interface PlatformGlobalAuditEntry {
  id: string;
  organization_id: string | null;
  organization_name: string | null;
  organization_slug: string | null;
  branch_id: string | null;
  actor_user_id: string | null;
  actor_email: string | null;
  actor_name: string | null;
  actor_type: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  outcome: string;
  ip_address: string | null;
  correlation_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface PlatformTenantBranchItem {
  id: string;
  code: string;
  name: string;
  city: string | null;
  province: string | null;
  is_active: boolean;
  is_listed: boolean;
  is_featured: boolean;
  featured_tagline: string | null;
  featured_until: string | null;
}

export interface PlatformTenantItem {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  status: string;
  auto_publish_articles?: boolean;
  created_at: string;
  subscription_status: string | null;
  plan_code: string | null;
  plan_name: string | null;
  price_amount: string | null;
  active_branches_count: number;
  active_staff_count: number;
  branches: PlatformTenantBranchItem[];
}

export type ArticleAuthorType = 'PLATFORM' | 'BUSINESS' | 'PET_PARENT';

export type ArticleModerationStatus = 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'REJECTED';

export type ArticleSpeciesTag = 'ALL' | 'CAT' | 'DOG' | 'BIRD' | 'RABBIT' | 'EXOTIC';

export type ArticleReportStatus = 'OPEN' | 'RESOLVED' | 'DISMISSED';

export type ArticleReportReason =
  | 'MISINFORMASI_MEDIS'
  | 'SPAM_PROMOSI'
  | 'KONTEN_TIDAK_PANTAS'
  | 'PLAGIARISME'
  | 'LAINNYA';

export interface CmsArticleSectionItem {
  heading: string;
  paragraphs: string[];
  checklist?: string[];
  bullets?: string[];
}

export interface CmsArticleFaqItem {
  question: string;
  answer: string;
}

export interface PlatformCmsArticleItem {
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
  sections: CmsArticleSectionItem[];
  faqs: CmsArticleFaqItem[];
  content_json?: Record<string, unknown> | null;
  content_html?: string | null;
  author_type?: ArticleAuthorType | string;
  author_name: string | null;
  author_role: string | null;
  author_org_slug: string | null;
  author_org_name?: string | null;
  author_branch_code: string | null;
  author_branch_name?: string | null;
  author_branch_city?: string | null;
  author_pet_name?: string | null;
  species_tag?: ArticleSpeciesTag | string;
  moderation_status?: ArticleModerationStatus | string;
  moderation_note?: string | null;
  views_count?: number;
  likes_count?: number;
  bookmarks_count?: number;
  is_published: boolean;
  published_at: string;
  created_at: string;
  updated_at: string;
}

export interface PlatformCmsArticleReportItem {
  id: string;
  article_id: string;
  article_slug: string;
  article_title: string;
  author_name: string | null;
  author_type: ArticleAuthorType | string;
  moderation_status: ArticleModerationStatus | string;
  reporter_user_id: string;
  reporter_name: string;
  reporter_email: string;
  reason: ArticleReportReason | string;
  details: string | null;
  status: ArticleReportStatus | string;
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
}

export type PlatformSiteProfile = PlatformSiteProfileConfig;
export type PlatformAboutContent = PlatformAboutConfig;
export type PlatformHomeHeroContent = PlatformHomeHeroConfig;
export type PlatformHelpGuidesContent = PlatformHelpGuidesConfig;
export type PlatformHomeFaqEntry = PlatformHomeFaqItem;

export interface CoolpayPaymentMethodOption {
  code: string;
  label: string;
  group: string;
  description: string;
  fee_label?: string;
  min_amount?: number;
  max_amount?: number;
  expires_in_seconds?: number;
}

export interface PlatformPlanEntry {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_amount: string;
  annual_price_amount: string;
  annual_monthly_equivalent: string;
  annual_savings_amount: string;
  max_branches: number | null;
  max_staff: number | null;
  enabled_modules: string[];
}

export interface PlatformPlanUpdateResponse {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_amount: string;
  synced_organizations_count: number;
}

export interface PublicSiteConfigResponse {
  site_profile: PlatformSiteProfileConfig;
  about_content: PlatformAboutConfig;
  home_hero?: PlatformHomeHeroConfig;
  help_guides: PlatformHelpGuidesConfig;
  home_faqs: PlatformHomeFaqItem[];
  announcement_banner?: PlatformAnnouncementBannerConfig;
  legal_documents?: PlatformLegalDocumentsConfig;
  plan_presentations?: PlatformPlanPresentationsConfig;
  pawrent_app_content?: PlatformPawrentAppConfig;
  home_landing_sections?: PlatformHomeLandingConfig;
  coolpay_enabled_methods: CoolpayPaymentMethodOption[];
  plans: PlatformPlanEntry[];
}

export interface AdminCmsSettingsResponse extends PublicSiteConfigResponse {
  home_hero: PlatformHomeHeroConfig;
  coolpay_catalog: CoolpayPaymentMethodOption[];
  coolpay_runtime: {
    configured: boolean;
    isProduction: boolean;
    mode: 'LIVE' | 'SANDBOX';
  };
  whatsapp_env_override_active?: boolean;
}

export type PlatformCmsTabId = 'articles' | 'site' | 'plans';

export interface PlatformShellProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  mfaBlocked?: boolean;
  children: ReactNode;
}

export interface FeaturedAdDraft {
  orgId: string;
  branchId: string;
  branchLabel: string;
  cityLabel: string;
  isFeatured: boolean;
  tagline: string;
  until: string;
}

export interface PlatformFeaturedAdEditorProps {
  draft: FeaturedAdDraft;
  saving: boolean;
  error?: string | null;
  onChange: (next: FeaturedAdDraft) => void;
}

export interface CmsArticleSectionDraft {
  id: string;
  heading: string;
  paragraphs: string[];
  checklist: string[];
}

export interface CmsArticleFaqDraft {
  id: string;
  question: string;
  answer: string;
}

export interface CmsArticleFormState {
  id: string | null;
  slug: string;
  title: string;
  summary: string;
  category: string;
  speciesTag: ArticleSpeciesTag;
  readingMinutes: string;
  coverImageUrl: string;
  targetDiscoverHref: string;
  targetDiscoverLabel: string;
  recommendedBusinessType: string;
  keywordsCsv: string;
  contentJson: Record<string, unknown> | null;
  contentHtml: string;
  sections: CmsArticleSectionDraft[];
  faqs: CmsArticleFaqDraft[];
  authorName: string;
  authorRole: string;
  authorOrgSlug: string;
  authorBranchCode: string;
  isPublished: boolean;
  notifyUsers: boolean;
}

export interface PlatformCmsArticleEditorProps {
  form: CmsArticleFormState;
  errors: Record<string, string>;
  onChange: (next: CmsArticleFormState) => void;
}

export interface PlatformCmsSettingsSectionProps {
  settings: AdminCmsSettingsResponse;
  saving: boolean;
  onSaveSetting: (key: string, value: unknown) => void;
}

export interface PlatformCmsTabProps {
  settings: AdminCmsSettingsResponse;
}

export interface PlatformPlanDraft {
  name: string;
  description: string;
  price: string;
  maxBranches: string;
  maxStaff: string;
  unlimitedBranches: boolean;
  unlimitedStaff: boolean;
}

export interface PlatformCmsCoolpayPanelProps {
  settings: AdminCmsSettingsResponse;
  enabledCodes: string[];
  saving: boolean;
  onToggle: (code: string) => void;
  onSetCodes: (codes: string[]) => void;
  onSave: () => void;
}

export interface PlatformCmsPlanPricingPanelProps {
  plans: PlatformPlanEntry[];
  drafts: Record<string, PlatformPlanDraft>;
  savingPlanCode: string | null;
  onUpdateDraft: (code: string, next: PlatformPlanDraft) => void;
  onSavePlan: (code: string) => void;
}
