'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ScrollText, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { AUDIT_OUTCOME_OPTIONS } from '@/components/settings/settings.constants';
import type { AuditLogRow } from '@/components/settings/settings.types';
import { Combobox } from '@/components/ui/combobox';
import { Alert, ErrorState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { auditActionLabel, formatDateTime, formatEnumLabel } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';

export function AuditLogsPageContent({ orgId, timezone }: { orgId: string; timezone: string }) {
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [outcome, setOutcome] = useState<'ALL' | 'SUCCESS' | 'DENIED' | 'FAILED'>('ALL');
  const filterKey = `${debouncedSearch.trim()}|${outcome}`;
  const pagination = useServerPagination(10, filterKey);

  const auditQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'audit-logs', {
      q: debouncedSearch.trim(),
      outcome,
      page: pagination.page,
      pageSize: pagination.pageSize,
    }),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (outcome !== 'ALL') qs.set('outcome', outcome);
      const res = await apiRequest<AuditLogRow[]>(`/audit-logs?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: res.data, pagination: res.meta };
    },
    retry: false,
  });

  const columns = useMemo<ColumnDef<AuditLogRow, unknown>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Waktu',
        cell: ({ getValue }) => (
          <span className="font-mono text-xs tabular-nums text-ink-soft">
            {formatDateTime(String(getValue()), timezone)}
          </span>
        ),
      },
      {
        accessorKey: 'action',
        header: 'Aktivitas',
        cell: ({ getValue }) => {
          const code = String(getValue());
          return (
            <div>
              <p className="font-medium text-ink">{auditActionLabel(code)}</p>
              <TapInfoPopover
                label="Kode Aktivitas Audit"
                text={formatEnumLabel(code)}
                clampLines={1}
                className="text-[11px] text-ink-mute"
              />
            </div>
          );
        },
      },
      {
        accessorKey: 'resource_type',
        header: 'Objek',
        cell: ({ getValue }) => (
          <span className="text-sm text-ink-soft">{formatEnumLabel(String(getValue()))}</span>
        ),
      },
      {
        accessorKey: 'outcome',
        header: 'Hasil',
        cell: ({ getValue }) => {
          const v = String(getValue());
          return (
            <Badge tone={v === 'SUCCESS' ? 'ok' : v === 'DENIED' ? 'danger' : 'warn'}>
              {v === 'SUCCESS' ? 'Berhasil' : v === 'DENIED' ? 'Ditolak' : 'Gagal'}
            </Badge>
          );
        },
      },
    ],
    [timezone],
  );

  const rawItems = auditQuery.data?.items ?? [];
  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: auditQuery.isPlaceholderData,
    getKey: (row) => row.id,
  });
  const meta = pagination.resolveMeta(auditQuery.data?.pagination, rawItems.length);

  return (
    <div className="space-y-6">
      <Alert tone="info">
        Catatan riwayat aktivitas tersimpan secara <strong>permanen</strong> dan tidak dapat diubah
        maupun dihapus demi keutuhan pemeriksaan operasional.
      </Alert>

      <Panel
        title="Riwayat aktivitas terbaru"
        description="Catatan aktivitas operasional dengan pencarian & paginasi langsung dari server."
        flush
      >
        {auditQuery.isError ? (
          <ErrorState error={auditQuery.error} onRetry={() => void auditQuery.refetch()} />
        ) : (
          <>
            <DataTable
              columns={columns}
              data={items}
              isLoading={auditQuery.isLoading && items.length === 0}
              disablePagination
              toolbar={
                <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                      aria-hidden="true"
                    />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari kode aktivitas atau objek…"
                      className="h-9 pl-9"
                    />
                  </div>
                  <Combobox
                    placeholder="Filter hasil audit…"
                    size="sm"
                    align="end"
                    searchable={false}
                    aria-label="Filter hasil audit"
                    value={outcome}
                    options={AUDIT_OUTCOME_OPTIONS}
                    className="w-40"
                    onValueChange={(next) =>
                      setOutcome(next as 'ALL' | 'SUCCESS' | 'DENIED' | 'FAILED')
                    }
                  />
                </div>
              }
              emptyIcon={<ScrollText className="h-5 w-5" aria-hidden="true" />}
              emptyTitle="Belum ada catatan audit"
              emptyDescription="Setiap perubahan pengaturan, cabang, staf, peran, dan percobaan akses ditolak akan tercatat otomatis."
            />
            {items.length > 0 && (
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
                mobileInfinite={{
                  enabled: true,
                  loadedCount: items.length,
                  isLoadingMore: auditQuery.isFetching && pagination.page > 1,
                  onLoadMore: () => pagination.setPage(pagination.page + 1),
                }}
              />
            )}
          </>
        )}
      </Panel>
    </div>
  );
}
