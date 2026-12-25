'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Scissors } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { GROOMING_STATUS_META } from './pet-services.constants';
import type { GroomingBookingItem } from './pet-services.types';

export function GroomingBoardPanel({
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
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const pagination = useServerPagination(10, statusFilter);

  const bookingsQuery = useQuery({
    queryKey: [
      'grooming-bookings',
      orgId,
      branchId,
      statusFilter,
      pagination.page,
      pagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (statusFilter) qs.set('status', statusFilter);
      return apiRequest<GroomingBookingItem[]>(`/grooming-bookings?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const transitionMutation = useMutation({
    mutationFn: async (input: { id: string; version: number; status: string }) => {
      await apiRequest(`/grooming-bookings/${input.id}/status`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { status: input.status, version: input.version },
      });
    },
    onSuccess: async () => {
      toast.success('Status antrean grooming berhasil diperbarui.');
      await qc.invalidateQueries({ queryKey: ['grooming-bookings', orgId, branchId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui status grooming.')),
  });

  const columns: ColumnDef<GroomingBookingItem>[] = [
    {
      header: 'Hewan & Pemilik',
      accessorKey: 'pet_name',
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-ink">{row.original.pet_name ?? row.original.pet_id}</p>
          <p className="text-xs text-ink-soft">{row.original.customer_name}</p>
        </div>
      ),
    },
    { header: 'Layanan', accessorKey: 'service_name' },
    {
      header: 'Jadwal',
      accessorKey: 'scheduled_starts_at',
      cell: ({ row }) => (
        <span className="font-mono text-xs text-ink-soft">
          {new Date(row.original.scheduled_starts_at).toLocaleString('id-ID')}
        </span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: ({ row }) => {
        const meta = GROOMING_STATUS_META[row.original.status] ?? {
          label: formatEnumLabel(row.original.status),
          tone: 'neutral' as const,
        };
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
    {
      header: 'Aksi',
      id: 'actions',
      cell: ({ row }) => {
        if (!canManage) return null;
        const b = row.original;
        const nextStatus =
          b.status === 'BOOKED'
            ? { label: 'Check-In', status: 'CHECKED_IN' }
            : b.status === 'CHECKED_IN'
              ? { label: 'Mulai Grooming', status: 'IN_PROGRESS' }
              : b.status === 'IN_PROGRESS'
                ? { label: 'Selesai', status: 'COMPLETED' }
                : null;
        if (!nextStatus) return <span className="text-xs text-ink-mute">—</span>;
        return (
          <Button
            size="sm"
            variant="secondary"
            disabled={transitionMutation.isPending}
            onClick={() =>
              transitionMutation.mutate({
                id: b.id,
                version: b.version,
                status: nextStatus.status,
              })
            }
          >
            {nextStatus.label}
          </Button>
        );
      },
    },
  ];

  const items = bookingsQuery.data?.data ?? [];
  const meta = pagination.resolveMeta(bookingsQuery.data?.meta, items.length);

  return (
    <Panel
      flush
      title={`Antrean Grooming Cabang (${meta.totalItems})`}
      description="Kelola jadwal, catatan kondisi awal, dan progres layanan grooming."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-44"
            aria-label="Filter status grooming"
          >
            <option value="">Semua status</option>
            {Object.entries(GROOMING_STATUS_META).map(([key, cfg]) => (
              <option key={key} value={key}>
                {cfg.label}
              </option>
            ))}
          </Select>
          {canManage && (
            <Link
              href={`/org/${orgSlug}/pet-services/grooming/new`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Jadwalkan Grooming
            </Link>
          )}
        </div>
      }
    >
      <DataTable
        columns={columns}
        data={items}
        isLoading={bookingsQuery.isLoading && items.length === 0}
        disablePagination
        emptyIcon={<Scissors className="h-5 w-5" aria-hidden="true" />}
        emptyTitle="Belum ada jadwal grooming"
        emptyDescription="Jadwal grooming yang didaftarkan pada cabang ini akan tampil di sini."
      />
      {items.length > 0 && (
        <TablePagination
          {...meta}
          pageSizeOptions={[10, 25, 50]}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
        />
      )}
    </Panel>
  );
}
