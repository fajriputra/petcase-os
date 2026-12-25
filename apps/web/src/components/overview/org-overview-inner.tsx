'use client';

import { useQuery } from '@tanstack/react-query';
import { Building2, Siren } from 'lucide-react';
import Link from 'next/link';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { formatIdr, subscriptionStatusLabel } from '@/lib/format';
import type { OrganizationOverviewData } from './overview.types';

export function OrgOverviewInner({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const query = useQuery({
    queryKey: ['organizations', orgId, 'overview'],
    queryFn: async () =>
      (
        await apiRequest<OrganizationOverviewData>('/organizations/current/overview', {
          organizationId: orgId,
        })
      ).data,
  });

  if (query.isLoading) return <Skeleton className="h-64 w-full" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const data = query.data;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs text-ink-mute">Omzet 30 Hari (Semua Cabang)</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-forest-800 tabular-nums">
            {formatIdr(data.totals.revenue_30d)}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs text-ink-mute">Janji Temu Hari Ini</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-ink tabular-nums">
            {data.totals.appointments_today}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs text-ink-mute">Faktur Belum Lunas</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-ink tabular-nums">
            {data.totals.open_invoices_count}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs text-ink-mute">SKU Stok Kritis</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-danger-600 tabular-nums">
            {data.totals.low_stock_variants_count}
          </p>
        </div>
      </div>

      <Panel
        title="Utilisasi Paket & Kanal Integrasi"
        description={
          data.subscription
            ? `Paket aktif: ${data.subscription.plan_name} (${subscriptionStatusLabel(data.subscription.status)})`
            : 'Status paket langganan aktif'
        }
        actions={
          <Link
            href={`/org/${orgSlug}/settings/subscription`}
            className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink hover:bg-paper-deep"
          >
            Kelola Langganan
          </Link>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-line bg-paper/40 p-4">
            <p className="text-xs text-ink-mute">Cabang Digunakan</p>
            <p className="mt-1 font-mono text-lg font-semibold text-ink">
              {data.utilization.branches_used} / {data.utilization.branches_limit ?? '∞'}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-paper/40 p-4">
            <p className="text-xs text-ink-mute">Staf Aktif</p>
            <p className="mt-1 font-mono text-lg font-semibold text-ink">
              {data.utilization.staff_used} / {data.utilization.staff_limit ?? '∞'}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-paper/40 p-4">
            <p className="text-xs text-ink-mute">Kanal WhatsApp Cabang</p>
            <p className="mt-1 font-mono text-lg font-semibold text-ink">
              {data.utilization.whatsapp_channels_count}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-paper/40 p-4">
            <p className="text-xs text-ink-mute">Webhook Aktif</p>
            <p className="mt-1 font-mono text-lg font-semibold text-ink">
              {data.utilization.active_webhooks_count}
            </p>
          </div>
        </div>
      </Panel>

      <Panel title="Performa & Kesiapan Setiap Cabang">
        <div className="space-y-3 md:hidden">
          {data.branches.map((b) => (
            <div
              key={b.branch_id}
              className="space-y-3 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Building2 className="h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{b.branch_name}</p>
                    <p className="font-mono text-[11px] text-ink-mute">{b.branch_code}</p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap justify-end gap-1">
                  <Badge tone={b.is_active ? 'ok' : 'neutral'}>
                    {b.is_active ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                  {b.is_emergency_ready && (
                    <Badge tone="danger">
                      <span className="inline-flex items-center gap-1">
                        <Siren className="h-3 w-3" /> IGD
                      </span>
                    </Badge>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-line/70 pt-2.5">
                <div>
                  <p className="text-[11px] text-ink-mute">Janji Hari Ini</p>
                  <p className="font-mono font-semibold text-ink">{b.appointments_today}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-mute">Faktur Terbuka</p>
                  <p className="font-mono font-semibold text-ink">{b.open_invoices_count}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-mute">Stok Kritis</p>
                  <p className="font-mono font-semibold text-ink">{b.low_stock_variants_count}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-mute">Omzet 30 Hari</p>
                  <p className="font-mono font-bold text-forest-800">{formatIdr(b.revenue_30d)}</p>
                </div>
              </div>
              <div className="flex justify-end border-t border-line/70 pt-2">
                <Link
                  href={`/org/${orgSlug}/dashboard?branch=${b.branch_code}`}
                  className="text-xs font-medium text-forest-700 hover:underline"
                >
                  Buka Dasbor →
                </Link>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase text-ink-mute">
                <th className="px-4 py-2.5">Cabang</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Janji Hari Ini</th>
                <th className="px-4 py-2.5 text-right">Faktur Terbuka</th>
                <th className="px-4 py-2.5 text-right">Stok Kritis</th>
                <th className="px-4 py-2.5 text-right">Omzet 30 Hari</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {data.branches.map((b) => (
                <tr key={b.branch_id} className="hover:bg-paper/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-forest-700" aria-hidden="true" />
                      <div>
                        <p className="font-semibold text-ink">{b.branch_name}</p>
                        <p className="font-mono text-xs text-ink-mute">{b.branch_code}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={b.is_active ? 'ok' : 'neutral'}>
                        {b.is_active ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                      {b.is_emergency_ready && (
                        <Badge tone="danger">
                          <span className="inline-flex items-center gap-1">
                            <Siren className="h-3 w-3" /> IGD
                          </span>
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono">{b.appointments_today}</td>
                  <td className="px-4 py-3 text-right font-mono">{b.open_invoices_count}</td>
                  <td className="px-4 py-3 text-right font-mono">{b.low_stock_variants_count}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-forest-800">
                    {formatIdr(b.revenue_30d)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/org/${orgSlug}/dashboard?branch=${b.branch_code}`}
                      className="text-xs font-medium text-forest-700 hover:underline"
                    >
                      Buka Dasbor
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
