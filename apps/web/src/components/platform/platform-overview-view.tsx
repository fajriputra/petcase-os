'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Award, BookOpen, Building2, CreditCard, Play, Store, Users } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { PLATFORM_SUBSCRIPTION_STATUS_ITEMS } from './platform-console.constants';
import type { PlatformGlobalOverview } from './platform-console.types';
import { isMfaRequiredError } from './platform-console.utils';
import { PlatformShell } from './platform-shell';

export function PlatformOverviewView() {
  const queryClient = useQueryClient();

  const overviewQuery = useQuery({
    queryKey: ['platform', 'overview'],
    queryFn: async () => (await apiRequest<PlatformGlobalOverview>('/platform/overview')).data,
    retry: false,
  });

  const runWorkersMutation = useMutation({
    mutationFn: () =>
      apiRequest<Record<string, unknown>>('/platform/workers/run-cycle', {
        method: 'POST',
        body: {},
      }),
    onSuccess: () => {
      toast.success(
        'Siklus pemeliharaan worker (Outbox, Pengingat, Langganan) selesai dijalankan.',
      );
      void queryClient.invalidateQueries({ queryKey: ['platform', 'overview'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menjalankan siklus worker.')),
  });

  const data = overviewQuery.data;

  return (
    <PlatformShell
      title="Ringkasan Platform Pawsnora"
      description="Pantau kesehatan ekosistem bisnis, langganan SaaS, publikasi direktori, dan konten CMS secara menyeluruh."
      mfaBlocked={isMfaRequiredError(overviewQuery.error)}
      actions={
        <Button
          size="sm"
          iconLeft={<Play className="h-3.5 w-3.5" />}
          loading={runWorkersMutation.isPending}
          onClick={() => runWorkersMutation.mutate()}
        >
          Jalankan Siklus Worker
        </Button>
      }
    >
      {overviewQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : overviewQuery.isError && !isMfaRequiredError(overviewQuery.error) ? (
        <ErrorState error={overviewQuery.error} onRetry={() => void overviewQuery.refetch()} />
      ) : data ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-line bg-white p-4">
              <div className="flex items-center justify-between text-ink-mute">
                <span className="text-xs font-medium">Organisasi Bisnis</span>
                <Building2 className="h-4 w-4 text-forest-700" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-ink">
                {data.total_organizations}
              </p>
              <p className="mt-1 text-xs text-ink-soft">
                {data.active_organizations} aktif beroperasi
              </p>
            </div>

            <div className="rounded-xl border border-line bg-white p-4">
              <div className="flex items-center justify-between text-ink-mute">
                <span className="text-xs font-medium">Cabang & Direktori</span>
                <Store className="h-4 w-4 text-forest-700" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-ink">
                {data.total_active_branches}
              </p>
              <p className="mt-1 text-xs text-ink-soft">
                {data.listed_public_branches} tampil publik · {data.featured_branches} Mitra
                Unggulan
              </p>
            </div>

            <div className="rounded-xl border border-line bg-white p-4">
              <div className="flex items-center justify-between text-ink-mute">
                <span className="text-xs font-medium">Estimasi MRR Aktif</span>
                <CreditCard className="h-4 w-4 text-forest-700" aria-hidden="true" />
              </div>
              <p className="mt-2 break-words font-mono text-xl font-bold text-ink sm:text-2xl">
                {formatMoney(data.estimated_mrr_idr)}
              </p>
              <p className="mt-1 text-xs text-ink-soft">
                {data.subscriptions_by_status.ACTIVE ?? 0} berbayar aktif ·{' '}
                {data.subscriptions_by_status.TRIALING ?? 0} uji coba
              </p>
            </div>

            <div className="rounded-xl border border-line bg-white p-4">
              <div className="flex items-center justify-between text-ink-mute">
                <span className="text-xs font-medium">Pengguna & Artikel CMS</span>
                <Users className="h-4 w-4 text-forest-700" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-ink">{data.total_users}</p>
              <p className="mt-1 text-xs text-ink-soft">
                {data.published_articles} panduan tayang · {data.draft_articles} draf
              </p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Distribusi Status Langganan SaaS">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {PLATFORM_SUBSCRIPTION_STATUS_ITEMS.map((item) => (
                  <div
                    key={item.key}
                    className="overflow-hidden rounded-lg border border-line bg-paper/45 p-3"
                  >
                    <Badge tone={item.tone}>{item.label}</Badge>
                    <p className="mt-2 font-mono text-xl font-semibold text-ink">
                      {data.subscriptions_by_status[item.key] ?? 0}
                    </p>
                  </div>
                ))}
              </div>
            </Panel>

            <Panel title="Kesehatan Antrean & Akses Cepat">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-line bg-paper/45 p-3">
                  <div className="flex items-center gap-2 text-xs text-ink-mute">
                    <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Antrean Outbox Menunggu</span>
                  </div>
                  <p className="mt-1.5 font-mono text-xl font-semibold text-ink">
                    {data.pending_outbox_events}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-paper/45 p-3">
                  <div className="flex items-center gap-2 text-xs text-ink-mute">
                    <Activity className="h-3.5 w-3.5 text-clay-600" aria-hidden="true" />
                    <span>Outbox Gagal</span>
                  </div>
                  <p className="mt-1.5 font-mono text-xl font-semibold text-ink">
                    {data.failed_outbox_events}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href="/platform/tenants"
                  className="touch-press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink hover:bg-paper-deep"
                >
                  <Award className="h-3.5 w-3.5 shrink-0 text-ochre-600" aria-hidden="true" />
                  <span>Kelola Mitra Unggulan</span>
                </Link>
                <Link
                  href="/platform/cms"
                  className="touch-press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink hover:bg-paper-deep"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                  <span>Buka CMS &amp; Midtrans</span>
                </Link>
              </div>
            </Panel>
          </div>
        </div>
      ) : null}
    </PlatformShell>
  );
}
