'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { OnboardingAccessBlockedState } from '@/components/onboarding/onboarding-access-blocked-state';
import { OnboardingForm } from '@/components/onboarding/onboarding-form';
import { OnboardingLoadingState } from '@/components/onboarding/onboarding-loading-state';
import type { OnboardingBlockedReason } from '@/components/onboarding/onboarding.types';
import type { CurrentUser, MyOrganizationSummary } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await apiRequest<CurrentUser>('/me')).data,
  });

  const needsOrgCheck = Boolean(
    meQuery.data &&
      !meQuery.data.can_create_organization &&
      meQuery.data.principal_type !== 'PORTAL_CUSTOMER',
  );

  const orgsQuery = useQuery({
    queryKey: ['me', 'organizations'],
    enabled: needsOrgCheck,
    queryFn: async () => (await apiRequest<MyOrganizationSummary[]>('/me/organizations')).data,
  });

  useEffect(() => {
    if (meQuery.error instanceof ApiClientError && meQuery.error.isUnauthenticated) {
      queryClient.clear();
      router.replace('/auth/login?reason=expired');
    }
  }, [meQuery.error, queryClient, router]);

  if (meQuery.isLoading || (needsOrgCheck && orgsQuery.isLoading)) {
    return <OnboardingLoadingState />;
  }

  if (meQuery.data && !meQuery.data.can_create_organization) {
    if (meQuery.data.principal_type === 'PORTAL_CUSTOMER') {
      return <OnboardingAccessBlockedState reason="portal" />;
    }

    const orgs = orgsQuery.data ?? [];
    const ownedOrg = orgs.find((o) => o.roles.some((r) => r.role_code === 'ORG_OWNER'));
    const targetOrg = ownedOrg ?? orgs[0];
    const firstBranch = targetOrg?.branches[0];
    const branchSuffix = firstBranch ? `?branch=${encodeURIComponent(firstBranch.code)}` : '';
    const reason: OnboardingBlockedReason = ownedOrg ? 'already_owns_org' : 'staff';

    return (
      <OnboardingAccessBlockedState
        reason={reason}
        existingOrgName={targetOrg?.name}
        dashboardHref={
          targetOrg ? `/org/${targetOrg.slug}/dashboard${branchSuffix}` : '/select-org?chosen=1'
        }
        subscriptionHref={
          ownedOrg ? `/org/${ownedOrg.slug}/settings/subscription${branchSuffix}` : undefined
        }
      />
    );
  }

  return (
    <Suspense fallback={<OnboardingLoadingState />}>
      <OnboardingForm
        email={meQuery.data?.email}
        emailVerifiedAt={meQuery.data?.email_verified_at}
      />
    </Suspense>
  );
}
