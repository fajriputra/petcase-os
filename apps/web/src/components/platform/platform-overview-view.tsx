'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  CreditCard,
  Globe2,
  HelpCircle,
  Play,
  ScrollText,
  ShieldCheck,
  Store,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { PLATFORM_SUBSCRIPTION_STATUS_ITEMS } from './platform-console.constants';
import type { MaintenanceCycleSummary, PlatformGlobalOverview } from './platform-console.types';
import { isMfaRequiredError } from './platform-console.utils';
import { PlatformShell } from './platform-shell';

const CMS_QUICK_LINKS = [
  { href: '/platform/tenants', label: 'Tenant & Mitra Unggulan', icon: Award },
  { href: '/platform/cms/articles', label: 'Artikel Panduan', icon: BookOpen },
  { href: '/platform/cms/profile', label: 'Profil, Tentang & Hero', icon: Globe2 },
  { href: '/platform/cms/faqs', label: 'FAQ & Panduan Bantuan', icon: HelpCircle },
  { href: '/platform/cms/payments', label: 'Channel Pembayaran', icon: Wallet },
  { href: '/platform/cms/plans', label: 'Harga & Kuota Paket', icon: CreditCard },
  { href: '/platform/audit-logs', label: 'Log Audit Global', icon: ScrollText },
  { href: '/platform/diagnostics', label: 'Diagnostik Break-Glass', icon: ShieldCheck },
] as const;

