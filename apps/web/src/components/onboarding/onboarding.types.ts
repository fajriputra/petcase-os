import type { LucideIcon } from 'lucide-react';
import type { OnboardingValues } from '@/lib/forms/schemas';

export interface OnboardingBusinessOption {
  readonly value: OnboardingValues['businessType'];
  readonly title: string;
  readonly desc: string;
  readonly plan: string;
  readonly icon: LucideIcon;
}

export interface OnboardingAdvancedFieldsProps {
  values: OnboardingValues;
  errors: Partial<Record<keyof OnboardingValues, string>>;
  onSlugChange: (value: string) => void;
  onBranchNameChange: (value: string) => void;
  onCountryChange: (value: string) => void;
  onTimezoneChange: (value: string) => void;
  onCurrencyChange: (value: string) => void;
  onBlurField: (field: keyof OnboardingValues) => void;
}

export interface OnboardingFormProps {
  email?: string;
  emailVerifiedAt?: string | null;
}

export type OnboardingBlockedReason = 'already_owns_org' | 'portal' | 'staff';

export interface OnboardingAccessBlockedStateProps {
  reason: OnboardingBlockedReason;
  existingOrgName?: string;
  dashboardHref?: string;
  subscriptionHref?: string;
}
