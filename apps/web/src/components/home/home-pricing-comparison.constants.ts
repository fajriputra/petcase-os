import type { PricingComparisonTabOption } from './home-pricing-comparison.types';

export const PRICING_COMPARISON_TABS: readonly PricingComparisonTabOption[] = [
  { key: 'starter', planCode: 'PETSHOP_STARTER', shortLabel: 'Starter' },
  { key: 'professional', planCode: 'CLINIC_PRO', shortLabel: 'Klinik Pro', popular: true },
  { key: 'enterprise', planCode: 'HOSPITAL_ENTERPRISE', shortLabel: 'RS & Jaringan' },
];
