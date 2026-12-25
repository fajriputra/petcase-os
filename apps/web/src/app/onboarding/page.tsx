'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { OnboardingAccessBlockedState } from '@/components/onboarding/onboarding-access-blocked-state';
import { OnboardingForm } from '@/components/onboarding/onboarding-form';
import { OnboardingLoadingState } from '@/components/onboarding/onboarding-loading-state';
import type { CurrentUser } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await apiRequest<CurrentUser>('/me')).data,
  });

  useEffect(() => {
    if (meQuery.error instanceof ApiClientError && meQuery.error.isUnauthenticated) {
      queryClient.clear();
      router.replace('/auth/login?reason=expired');
    }
  }, [meQuery.error, queryClient, router]);

  if (meQuery.isLoading) {
    return <OnboardingLoadingState />;
  }

  if (meQuery.data && !meQuery.data.can_create_organization) {
    return <OnboardingAccessBlockedState />;
  }

  return (
    <Suspense fallback={<OnboardingLoadingState />}>
      <OnboardingForm
        email={meQuery.data?.email}
        emailVerifiedAt={meQuery.data?.email_verified_at}
        trialEligible={meQuery.data?.trial_eligible ?? true}
      />
    </Suspense>
  );
}
