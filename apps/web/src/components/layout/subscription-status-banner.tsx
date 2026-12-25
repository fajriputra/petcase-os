'use client';

import { SubscriptionAlertBanner } from './subscription-alert-banner';
import type { SubscriptionStatusBannerProps } from './subscription-status-banner.types';
import { SubscriptionTrialBanner } from './subscription-trial-banner';

export function SubscriptionStatusBanner({
  orgSlug,
  branchSuffix,
  pathname,
  subscription,
  canManageBilling,
}: SubscriptionStatusBannerProps) {
  if (!subscription) return null;
  const {
    status,
    plan_name: planName,
    trial_ends_at: trialEndsAt,
    grace_ends_at: graceEndsAt,
  } = subscription;

  if (status !== 'TRIALING' && status !== 'PAST_DUE' && status !== 'SUSPENDED') {
    return null;
  }

  const showAction = canManageBilling && !pathname.endsWith('/settings/subscription');
  const subscriptionHref = `/org/${orgSlug}/settings/subscription${branchSuffix}`;

  if (status === 'TRIALING') {
    return (
      <SubscriptionTrialBanner
        planName={planName}
        trialEndsAt={trialEndsAt}
        subscriptionHref={subscriptionHref}
        showAction={showAction}
      />
    );
  }

  return (
    <SubscriptionAlertBanner
      planName={planName}
      isSuspended={status === 'SUSPENDED'}
      graceEndsAt={graceEndsAt}
      subscriptionHref={subscriptionHref}
      showAction={showAction}
    />
  );
}