export function PlatformOverviewView() {
  const queryClient = useQueryClient();
  const [confirmWorkerOpen, setConfirmWorkerOpen] = useState(false);
  const [lastWorkerSummary, setLastWorkerSummary] = useState<MaintenanceCycleSummary | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['platform', 'overview'],
    queryFn: async () => (await apiRequest<PlatformGlobalOverview>('/platform/overview')).data,
    retry: false,
  });

  const runWorkersMutation = useMutation({
    mutationFn: async () =>
      (
        await apiRequest<MaintenanceCycleSummary>('/platform/workers/run-cycle', {
          method: 'POST',
          body: {},
        })
      ).data,
    onSuccess: (summary) => {
      setConfirmWorkerOpen(false);
      setLastWorkerSummary(summary);
      toast.success(
        `Siklus worker selesai: ${summary.outbox.published} outbox terbit, ${summary.webhooks.delivered} webhook terkirim, ${summary.whatsapp.sent} WA terkirim, ${summary.files.orphans_deleted} berkas yatim dibersihkan.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['platform', 'overview'] });
    },
    onError: (err) => {
      setConfirmWorkerOpen(false);
      toast.error(describeApiError(err, 'Gagal menjalankan siklus worker.'));
    },
  });

  const data = overviewQuery.data;
  const hasFailedOutbox = (data?.failed_outbox_events ?? 0) > 0;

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
          onClick={() => setConfirmWorkerOpen(true)}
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
          {data.truncated_notice && <Alert tone="warn">{data.truncated_notice}</Alert>}

          {lastWorkerSummary && (
            <div className="rounded-xl border border-forest-200 bg-forest-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-forest-700" aria-hidden="true" />
                  <p className="text-sm font-semibold text-ink">
                    Hasil Siklus Pemeliharaan Worker Terakhir
                  </p>
                </div>
                <span className="font-mono text-xs text-ink-mute">
                  {formatDateTime(lastWorkerSummary.executed_at)}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-line bg-white px-3 py-2">
                  <p className="text-[11px] text-ink-mute">Outbox Diterbitkan</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-ink">
                    {lastWorkerSummary.outbox.published}
                    {lastWorkerSummary.outbox.failed > 0 && (
                      <span className="ml-1.5 text-xs font-medium text-danger-600">
                        ({lastWorkerSummary.outbox.failed} gagal)
                      </span>
                    )}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-white px-3 py-2">
                  <p className="text-[11px] text-ink-mute">Webhook Terkirim</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-ink">
                    {lastWorkerSummary.webhooks.delivered}
                    {lastWorkerSummary.webhooks.failed > 0 && (
                      <span className="ml-1.5 text-xs font-medium text-danger-600">
                        ({lastWorkerSummary.webhooks.failed} gagal)
                      </span>
                    )}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-white px-3 py-2">
                  <p className="text-[11px] text-ink-mute">WhatsApp Terkirim</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-ink">
                    {lastWorkerSummary.whatsapp.sent}
                    {lastWorkerSummary.whatsapp.skipped_quiet_hours && (
                      <span className="ml-1.5 text-[11px] font-normal text-ink-mute">
                        (jam tenang)
                      </span>
                    )}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-white px-3 py-2">
                  <p className="text-[11px] text-ink-mute">Berkas Yatim Dihapus</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-ink">
                    {lastWorkerSummary.files.orphans_deleted}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              href="/platform/tenants"
              className="group rounded-xl border border-line bg-white p-4 transition-colors hover:border-forest-600"
            >
              <div className="flex items-center justify-between text-ink-mute">
                <span className="text-xs font-medium">Organisasi Bisnis</span>
                <Building2 className="h-4 w-4 text-forest-700" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-ink">
                {data.total_organizations}
              </p>
              <p className="mt-1 flex items-center justify-between text-xs text-ink-soft">
                <span>{data.active_organizations} aktif beroperasi</span>
                <ArrowUpRight
                  className="h-3.5 w-3.5 text-ink-mute transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-forest-700"
                  aria-hidden="true"
                />
              </p>
            </Link>

            <Link
              href="/platform/tenants?featured=true"
              className="group rounded-xl border border-line bg-white p-4 transition-colors hover:border-forest-600"
            >
              <div className="flex items-center justify-between text-ink-mute">
                <span className="text-xs font-medium">Cabang &amp; Direktori</span>
                <Store className="h-4 w-4 text-forest-700" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-ink">
                {data.total_active_branches}
              </p>
              <p className="mt-1 flex items-center justify-between gap-1 text-xs text-ink-soft">
                <span className="truncate">
                  {data.listed_public_branches} publik · {data.featured_branches} Unggulan
                </span>
                <ArrowUpRight
                  className="h-3.5 w-3.5 shrink-0 text-ink-mute transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-forest-700"
                  aria-hidden="true"
                />
              </p>
            </Link>

            <Link
              href="/platform/tenants?status=ACTIVE"
              className="group rounded-xl border border-line bg-white p-4 transition-colors hover:border-forest-600"
            >
              <div className="flex items-center justify-between text-ink-mute">
                <span className="text-xs font-medium">Estimasi MRR Aktif</span>
                <CreditCard className="h-4 w-4 text-forest-700" aria-hidden="true" />
              </div>
              <p className="mt-2 break-words font-mono text-xl font-bold text-ink sm:text-2xl">
                {formatMoney(data.estimated_mrr_idr)}
              </p>
              <p className="mt-1 flex items-center justify-between gap-1 text-xs text-ink-soft">
                <span className="truncate">
                  {data.subscriptions_by_status.ACTIVE ?? 0} aktif ·{' '}
                  {data.subscriptions_by_status.TRIALING ?? 0} uji coba
                </span>
                <ArrowUpRight
                  className="h-3.5 w-3.5 shrink-0 text-ink-mute transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-forest-700"
                  aria-hidden="true"
                />
              </p>
            </Link>

            <Link
              href="/platform/cms/articles"
              className="group rounded-xl border border-line bg-white p-4 transition-colors hover:border-forest-600"
            >
              <div className="flex items-center justify-between text-ink-mute">
                <span className="text-xs font-medium">Pengguna &amp; Artikel CMS</span>
                <Users className="h-4 w-4 text-forest-700" aria-hidden="true" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-ink">{data.total_users}</p>
              <p className="mt-1 flex items-center justify-between gap-1 text-xs text-ink-soft">
                <span className="truncate">
                  {data.published_articles} tayang · {data.draft_articles} draf
                </span>
                <ArrowUpRight
                  className="h-3.5 w-3.5 shrink-0 text-ink-mute transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-forest-700"
                  aria-hidden="true"
                />
              </p>
            </Link>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel
              title="Distribusi Status Langganan SaaS"
              description="Klik status untuk memfilter daftar tenant secara langsung."
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {PLATFORM_SUBSCRIPTION_STATUS_ITEMS.map((item) => (
                  <Link
                    key={item.key}
                    href={`/platform/tenants?status=${item.key}`}
                    className="group overflow-hidden rounded-lg border border-line bg-paper/45 p-3 transition-colors hover:border-forest-600 hover:bg-white"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <Badge tone={item.tone}>{item.label}</Badge>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-ink-mute group-hover:text-forest-700"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-2 font-mono text-xl font-semibold text-ink">
                      {data.subscriptions_by_status[item.key] ?? 0}
                    </p>
                  </Link>
                ))}
              </div>
            </Panel>

            <Panel title="Kesehatan Antrean & Akses Cepat CMS">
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
                <div
                  className={cn(
                    'rounded-lg border p-3',
                    hasFailedOutbox
                      ? 'border-danger-300 bg-danger-50/75'
                      : 'border-line bg-paper/45',
                  )}
                >
                  <div
                    className={cn(
                      'flex items-center justify-between gap-2 text-xs',
                      hasFailedOutbox ? 'font-medium text-danger-700' : 'text-ink-mute',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {hasFailedOutbox ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-danger-600" aria-hidden="true" />
                      ) : (
                        <Activity className="h-3.5 w-3.5 text-clay-600" aria-hidden="true" />
                      )}
                      <span>Outbox Gagal</span>
                    </span>
                    {hasFailedOutbox && <Badge tone="danger">Perlu Perhatian</Badge>}
                  </div>
                  <p
                    className={cn(
                      'mt-1.5 font-mono text-xl font-semibold',
                      hasFailedOutbox ? 'text-danger-700' : 'text-ink',
                    )}
                  >
                    {data.failed_outbox_events}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-mute">
                  Pintasan Bagian CMS &amp; Konsol
                </p>
                <div className="flex flex-wrap gap-2">
                  {CMS_QUICK_LINKS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className="touch-press inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-2.5 text-xs font-medium text-ink transition-colors hover:border-forest-600 hover:bg-paper-deep"
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </Panel>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmWorkerOpen}
        title="Jalankan siklus pemeliharaan worker sekarang?"
        description="Aksi ini akan segera memproses antrean outbox tertunda, mengirim webhook dan notifikasi WhatsApp antrean, memeriksa siklus langganan, serta membersihkan berkas yatim (orphan files)."
        confirmLabel="Ya, jalankan siklus"
        loading={runWorkersMutation.isPending}
        onCancel={() => setConfirmWorkerOpen(false)}
        onConfirm={() => runWorkersMutation.mutate()}
      />
    </PlatformShell>
  );
}
