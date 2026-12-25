'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { RefreshCw, ScrollText, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { PLATFORM_AUDIT_OUTCOME_OPTIONS } from './platform-console.constants';
import type { PlatformGlobalAuditEntry, PlatformTenantItem } from './platform-console.types';
import { isMfaRequiredError } from './platform-console.utils';
import { PlatformShell } from './platform-shell';

export function PlatformAuditLogsView() {
  const isMobile = useIsMobile();
  const [orgFilter, setOrgFilter] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);

  const filterKey = `${orgFilter}|${outcomeFilter}|${debouncedSearch}`;
  const pagination = useServerPagination(10, filterKey);

  const tenantsQuery = useQuery({
    queryKey: ['platform', 'tenants', 'options'],
    queryFn: async () => (await apiRequest<PlatformTenantItem[]>('/platform/tenants')).data,
    retry: false,
  });

  const logsQuery = useQuery({
    queryKey: [
      'platform',
      'audit-logs',
      orgFilter,
      outcomeFilter,
      debouncedSearch,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (orgFilter) qs.set('organization_id', orgFilter);
      if (outcomeFilter) qs.set('outcome', outcomeFilter);
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<PlatformGlobalAuditEntry[]>(`/platform/audit-logs?${qs.toString()}`);
    },
    retry: false,
  });

  const tenantOptions = [
    { value: '', label: 'Semua organisasi tenant' },
    ...(tenantsQuery.data ?? []).map((t) => ({ value: t.id, label: `${t.name} (${t.slug})` })),
  ];

  const rawRows = logsQuery.data?.data ?? [];
  const rows = useMobileAccumulatedRows(rawRows, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: logsQuery.isPlaceholderData,
    getKey: (r) => r.id,
  });
  const meta = pagination.resolveMeta(logsQuery.data?.meta, rawRows.length);

  return (
    <PlatformShell
      title="Log Audit Aktivitas Global"
      description="Pantau seluruh aktivitas keamanan, pembayaran langganan, dan perubahan data lintas tenant secara real-time (eksklusif Pemilik SaaS)."
      mfaBlocked={isMfaRequiredError(logsQuery.error) || isMfaRequiredError(tenantsQuery.error)}
      actions={
        <Button
          size="sm"
          variant="secondary"
          iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void logsQuery.refetch()}
        >
          Muat Ulang
        </Button>
      }
    >
      <Panel>
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              className="pl-9"
              placeholder="Cari aksi, sumber daya, atau email pelaku…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            value={orgFilter}
            options={tenantOptions}
            onChange={(e) => setOrgFilter(e.target.value)}
          />
          <Select
            value={outcomeFilter}
            options={[...PLATFORM_AUDIT_OUTCOME_OPTIONS]}
            onChange={(e) => setOutcomeFilter(e.target.value)}
          />
        </div>

        {logsQuery.isLoading && rows.length === 0 ? (
          <Skeleton className="h-64 w-full" />
        ) : logsQuery.isError && !isMfaRequiredError(logsQuery.error) ? (
          <ErrorState error={logsQuery.error} onRetry={() => void logsQuery.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ScrollText className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada catatan log audit"
            description="Coba ubah filter organisasi atau kata kunci pencarian."
          />
        ) : (
          <>
            {/* Kartu Mobile (< md) — tanpa scroll horizontal */}
            <div className="space-y-2.5 md:hidden">
              {rows.map((row) => (
                <div
                  key={row.id}
                  className="space-y-2 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-ink-soft">
                      {formatDateTime(row.created_at)}
                    </span>
                    <Badge
                      tone={
                        row.outcome === 'SUCCESS'
                          ? 'ok'
                          : row.outcome === 'DENIED'
                            ? 'warn'
                            : 'danger'
                      }
                    >
                      {formatEnumLabel(row.outcome)}
                    </Badge>
                  </div>
                  <p className="font-semibold text-ink">{formatEnumLabel(row.action)}</p>
                  <div className="grid grid-cols-1 gap-1.5 border-t border-line/70 pt-2 text-[11px]">
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-ink-mute">Organisasi</span>
                      <span className="min-w-0 text-right font-medium text-ink">
                        {row.organization_name ?? 'Sistem Global'}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-ink-mute">Pelaku</span>
                      <span className="min-w-0 text-right text-ink">
                        <TapInfoPopover
                          label="Detail Pelaku"
                          text={`${row.actor_name ?? formatEnumLabel(row.actor_type)}${row.actor_email ? ` (${row.actor_email})` : ''}`}
                          clampLines={1}
                        />
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-ink-mute">Sumber Daya</span>
                      <span className="min-w-0 text-right text-ink-soft">
                        {formatEnumLabel(row.resource_type)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Tabel Desktop (md+) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-paper/55 uppercase tracking-wide text-ink-mute">
                    <th className="px-3 py-2.5 font-semibold">Waktu</th>
                    <th className="px-3 py-2.5 font-semibold">Organisasi</th>
                    <th className="px-3 py-2.5 font-semibold">Pelaku</th>
                    <th className="px-3 py-2.5 font-semibold">Aktivitas</th>
                    <th className="px-3 py-2.5 font-semibold">Sumber Daya</th>
                    <th className="px-3 py-2.5 font-semibold">Hasil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {rows.map((row) => (
                    <tr key={row.id} className="hover:bg-paper/35">
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-ink-soft">
                        {formatDateTime(row.created_at)}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-ink">
                          {row.organization_name ?? 'Sistem Global'}
                        </p>
                        {row.organization_slug && (
                          <p className="font-mono text-[11px] text-ink-mute">
                            {row.organization_slug}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="text-ink">
                          {row.actor_name ?? formatEnumLabel(row.actor_type)}
                        </p>
                        {row.actor_email && (
                          <p className="font-mono text-[11px] text-ink-mute">{row.actor_email}</p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-ink">
                        {formatEnumLabel(row.action)}
                      </td>
                      <td className="px-3 py-2.5 text-ink-soft">
                        {formatEnumLabel(row.resource_type)}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          tone={
                            row.outcome === 'SUCCESS'
                              ? 'ok'
                              : row.outcome === 'DENIED'
                                ? 'warn'
                                : 'danger'
                          }
                        >
                          {formatEnumLabel(row.outcome)}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {meta.totalItems > 0 && (
          <div className="mt-4 overflow-hidden rounded-xl border border-line bg-white">
            <TablePagination
              currentPage={meta.currentPage}
              totalPages={meta.totalPages}
              totalItems={meta.totalItems}
              pageSize={meta.pageSize}
              pageSizeOptions={[10, 25, 50]}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
              mobileInfinite={{
                enabled: true,
                loadedCount: rows.length,
                isLoadingMore: logsQuery.isFetching && pagination.page > 1,
                onLoadMore: () => pagination.setPage(pagination.page + 1),
              }}
            />
          </div>
        )}
      </Panel>
    </PlatformShell>
  );
}
