import type { ReactNode } from 'react';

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
  created_at: string;
  subscription_status: string | null;
  plan_code: string | null;
  plan_name: string | null;
  price_amount: string | null;
  active_branches_count: number;
  active_staff_count: number;
  branches: PlatformTenantBranchItem[];
}

export interface CmsArticleSectionItem {
  heading: string;
  paragraphs: string[];
  checklist?: string[];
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
  author_name: string | null;
  author_role: string | null;
  author_org_slug: string | null;
  author_branch_code: string | null;
  is_published: boolean;
  published_at: string;
  created_at: string;
  updated_at: string;
}

export interface PlatformSiteProfile {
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

export interface PlatformAboutContent {
  eyebrow: string;
  headline: string;
  lead: string;
  b2b_title: string;
  b2b_description: string;
  b2c_title: string;
  b2c_description: string;
}

export interface PlatformHelpGuidesContent {
  headline: string;
  business_guides: Array<{ title: string; detail: string }>;
  pawrent_guides: Array<{ title: string; detail: string }>;
}

export interface PlatformHomeFaqEntry {
  id: string;
  question: string;
  answer: string;
}

export interface MidtransMethodCatalogEntry {
  code: string;
  label: string;
  group: string;
  description: string;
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

export interface PublicSiteConfigResponse {
  site_profile: PlatformSiteProfile;
  about_content: PlatformAboutContent;
  help_guides: PlatformHelpGuidesContent;
  home_faqs: PlatformHomeFaqEntry[];
  midtrans_enabled_methods: MidtransMethodCatalogEntry[];
  plans: PlatformPlanEntry[];
}

export interface AdminCmsSettingsResponse extends PublicSiteConfigResponse {
  midtrans_catalog: MidtransMethodCatalogEntry[];
  midtrans_runtime: {
    configured: boolean;
    isProduction: boolean;
    mode: 'LIVE' | 'SANDBOX';
  };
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
  isFeatured: boolean;
  tagline: string;
  until: string;
}

export interface PlatformFeaturedAdEditorProps {
  draft: FeaturedAdDraft;
  saving: boolean;
  onChange: (next: FeaturedAdDraft) => void;
  onCancel: () => void;
  onSave: () => void;
}

export interface CmsArticleFormState {
  id: string | null;
  slug: string;
  title: string;
  summary: string;
  category: string;
  readingMinutes: string;
  targetDiscoverHref: string;
  targetDiscoverLabel: string;
  recommendedBusinessType: string;
  keywordsCsv: string;
  bodyMarkdown: string;
  faqText: string;
  authorName: string;
  authorRole: string;
  authorOrgSlug: string;
  authorBranchCode: string;
  isPublished: boolean;
}

export interface PlatformCmsArticleEditorProps {
  form: CmsArticleFormState;
  saving: boolean;
  onChange: (next: CmsArticleFormState) => void;
  onCancel: () => void;
  onSave: () => void;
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
}

export interface PlatformCmsMidtransPanelProps {
  settings: AdminCmsSettingsResponse;
  enabledCodes: string[];
  saving: boolean;
  onToggle: (code: string) => void;
  onSave: () => void;
}

export interface PlatformCmsPlanPricingPanelProps {
  plans: PlatformPlanEntry[];
  drafts: Record<string, PlatformPlanDraft>;
  saving: boolean;
  onUpdateDraft: (code: string, next: PlatformPlanDraft) => void;
  onSavePlan: (code: string) => void;
}
