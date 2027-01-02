'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download, Eye, RefreshCw, ScrollText, Search } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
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
import { auditActionLabel, formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { PlatformAuditLogDetailDrawer } from './platform-audit-log-detail-drawer';
import { PLATFORM_AUDIT_OUTCOME_OPTIONS } from './platform-console.constants';
import type {
  PlatformGlobalAuditEntry,
  PlatformOrganizationOption,
} from './platform-console.types';
import { downloadPlatformCsv, isMfaRequiredError } from './platform-console.utils';
import { PlatformShell } from './platform-shell';

export function PlatformAuditLogsView() {
  const isMobile = useIsMobile();
  const searchParams = useSearchParams();
  const initialOrgId = searchParams.get('orgId') ?? '';

  const [orgFilter, setOrgFilter] = useState(initialOrgId);
  const [outcomeFilter, setOutcomeFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [selectedEntry, setSelectedEntry] = useState<PlatformGlobalAuditEntry | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  useEffect(() => {
    const paramOrgId = searchParams.get('orgId');
    if (paramOrgId !== null) setOrgFilter(paramOrgId);
  }, [searchParams]);

  const debouncedSearch = useDebouncedValue(search, 350);
  const debouncedAction = useDebouncedValue(actionFilter, 350);

  const filterKey = `${orgFilter}|${outcomeFilter}|${debouncedAction}|${dateFrom}|${dateTo}|${debouncedSearch}`;
  const pagination = useServerPagination(10, filterKey);

  // Gunakan endpoint ringan GET /platform/organizations/options (tanpa N+1 query!)
  const orgOptionsQuery = useQuery({
    queryKey: ['platform', 'organizations', 'options'],
    queryFn: async () =>
      (await apiRequest<PlatformOrganizationOption[]>('/platform/organizations/options')).data,
    retry: false,
  });

  const logsQuery = useQuery({
    queryKey: [
      'platform',
      'audit-logs',
      orgFilter,
      outcomeFilter,
      debouncedAction,
      dateFrom,
      dateTo,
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
      if (debouncedAction.trim()) qs.set('action', debouncedAction.trim());
      if (dateFrom) qs.set('date_from', dateFrom);
      if (dateTo) qs.set('date_to', dateTo);
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      return apiRequest<PlatformGlobalAuditEntry[]>(`/platform/audit-logs?${qs.toString()}`);
    },
    retry: false,
  });

  const orgSelectOptions = [
    { value: '', label: 'Semua (Tenant + Sistem Global)' },
    { value: 'SYSTEM', label: 'Sistem Global (Platform Admin)' },
    ...(orgOptionsQuery.data ?? []).map((o) => ({
      value: o.id,
      label: `${o.name} (${o.slug})`,
    })),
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

  const hasFilters = Boolean(
    orgFilter || outcomeFilter || actionFilter.trim() || dateFrom || dateTo || search.trim(),
  );

  async function handleExportCsv() {
    setExportingCsv(true);
    try {
      const qs = new URLSearchParams();
      if (orgFilter) qs.set('organization_id', orgFilter);
      if (outcomeFilter) qs.set('outcome', outcomeFilter);
      if (debouncedAction.trim()) qs.set('action', debouncedAction.trim());
      if (dateFrom) qs.set('date_from', dateFrom);
      if (dateTo) qs.set('date_to', dateTo);
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      await downloadPlatformCsv(
        `/platform/audit-logs/export.csv${suffix}`,
        `pawsnora-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      );
      toast.success('File CSV log audit global berhasil diunduh.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengekspor CSV log audit.');
    } finally {
      setExportingCsv(false);
    }
  }

  return (
    <PlatformShell
      title="Log Audit Aktivitas Global"
      description="Pantau seluruh aktivitas keamanan, perubahan CMS Platform Admin, pembayaran langganan, dan perubahan data lintas tenant secara real-time."
      mfaBlocked={isMfaRequiredError(logsQuery.error) || isMfaRequiredError(orgOptionsQuery.error)}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            iconLeft={<Download className="h-3.5 w-3.5" />}
            loading={exportingCsv}
            onClick={() => void handleExportCsv()}
          >
            Ekspor CSV
          </Button>
          <Button
            size="sm"
            variant="secondary"
            iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void logsQuery.refetch()}
          >
            Muat Ulang
          </Button>
        </div>
      }
    >
      <Panel>
        <div className="mb-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                className="pl-9"
                placeholder="Cari sumber daya, nama, atau email pelaku…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select
              aria-label="Filter organisasi"
              value={orgFilter}
              options={orgSelectOptions}
              onChange={(e) => setOrgFilter(e.target.value)}
            />
            <Select
              aria-label="Filter status hasil"
              value={outcomeFilter}
              options={[...PLATFORM_AUDIT_OUTCOME_OPTIONS]}
              onChange={(e) => setOutcomeFilter(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Input
              aria-label="Filter kode aksi"
              placeholder="Filter kode aksi (mis. PLATFORM_PLAN)…"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            />
            <div className="flex items-center gap-2">
              <label htmlFor="audit-from" className="shrink-0 text-xs font-medium text-ink-mute">
                Dari
              </label>
              <Input
                id="audit-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="audit-to" className="shrink-0 text-xs font-medium text-ink-mute">
                Sampai
              </label>
              <Input
                id="audit-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-end">
              {hasFilters && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setOrgFilter('');
                    setOutcomeFilter('');
                    setActionFilter('');
                    setDateFrom('');
                    setDateTo('');
                    setSearch('');
                  }}
                >
                  Reset Filter
                </Button>
              )}
            </div>
          </div>
        </div>

        {logsQuery.isLoading && rows.length === 0 ? (
          <Skeleton className="h-64 w-full" />
        ) : logsQuery.isError && !isMfaRequiredError(logsQuery.error) ? (
          <ErrorState error={logsQuery.error} onRetry={() => void logsQuery.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ScrollText className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada catatan log audit"
            description="Coba ubah filter organisasi, rentang tanggal, atau kata kunci pencarian."
          />
        ) : (
          <>
            {/* Kartu Mobile (< md) — dapat diklik untuk buka detail forensik */}
            <div className="space-y-2.5 md:hidden">
              {rows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedEntry(row)}
                  className="block w-full space-y-2 rounded-xl border border-line bg-paper/35 p-3.5 text-left text-xs transition-colors hover:border-forest-600 hover:bg-white"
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
                  <p className="font-semibold text-ink">{auditActionLabel(row.action)}</p>
                  <div className="grid grid-cols-1 gap-1.5 border-t border-line/70 pt-2 text-[11px]">
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-ink-mute">Organisasi</span>
                      <span className="min-w-0 text-right font-medium text-ink">
                        {row.organization_name ?? 'Sistem Global (Platform Admin)'}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-ink-mute">Pelaku</span>
                      <span className="min-w-0 truncate text-right text-ink">
                        {row.actor_name ?? formatEnumLabel(row.actor_type)}
                        {row.actor_email ? ` (${row.actor_email})` : ''}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-ink-mute">Sumber Daya</span>
                      <span className="min-w-0 text-right text-ink-soft">
                        {formatEnumLabel(row.resource_type)}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Tabel Desktop (md+) — klik baris untuk buka Drawer Detail Forensik */}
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
                    <th className="px-3 py-2.5 text-right font-semibold">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {rows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedEntry(row)}
                      className="cursor-pointer transition-colors hover:bg-forest-50/40"
                    >
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-ink-soft">
                        {formatDateTime(row.created_at)}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-ink">
                          {row.organization_name ?? 'Sistem Global'}
                        </p>
                        {row.organization_slug ? (
                          <p className="font-mono text-[11px] text-ink-mute">
                            {row.organization_slug}
                          </p>
                        ) : (
                          <p className="text-[11px] text-ochre-700">Platform Admin</p>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="text-ink">
                          {row.actor_name ?? formatEnumLabel(row.actor_type)}
                        </p>
                        {row.actor_email && (
                          <TapInfoPopover
                            label="Email Pelaku"
                            text={row.actor_email}
                            mono
                            className="text-[11px] text-ink-mute"
                          />
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-ink">
                        {auditActionLabel(row.action)}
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
                      <td className="px-3 py-2.5 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Lihat detail log ${row.action}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedEntry(row);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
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

      <PlatformAuditLogDetailDrawer
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
      />
    </PlatformShell>
  );
}
