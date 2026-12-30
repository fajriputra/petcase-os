'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  MEDICAL_ACCESS_ACTION_OPTIONS,
  MEDICAL_RESOURCE_TYPE_OPTIONS,
} from './governance.constants';
import type { GovernanceBranchOption, MedicalAccessLogItem } from './governance.types';
import { downloadGovernanceCsv } from './governance.utils';

function actionBadgeTone(action: string): 'ok' | 'warn' | 'forest' | 'neutral' {
  if (action === 'EXPORT') return 'warn';
  if (action === 'DOWNLOAD_SIGNED_URL') return 'forest';
  if (action === 'VIEW') return 'ok';
  return 'neutral';
}

export function MedicalAccessLogsPanel({
  orgId,
  branchId,
  branches = [],
}: {
  orgId: string;
  branchId?: string;
  branches?: readonly GovernanceBranchOption[];
}) {
  const [search, setSearch] = useState('');
  const [resourceTypeFilter, setResourceTypeFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [exportingCsv, setExportingCsv] = useState(false);

  const [selectedLog, setSelectedLog] = useState<MedicalAccessLogItem | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${resourceTypeFilter}|${actionFilter}|${branchFilter}|${dateFrom}|${dateTo}`;
  const pagination = useServerPagination(10, filterKey);

  const branchOptions = useMemo(
    () => [
      { value: '', label: 'Semua cabang' },
      ...branches.map((b) => ({ value: b.id, label: `${b.name} (${b.code})` })),
    ],
    [branches],
  );

  const hasActiveFilter = Boolean(
    search.trim() || resourceTypeFilter || actionFilter || branchFilter || dateFrom || dateTo,
  );

  function buildFilterParams(includePagination: boolean): URLSearchParams {
    const qs = new URLSearchParams();
    if (includePagination) {
      qs.set('page', String(pagination.page));
      qs.set('page_size', String(pagination.pageSize));
    }
    if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
    if (resourceTypeFilter) qs.set('resource_type', resourceTypeFilter);
    if (actionFilter) qs.set('access_action', actionFilter);
    if (branchFilter) qs.set('branch_id', branchFilter);
    if (dateFrom) qs.set('date_from', dateFrom);
    if (dateTo) qs.set('date_to', dateTo);
    return qs;
  }

  const medLogsQuery = useQuery({
    queryKey: [
      'medical-access-logs',
      orgId,
      debouncedSearch.trim(),
      resourceTypeFilter,
      actionFilter,
      branchFilter,
      dateFrom,
      dateTo,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = buildFilterParams(true);
      const res = await apiRequest<{ items: MedicalAccessLogItem[] }>(
        `/medical-access-logs?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<MedicalAccessLogItem>(res.data), meta: res.meta };
    },
  });

  async function handleExportCsv() {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      toast.error('Tanggal mulai tidak boleh melebihi tanggal akhir.');
      return;
    }
    setExportingCsv(true);
    try {
      const qs = buildFilterParams(false);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      await downloadGovernanceCsv({
        path: `/medical-access-logs/export.csv${suffix}`,
        organizationId: orgId,
        branchId,
        fallbackFilename: `riwayat-akses-medis-${new Date().toISOString().slice(0, 10)}.csv`,
      });
      toast.success('Berkas CSV kepatuhan riwayat akses medis berhasil diunduh.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengekspor CSV kepatuhan.');
    } finally {
      setExportingCsv(false);
    }
  }

  function resetFilters() {
    setSearch('');
    setResourceTypeFilter('');
    setActionFilter('');
    setBranchFilter('');
    setDateFrom('');
    setDateTo('');
  }

  async function copyForensicValue(fieldKey: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      toast.success('Nilai disalin ke papan klip.');
      window.setTimeout(() => setCopiedField((prev) => (prev === fieldKey ? null : prev)), 1800);
    } catch {
      toast.error('Gagal menyalin teks.');
    }
  }

  const columns: ColumnDef<MedicalAccessLogItem>[] = [
    {
      header: 'Staf',
      accessorKey: 'actor_name',
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-ink">{row.original.actor_name ?? 'Pengguna'}</p>
          {row.original.branch_name && (
            <p className="text-xs text-ink-mute">{row.original.branch_name}</p>
          )}
        </div>
      ),
    },
    {
      header: 'Aktivitas',
      accessorKey: 'access_action',
      cell: ({ row }) => (
        <Badge tone={actionBadgeTone(row.original.access_action)}>
          {formatEnumLabel(row.original.access_action)}
        </Badge>
      ),
    },
    {
      header: 'Jenis Catatan',
      accessorKey: 'resource_type',
      cell: ({ row }) => (
        <Badge tone="forest">{formatEnumLabel(row.original.resource_type)}</Badge>
      ),
    },
    {
      header: 'Pasien',
      accessorKey: 'pet_name',
      cell: ({ row }) => <span className="text-sm text-ink">{row.original.pet_name ?? '—'}</span>,
    },
    {
      header: 'Waktu Akses',
      accessorKey: 'accessed_at',
      cell: ({ row }) => (
        <span className="font-mono text-xs text-ink-soft">
          {formatDateTime(row.original.accessed_at)}
        </span>
      ),
    },
    {
      header: '',
      id: 'actions',
      cell: ({ row }) => (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            iconLeft={<Eye className="h-3.5 w-3.5" />}
            onClick={() => setSelectedLog(row.original)}
          >
            Forensik
          </Button>
        </div>
      ),
    },
  ];

  const items = medLogsQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(medLogsQuery.data?.meta, items.length);

  return (
    <>
      <Panel
        flush
        title={`Riwayat Akses Rekam Medis (${meta.totalItems})`}
        description="Buku besar kepatuhan tambah-saja (tidak dapat diubah atau dihapus) setiap kali staf mengakses data medis pasien."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasActiveFilter && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                iconLeft={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={resetFilters}
              >
                Reset
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={exportingCsv}
              iconLeft={<Download className="h-3.5 w-3.5" />}
              onClick={() => void handleExportCsv()}
            >
              Ekspor CSV Kepatuhan
            </Button>
          </div>
        }
      >
        {/* Filter bar */}
        <div className="grid gap-2.5 border-b border-line/80 bg-paper/30 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative sm:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari staf, pasien, IP, ID korelasi…"
              className="h-9 pl-9"
            />
          </div>
          <Select
            aria-label="Filter jenis catatan medis"
            value={resourceTypeFilter}
            options={MEDICAL_RESOURCE_TYPE_OPTIONS}
            onChange={(e) => setResourceTypeFilter(e.target.value)}
          />
          <Select
            aria-label="Filter aktivitas akses"
            value={actionFilter}
            options={MEDICAL_ACCESS_ACTION_OPTIONS}
            onChange={(e) => setActionFilter(e.target.value)}
          />
          {branches.length > 0 ? (
            <Select
              aria-label="Filter cabang"
              value={branchFilter}
              options={branchOptions}
              onChange={(e) => setBranchFilter(e.target.value)}
            />
          ) : (
            <div className="hidden lg:block" />
          )}
          <div className="grid grid-cols-2 gap-1.5 sm:col-span-2 lg:col-span-1">
            <Input
              type="date"
              aria-label="Tanggal mulai"
              title="Tanggal mulai"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 text-xs"
            />
            <Input
              type="date"
              aria-label="Tanggal akhir"
              title="Tanggal akhir"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        </div>

        {medLogsQuery.isError ? (
          <div className="p-4">
            <ErrorState error={medLogsQuery.error} onRetry={() => void medLogsQuery.refetch()} />
          </div>
        ) : (
          <>
            {/* Kartu Mobile */}
            <div className="space-y-2.5 p-4 md:hidden">
              {medLogsQuery.isLoading && items.length === 0 ? (
                <Skeleton className="h-36 w-full" />
              ) : items.length === 0 ? (
                <EmptyState
                  compact
                  icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
                  title="Belum ada riwayat akses medis"
                  description="Aktivitas pembukaan rekam medis pasien akan tercatat otomatis di sini."
                />
              ) : (
                items.map((log) => (
                  <div
                    key={log.id}
                    className="space-y-2 rounded-xl border border-line bg-paper/35 p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {log.actor_name ?? 'Pengguna'}
                        </p>
                        <p className="text-ink-soft">
                          Pasien: {log.pet_name ?? '—'}
                          {log.branch_name ? ` · ${log.branch_name}` : ''}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Eye className="h-3 w-3" />}
                        onClick={() => setSelectedLog(log)}
                      >
                        Forensik
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={actionBadgeTone(log.access_action)}>
                        {formatEnumLabel(log.access_action)}
                      </Badge>
                      <Badge tone="forest">{formatEnumLabel(log.resource_type)}</Badge>
                    </div>
                    <p className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-mute">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatDateTime(log.accessed_at)}
                    </p>
                  </div>
                ))
              )}
            </div>

            {/* Tabel Desktop */}
            <div className="hidden md:block">
              <DataTable
                columns={columns}
                data={items}
                isLoading={medLogsQuery.isLoading && items.length === 0}
                disablePagination
                emptyIcon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
                emptyTitle="Belum ada riwayat akses medis"
                emptyDescription="Aktivitas pembukaan rekam medis pasien akan tercatat otomatis di sini."
              />
            </div>

            {items.length > 0 && (
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            )}
          </>
        )}
      </Panel>

      {/* Drawer Detail Forensik */}
      <Drawer
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        size="md"
        title="Detail Forensik Akses Rekam Medis"
        description="Metadata audit kepatuhan permanen (append-only) untuk penelusuran insiden privasi data."
        footer={
          <Button type="button" variant="secondary" onClick={() => setSelectedLog(null)}>
            Tutup
          </Button>
        }
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={actionBadgeTone(selectedLog.access_action)}>
                {formatEnumLabel(selectedLog.access_action)}
              </Badge>
              <Badge tone="forest">{formatEnumLabel(selectedLog.resource_type)}</Badge>
              <span className="font-mono text-ink-mute">
                {formatDateTime(selectedLog.accessed_at)}
              </span>
            </div>

            <dl className="divide-y divide-line rounded-xl border border-line bg-paper/35">
              {[
                { key: 'actor', label: 'Staf Pengakses', value: selectedLog.actor_name ?? 'Pengguna' },
                { key: 'actor_id', label: 'ID Staf', value: selectedLog.actor_user_id, mono: true },
                { key: 'pet', label: 'Pasien Hewan', value: selectedLog.pet_name ?? '—' },
                {
                  key: 'branch',
                  label: 'Cabang',
                  value: selectedLog.branch_name ?? selectedLog.branch_id ?? 'Lintas Cabang',
                },
                {
                  key: 'resource_id',
                  label: 'ID Catatan Medis',
                  value: selectedLog.resource_id,
                  mono: true,
                },
                {
                  key: 'file_id',
                  label: 'ID Berkas Privat',
                  value: selectedLog.file_asset_id ?? '—',
                  mono: Boolean(selectedLog.file_asset_id),
                },
                {
                  key: 'ip',
                  label: 'Alamat IP',
                  value: selectedLog.ip_address ?? 'Tidak tercatat',
                  mono: Boolean(selectedLog.ip_address),
                },
                {
                  key: 'corr',
                  label: 'ID Korelasi Request',
                  value: selectedLog.correlation_id ?? '—',
                  mono: Boolean(selectedLog.correlation_id),
                },
              ].map((row) => {
                const canCopy =
                  row.mono && row.value && row.value !== '—' && row.value !== 'Tidak tercatat';
                return (
                  <div
                    key={row.key}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <dt className="text-[11px] font-medium text-ink-mute">{row.label}</dt>
                      <dd
                        className={
                          row.mono
                            ? 'mt-0.5 break-all font-mono text-[11px] text-ink'
                            : 'mt-0.5 text-sm font-medium text-ink'
                        }
                      >
                        {row.value}
                      </dd>
                    </div>
                    {canCopy && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Salin ${row.label}`}
                        onClick={() => void copyForensicValue(row.key, row.value)}
                      >
                        {copiedField === row.key ? (
                          <Check className="h-3.5 w-3.5 text-ok-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    )}
                  </div>
                );
              })}
            </dl>
          </div>
        )}
      </Drawer>
    </>
  );
}
