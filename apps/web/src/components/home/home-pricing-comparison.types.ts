import type { HomePricingComparisonRow, HomePricingTier } from './home.types';

export type PricingComparisonPlanKey = 'starter' | 'professional' | 'enterprise';

export interface PricingComparisonTabOption {
  readonly key: PricingComparisonPlanKey;
  readonly planCode: HomePricingTier['id'];
  readonly shortLabel: string;
  readonly popular?: boolean;
}

export interface HomePricingComparisonProps {
  rows: readonly HomePricingComparisonRow[];
  tiers: readonly HomePricingTier[];
  annual: boolean;
  billingParam: 'MONTHLY' | 'YEARLY';
  isBusinessUser: boolean;
  onSelectPlan: (planCode: HomePricingTier['id']) => void;
}
