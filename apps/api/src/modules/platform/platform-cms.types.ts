export interface CmsArticleSection {
  heading: string;
  paragraphs: string[];
  checklist?: string[];
  bullets?: string[];
}

export interface CmsArticleFaq {
  question: string;
  answer: string;
}

export interface PlatformCmsArticleRow {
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
  content_json?: unknown;
  content_html?: string | null;
  author_type?: string;
  author_name: string | null;
  author_role: string | null;
  author_org_slug: string | null;
  author_org_name?: string | null;
  author_branch_code: string | null;
  author_branch_name?: string | null;
  author_branch_city?: string | null;
  author_pet_name?: string | null;
  species_tag?: string;
  moderation_status?: string;
  moderation_note?: string | null;
  views_count?: number;
  likes_count?: number;
  bookmarks_count?: number;
  is_published: boolean;
  published_at: Date;
  created_at: Date;
  updated_at: Date;
}

export interface PlatformCmsArticleView {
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
  author_type: string;
  author_name: string | null;
  author_role: string | null;
  author_org_slug: string | null;
  author_org_name: string | null;
  author_branch_code: string | null;
  author_branch_name: string | null;
  author_branch_city: string | null;
  author_pet_name: string | null;
  species_tag: string;
  moderation_status: string;
  moderation_note: string | null;
  views_count: number;
  likes_count: number;
  bookmarks_count: number;
  is_published: boolean;
  published_at: string;
  created_at: string;
  updated_at: string;
}

export interface PlatformSiteSettingRow {
  key: string;
  value_json: Record<string, unknown> | unknown[];
  updated_at: Date;
}

export interface CmsRichTextBlock {
  html: string;
  json: Record<string, unknown> | null;
}

export interface PlatformSiteProfileConfig {
  brand_name: string;
  tagline: string;
  description: string;
  support_email: string;
  support_whatsapp: string;
  support_hours: string;
  whatsapp_sla_label: string;
  footer_summary: string;
  country_served: string;
}

export interface PlatformAboutConfig {
  eyebrow: string;
  headline: string;
  lead: string;
  lead_rich?: CmsRichTextBlock;
  b2b_title: string;
  b2b_description: string;
  b2b_description_rich?: CmsRichTextBlock;
  b2c_title: string;
  b2c_description: string;
  b2c_description_rich?: CmsRichTextBlock;
}

export interface PlatformHomeHeroConfig {
  eyebrow: string;
  headline: string;
  subheadline: string;
  primary_cta_label: string;
  secondary_cta_label: string;
  trust_note: string;
}

export interface PlatformHelpGuideEntry {
  title: string;
  detail: string;
  detail_rich?: CmsRichTextBlock;
}

export interface PlatformHelpGuidesConfig {
  headline: string;
  business_guides: PlatformHelpGuideEntry[];
  pawrent_guides: PlatformHelpGuideEntry[];
}

export interface PlatformHomeFaqItem {
  id: string;
  question: string;
  answer: string;
  answer_rich?: CmsRichTextBlock;
}

export type PlatformAnnouncementTone = 'forest' | 'warn' | 'info';

export interface PlatformAnnouncementBannerConfig {
  is_active: boolean;
  badge: string;
  title: string;
  message: string;
  message_rich?: CmsRichTextBlock;
  cta_label: string;
  cta_href: string;
  tone: PlatformAnnouncementTone;
  show_on_web: boolean;
  show_on_mobile: boolean;
}

export interface PlatformLegalDocumentEntry {
  eyebrow: string;
  title: string;
  updated_label: string;
  content_rich: CmsRichTextBlock;
}

export interface PlatformLegalDocumentsConfig {
  privacy: PlatformLegalDocumentEntry;
  terms: PlatformLegalDocumentEntry;
}

export type CanonicalPlanCode = 'PETSHOP_STARTER' | 'CLINIC_PRO' | 'HOSPITAL_ENTERPRISE';

export interface PlatformPlanPresentationItem {
  code: CanonicalPlanCode;
  popular: boolean;
  features: string[];
  hardware_tier_label: string;
}

export interface PlatformPlanPresentationsConfig {
  items: PlatformPlanPresentationItem[];
}

export interface PlatformFeatureCardItem {
  id: string;
  badge: string;
  title: string;
  description: string;
  icon_key: string;
}

export interface PlatformStepCardItem {
  step: string;
  title: string;
  description: string;
  icon_key: string;
}

export interface PlatformMobileAboutPillar {
  id: string;
  title: string;
  description: string;
  description_rich?: CmsRichTextBlock;
  icon_key: string;
}

