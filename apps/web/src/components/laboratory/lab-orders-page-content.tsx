'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { FlaskConical, Plus } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { ErrorState } from '@/components/ui/feedback';
import { Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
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
  const [statusFilter, setStatusFilter] = useState('');

  const query = useQuery({
    queryKey: tenantQueryKey(orgId, branchId ?? null, 'lab-orders', { statusFilter }),
    enabled: Boolean(branchId),
    queryFn: async () => {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      return (
        await apiRequest<LabOrderItem[]>(`/laboratory/orders${qs}`, {
          organizationId: orgId,
          branchId,
        })
      ).data;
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
        <DataTable
          columns={columns}
          data={query.data ?? []}
          isLoading={query.isLoading}
          searchable
          searchPlaceholder="Cari nomor order, pasien, atau panel…"
          toolbar={
            <Select
              aria-label="Filter status laboratorium"
              placeholder="Filter status…"
              value={statusFilter}
              options={LAB_STATUS_FILTER_OPTIONS}
              className="w-48"
              onChange={(e) => setStatusFilter(e.target.value)}
            />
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
      )}
    </Panel>
  );
}
