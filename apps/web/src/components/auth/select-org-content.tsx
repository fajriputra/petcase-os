'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Building2, LogOut, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { SelectOrgList } from '@/components/auth/select-org-list';
import { SelectOrgLoadingState } from '@/components/auth/select-org-loading-state';
import { Button } from '@/components/ui/button';
import { Alert, EmptyState } from '@/components/ui/feedback';
import { Wordmark } from '@/components/ui/logo';
import type { CurrentUser, MyOrganizationSummary } from '@/components/workspace-shell';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import {
  buildTrialQueryString,
  clearTrialIntent,
  loadTrialIntent,
  normalizeTrialBillingInterval,
  normalizeTrialPlanCode,
} from '@/lib/trial-intent';

export function SelectOrgContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const forcePicker = searchParams.get('chosen') === '1';

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: async () => (await apiRequest<CurrentUser>('/me')).data,
  });

  const orgsQuery = useQuery({
    queryKey: ['me', 'organizations'],
    queryFn: async () => (await apiRequest<MyOrganizationSummary[]>('/me/organizations')).data,
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiRequest('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      queryClient.clear();
      router.replace('/auth/login');
    },
  });

  useEffect(() => {
    const err = orgsQuery.error ?? meQuery.error;
    if (err instanceof ApiClientError && err.isUnauthenticated) {
      queryClient.clear();
      router.replace('/auth/login?reason=expired');
    }
  }, [orgsQuery.error, meQuery.error, queryClient, router]);

  const canCreateOrg = meQuery.data?.can_create_organization ?? false;

  useEffect(() => {
    if (forcePicker || !orgsQuery.data) return;
    const savedIntent = loadTrialIntent();
    const planCode = normalizeTrialPlanCode(searchParams.get('plan')) ?? savedIntent.planCode;
    const billingInterval =
      normalizeTrialBillingInterval(searchParams.get('billing')) ?? savedIntent.billingInterval;
    const intentQs = buildTrialQueryString({ planCode, billingInterval });

    if (orgsQuery.data.length === 1) {
      const only = orgsQuery.data[0];
      if (only) {
        const firstBranch = only.branches[0];
        if (planCode) {
          clearTrialIntent();
          const params = new URLSearchParams();
          if (firstBranch) params.set('branch', firstBranch.code);
          params.set('plan', planCode);
          if (billingInterval) params.set('billing', billingInterval);
          router.replace(`/org/${only.slug}/settings/subscription?${params.toString()}`);
          return;
        }
        const suffix = firstBranch ? `?branch=${encodeURIComponent(firstBranch.code)}` : '';
        router.replace(`/org/${only.slug}/dashboard${suffix}`);
      }
      return;
    }
    if (orgsQuery.data.length === 0 && meQuery.data?.can_create_organization) {
      router.replace(`/onboarding${intentQs}`);
    }
  }, [forcePicker, orgsQuery.data, meQuery.data?.can_create_organization, router, searchParams]);

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Wordmark />
          <Button
            variant="ghost"
            size="sm"
            iconLeft={<LogOut className="h-4 w-4" />}
            loading={logoutMutation.isPending}
            onClick={() => logoutMutation.mutate()}
          >
            Keluar
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12 animate-fade-up">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[32px] leading-tight tracking-tight text-ink">
              Pilih bisnis
            </h1>
            <p className="mt-1.5 text-[15px] text-ink-soft">
              {canCreateOrg
                ? 'Siapkan bisnis pertama Anda untuk mulai menggunakan Pawsnora.'
                : 'Pilih ruang kerja bisnis yang ingin Anda buka.'}
            </p>
          </div>
          {canCreateOrg && (
            <Link
              href="/onboarding"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Siapkan bisnis Anda</span>
            </Link>
          )}
        </div>

        <div className="mt-8">
          {orgsQuery.isLoading || meQuery.isLoading ? (
            <SelectOrgLoadingState />
          ) : orgsQuery.isError ? (
            <Alert>
              Gagal memuat daftar bisnis.{' '}
              <Link href="/auth/login" className="font-semibold underline">
                Masuk kembali
              </Link>
            </Alert>
          ) : orgsQuery.data && orgsQuery.data.length === 0 ? (
            <EmptyState
              framed
              icon={<Building2 className="h-5 w-5" aria-hidden="true" />}
              title={canCreateOrg ? 'Belum ada bisnis' : 'Belum ada akses bisnis aktif'}
              description={
                canCreateOrg
                  ? 'Siapkan bisnis dan cabang pertama Anda dalam satu langkah singkat.'
                  : 'Akun staf Anda saat ini tidak memiliki keanggotaan aktif. Hubungi pemilik bisnis untuk aktivasi.'
              }
              action={
                canCreateOrg ? (
                  <Link
                    href="/onboarding"
                    className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
                  >
                    <span>Siapkan bisnis sekarang</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <SelectOrgList organizations={orgsQuery.data ?? []} />
          )}
        </div>
      </main>
    </div>
  );
}
