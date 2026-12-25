import type { OrgSubscriptionSummary } from '../workspace-shell.types';

export interface SubscriptionStatusBannerProps {
  orgSlug: string;
  branchSuffix: string;
  pathname: string;
  subscription: OrgSubscriptionSummary | null | undefined;
  canManageBilling: boolean;
}

export interface SubscriptionTrialBannerProps {
  planName: string;
  trialEndsAt: string | null;
  subscriptionHref: string;
  showAction: boolean;
}

export interface SubscriptionAlertBannerProps {
  planName: string;
  isSuspended: boolean;
  graceEndsAt: string | null;
  subscriptionHref: string;
  showAction: boolean;
}