export interface PlatformPawrentAppConfig {
  home_badge: string;
  home_headline: string;
  home_description: string;
  home_description_rich?: CmsRichTextBlock;
  home_benefits: string[];
  home_portal_eyebrow: string;
  home_portal_title: string;
  home_portal_description: string;
  app_hero_badge: string;
  app_hero_headline: string;
  app_hero_description: string;
  app_features_title: string;
  app_features: PlatformFeatureCardItem[];
  app_steps_title: string;
  app_steps: PlatformStepCardItem[];
  mobile_about_pillars: PlatformMobileAboutPillar[];
  mobile_home_community_badge: string;
  mobile_home_community_title: string;
  mobile_home_community_subtitle: string;
  account_deletion_title: string;
  account_deletion_info: string;
  account_deletion_info_rich?: CmsRichTextBlock;
}

export interface PlatformHomeModuleTabItem {
  id: string;
  label: string;
  icon_key: string;
  headline: string;
  summary: string;
  summary_rich?: CmsRichTextBlock;
  bullets: string[];
  preview_title: string;
  preview_badge: string;
  preview_metrics: Array<{ label: string; value: string }>;
  preview_rows: Array<{ title: string; detail: string; status: string }>;
}

export interface PlatformHomeLandingConfig {
  modules_eyebrow: string;
  modules_headline: string;
  modules_subheadline: string;
  modules: PlatformHomeModuleTabItem[];
  advantages_eyebrow: string;
  advantages_headline: string;
  advantages: PlatformFeatureCardItem[];
  trust_eyebrow: string;
  trust_headline: string;
  trust_cards: PlatformFeatureCardItem[];
  onboarding_eyebrow: string;
  onboarding_headline: string;
  onboarding_steps: PlatformStepCardItem[];
  bottom_cta_eyebrow: string;
  bottom_cta_headline: string;
  bottom_cta_description: string;
}

export interface PublicSiteConfigView {
  site_profile: PlatformSiteProfileConfig;
  about_content: PlatformAboutConfig;
  home_hero: PlatformHomeHeroConfig;
  help_guides: PlatformHelpGuidesConfig;
  home_faqs: PlatformHomeFaqItem[];
  announcement_banner: PlatformAnnouncementBannerConfig;
  legal_documents: PlatformLegalDocumentsConfig;
  plan_presentations: PlatformPlanPresentationsConfig;
  pawrent_app_content: PlatformPawrentAppConfig;
  home_landing_sections: PlatformHomeLandingConfig;
  coolpay_enabled_methods: Array<{
    code: string;
    label: string;
    group: string;
    description: string;
    fee_label?: string;
    min_amount?: number;
    max_amount?: number;
    expires_in_seconds?: number;
  }>;
  plans: Array<{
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
  }>;
}

export interface PlatformGlobalOverviewView {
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
  truncated_notice: string | null;
}

export interface PlatformOrganizationOptionRow {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export type PlatformOrganizationOptionView = PlatformOrganizationOptionRow;

export interface PlatformGlobalAuditRow {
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
  created_at: Date;
}

export interface PlatformGlobalAuditView {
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

export interface PlatformTenantSummaryRow {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  status: string;
  created_at: Date;
  subscription_status: string | null;
  plan_code: string | null;
  plan_name: string | null;
  price_amount: string | null;
  active_branches_count: string;
  active_staff_count: string;
}

export interface PlatformTenantBranchRow {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  city: string | null;
  province: string | null;
  is_active: boolean;
  is_listed: boolean | null;
  showcase_metadata: Record<string, unknown> | null;
}

export interface PlatformTenantSummaryView {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  status: string;
  auto_publish_articles: boolean;
  created_at: string;
  subscription_status: string | null;
  plan_code: string | null;
  plan_name: string | null;
  price_amount: string | null;
  active_branches_count: number;
  active_staff_count: number;
  branches: Array<{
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
  }>;
}

export interface PlatformPlanUpdateRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_amount: string;
}

export interface PlatformPlanUpdateResult extends PlatformPlanUpdateRow {
  synced_organizations_count: number;
}

export interface PlatformOverviewCountsRow {
  total_organizations: string;
  active_organizations: string;
  total_users: string;
  published_articles: string;
  draft_articles: string;
}

export interface PlatformOrgBasicRow {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  status: string;
  auto_publish_articles: boolean;
  created_at: Date;
}

export interface PlatformOrgIdRow {
  id: string;
}

export interface OrgLatestSubForSyncRow {
  plan_id: string;
  status: string;
}

export interface BranchActiveCheckRow {
  id: string;
  is_active: boolean;
}

export interface TenantOrgStatsRow {
  active_branches: string;
  active_staff: string;
  pending_outbox: string;
  failed_outbox: string;
}

export interface TenantLatestSubWithPriceRow {
  status: string;
  plan_code: string;
  plan_name: string;
  price_amount: string;
}

export interface DeleteCmsArticleRow {
  id: string;
}

export interface PlatformAuditLogQueryInput {
  organization_id?: string;
  action?: string;
  outcome?: string;
  q?: string;
  date_from?: string;
  date_to?: string;
  limit?: number;
  page?: string;
  page_size?: string;
}
