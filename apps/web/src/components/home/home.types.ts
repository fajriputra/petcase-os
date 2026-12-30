import type { LucideIcon } from 'lucide-react';

export type HomeAudienceMode = 'business' | 'pet_parent';

export interface HomeCategoryShortcut {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly href: string;
  readonly icon: LucideIcon;
  readonly urgent?: boolean;
}

export interface HomeQuickFilter {
  readonly id: 'all' | 'emergency' | 'ecommerce' | 'clinic' | 'petshop';
  readonly label: string;
}

export interface HomeStepItem {
  readonly step: string;
  readonly title: string;
  readonly description: string;
  readonly icon: LucideIcon;
}

export interface HomePainComparisonRow {
  readonly manual: string;
  readonly modern: string;
}

export interface HomeOutcomeCard {
  readonly title: string;
  readonly description: string;
  readonly icon: LucideIcon;
}

export interface HomeModuleTab {
  readonly id: 'grooming' | 'pos' | 'hotel' | 'clinic' | 'chat' | 'loyalty';
  readonly label: string;
  readonly headline: string;
  readonly summary: string;
  readonly bullets: readonly string[];
  readonly previewTitle: string;
  readonly previewBadge: string;
  readonly previewMetrics: readonly { readonly label: string; readonly value: string }[];
  readonly previewRows: readonly {
    readonly title: string;
    readonly detail: string;
    readonly status: string;
  }[];
  readonly icon: LucideIcon;
}

export interface HomeAdvantageCard {
  readonly badge: string;
  readonly title: string;
  readonly description: string;
  readonly icon: LucideIcon;
}

export interface HomeTrustCard {
  readonly badge: string;
  readonly title: string;
  readonly description: string;
  readonly icon: LucideIcon;
}

export type CanonicalPlanCode = 'PETSHOP_STARTER' | 'CLINIC_PRO' | 'HOSPITAL_ENTERPRISE';

export interface PublicPlanApiItem {
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly billing_interval: string;
  readonly currency_code: string;
  readonly price_amount: string;
  readonly annual_price_amount: string;
  readonly annual_monthly_equivalent: string;
  readonly annual_savings_amount: string;
  readonly annual_free_months: number;
  readonly max_branches: number | null;
  readonly max_staff: number | null;
  readonly enabled_modules: string[];
}

export interface HomePricingTier {
  readonly id: CanonicalPlanCode;
  readonly name: string;
  readonly subtitle: string;
  readonly popular?: boolean;
  readonly monthlyPrice: number;
  readonly annualTotal: number;
  readonly annualMonthlyEquivalent: number;
  readonly annualSavings: number;
  readonly branchLimit: string;
  readonly staffLimit: string;
  readonly features: readonly string[];
  readonly ctaLabel: string;
}

export interface HomePricingComparisonRow {
  readonly feature: string;
  readonly starter: string | boolean;
  readonly professional: string | boolean;
  readonly enterprise: string | boolean;
  readonly requiredModules?: readonly string[];
}

export interface HomeFaqItem {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}
