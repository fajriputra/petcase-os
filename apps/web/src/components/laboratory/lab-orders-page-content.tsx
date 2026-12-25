'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { FlaskConical, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { LAB_STATUS_FILTER_OPTIONS, LAB_STATUS_LABELS } from './laboratory.constants';
import type { LabOrderItem } from './laboratory.types';

export function LabOrdersPageContent({
  orgId,
  orgSlug,
  branchId,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [statusFilter, setStatusFilter] = useState('');
  const pagination = useServerPagination(10, `${debouncedSearch.trim()}|${statusFilter}`);

  const query = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'lab-orders', {
      q: debouncedSearch.trim(),
      statusFilter,
      page: pagination.page,
      pageSize: pagination.pageSize,
    }),
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiRequest<LabOrderItem[]>(`/laboratory/orders?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return { items: res.data, pagination: res.meta };
    },
  });

  const columns = useMemo<ColumnDef<LabOrderItem>[]>(
    () => [
      {
        accessorKey: 'order_number',
        header: 'No. Order Lab',
        cell: ({ row }) => (
          <Link
            href={`/org/${orgSlug}/laboratory/${row.original.id}`}
            className="font-mono text-xs font-semibold text-forest-800 hover:underline"
          >
            {row.original.order_number}
          </Link>
        ),
      },
      { accessorKey: 'pet_name', header: 'Pasien Hewan' },
      { accessorKey: 'panel_name', header: 'Panel Pemeriksaan' },
      {
        accessorKey: 'priority',
        header: 'Prioritas',
        cell: ({ row }) => (
          <Badge
            tone={
              row.original.priority === 'STAT'
                ? 'danger'
                : row.original.priority === 'URGENT'
                  ? 'warn'
                  : 'neutral'
            }
          >
            {row.original.priority}
          </Badge>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge tone={row.original.status === 'VERIFIED' ? 'ok' : 'forest'}>
            {LAB_STATUS_LABELS[row.original.status]}
          </Badge>
        ),
      },
      {
        accessorKey: 'created_at',
        header: 'Waktu Order',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-ink-soft">
            {formatDateTime(row.original.created_at)}
          </span>
        ),
      },
    ],
    [orgSlug],
  );

  const items = query.data?.items ?? [];
  const meta = pagination.resolveMeta(query.data?.pagination, items.length);

  return (
    <Panel
      title="Daftar Order Laboratorium"
      description="Kelola permintaan pemeriksaan lab, pencatatan sampel, input parameter hasil, dan verifikasi terkunci."
      actions={
        canManage ? (
          <Link
            href={`/org/${orgSlug}/laboratory/new`}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-white hover:bg-forest-800"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Buat Order Lab</span>
          </Link>
        ) : undefined
      }
      flush
    >
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <DataTable
            columns={columns}
            data={items}
            isLoading={query.isLoading && items.length === 0}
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
                    placeholder="Cari nomor order, pasien, panel…"
                    className="h-9 pl-9"
                  />
                </div>
                <Select
                  aria-label="Filter status laboratorium"
                  placeholder="Filter status…"
                  value={statusFilter}
                  options={LAB_STATUS_FILTER_OPTIONS}
                  className="w-full sm:w-48"
                  onChange={(e) => setStatusFilter(e.target.value)}
                />
              </div>
            }
            emptyIcon={<FlaskConical className="h-5 w-5" aria-hidden="true" />}
            emptyTitle="Belum ada order laboratorium"
            emptyDescription="Buat order pemeriksaan darah, urin, feses, atau panel kimia klinis untuk pasien cabang ini."
            emptyAction={
              canManage ? (
                <Link
                  href={`/org/${orgSlug}/laboratory/new`}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-white hover:bg-forest-800"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Buat Order Lab Pertama</span>
                </Link>
              ) : undefined
            }
          />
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
  );
}
