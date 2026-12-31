import type { LucideIcon } from 'lucide-react';
import type { CanonicalPlanCode } from '@/lib/cms-site-config.types';

export type { CanonicalPlanCode };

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
  readonly hardwareTierRow?: boolean;
}
