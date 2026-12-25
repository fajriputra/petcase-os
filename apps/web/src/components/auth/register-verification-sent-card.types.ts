import type { TrialBillingInterval, TrialPlanCode } from '@/lib/trial-intent';

export interface RegisterVerificationSentCardProps {
  email: string;
  accountType: 'business' | 'pet_parent';
  emailSent: boolean;
  planCode?: TrialPlanCode;
  billingInterval?: TrialBillingInterval;
  onChangeEmail: () => void;
}
