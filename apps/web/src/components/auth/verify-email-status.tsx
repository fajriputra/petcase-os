'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef } from 'react';
import { VerifyEmailError } from '@/components/auth/verify-email-error';
import { VerifyEmailLoading } from '@/components/auth/verify-email-loading';
import { VerifyEmailMissingToken } from '@/components/auth/verify-email-missing-token';
import { VerifyEmailSuccess } from '@/components/auth/verify-email-success';
import { apiRequest } from '@/lib/api-client';
import {
  buildTrialQueryString,
  loadTrialIntent,
  normalizeTrialBillingInterval,
  normalizeTrialPlanCode,
  saveTrialIntent,
} from '@/lib/trial-intent';
import type { VerifyEmailApiResponse } from './verify-email.types';

export function VerifyEmailStatus() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const token = searchParams.get('token')?.trim() ?? '';
  const urlPlan = normalizeTrialPlanCode(searchParams.get('plan'));
  const urlBilling = normalizeTrialBillingInterval(searchParams.get('billing'));
  const savedIntent = loadTrialIntent();
  const effectivePlan = urlPlan ?? savedIntent.planCode;
  const effectiveBilling = urlBilling ?? savedIntent.billingInterval;
  const startedRef = useRef(false);

  useEffect(() => {
    if (urlPlan || urlBilling) {
      saveTrialIntent({ planCode: urlPlan, billingInterval: urlBilling });
    }
  }, [urlPlan, urlBilling]);

  const verifyMutation = useMutation({
    mutationFn: (rawToken: string) =>
      apiRequest<VerifyEmailApiResponse>('/auth/verify-email', {
        method: 'POST',
        body: { token: rawToken, transport: 'COOKIE' },
      }),
    onSuccess: (res) => {
      if (res.data.auto_logged_in) {
        queryClient.clear();
      } else {
        void queryClient.invalidateQueries({ queryKey: ['me'] });
      }
    },
  });

  useEffect(() => {
    if (!token || startedRef.current) return;
    startedRef.current = true;
    verifyMutation.mutate(token);
  }, [token, verifyMutation]);

  const verifiedData = verifyMutation.data?.data;

  const targetHref = useMemo(() => {
    if (!verifiedData) return '/auth/login';
    if (verifiedData.auto_logged_in && verifiedData.redirect_to === '/onboarding') {
      const qs = buildTrialQueryString({
        planCode: effectivePlan,
        billingInterval: effectiveBilling,
      });
      return `/onboarding${qs}`;
    }
    if (verifiedData.auto_logged_in) {
      return verifiedData.redirect_to;
    }
    const loginQs = new URLSearchParams({ verified: '1' });
    if (verifiedData.email) loginQs.set('email', verifiedData.email);
    return `/auth/login?${loginQs.toString()}`;
  }, [verifiedData, effectivePlan, effectiveBilling]);

  useEffect(() => {
    if (!verifiedData?.verified) return;
    const timer = window.setTimeout(() => {
      router.replace(targetHref);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [verifiedData, targetHref, router]);

  if (!token) return <VerifyEmailMissingToken />;
  if (verifyMutation.isPending || verifyMutation.isIdle) return <VerifyEmailLoading />;
  if (verifyMutation.isError || !verifiedData) return <VerifyEmailError error={verifyMutation.error} />;

  return (
    <VerifyEmailSuccess
      principalType={verifiedData.principal_type}
      targetHref={targetHref}
      autoLoggedIn={verifiedData.auto_logged_in}
    />
  );
}
