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
