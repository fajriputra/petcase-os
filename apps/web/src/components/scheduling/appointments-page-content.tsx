'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { CalendarClock, CalendarPlus, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { AppointmentActionBar } from '@/components/scheduling/appointment-action-bar';
import { AppointmentCreateForm } from '@/components/scheduling/appointment-create-form';
import {
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_STATUS_TONES,
} from '@/components/scheduling/scheduling.constants';
import type { AppointmentItem } from '@/components/scheduling/scheduling.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';

export function AppointmentsPageContent({
  orgId,
  orgSlug,
  branchId,
  can,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  can: (p: string) => boolean;
}) {
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const canManage = can('scheduling.appointment.manage');
  const filterKey = `${debouncedSearch.trim()}|${statusFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const query = useQuery({
    queryKey: [
      'appointments',
      orgId,
      branchId,
      debouncedSearch.trim(),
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
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiRequest<{ items: AppointmentItem[] }>(`/appointments?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
      return { items: res.data.items, pagination: res.meta };
    },
  });

  const columns = useMemo<ColumnDef<AppointmentItem>[]>(
    () => [
      {
        accessorKey: 'starts_at',
        header: 'Waktu jadwal',
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium text-ink">{formatDateTime(row.original.starts_at)}</div>
            <div className="text-ink-mute">s/d {formatDateTime(row.original.ends_at)}</div>
          </div>
        ),
      },
      {
        accessorKey: 'pet_name',
        header: 'Pasien & pemilik',
        cell: ({ row }) => (
          <div className="text-xs">
            <Link
              href={`/org/${orgSlug}/patients/${row.original.pet_id}`}
              className="font-semibold text-ink hover:text-forest-700 hover:underline"
            >
              {row.original.pet_name}
            </Link>
            <div className="text-ink-mute">
              {row.original.owner_name ?? '—'} · {row.original.species_name}
            </div>
          </div>
        ),
      },
      {
        id: 'services',
        header: 'Layanan & sumber daya',
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium text-ink">
              {row.original.services.map((s) => s.service_name).join(', ') || '—'}
            </div>
            <div className="text-ink-mute">
              {row.original.resources
                .filter((r) => r.is_active)
                .map((r) => r.resource_name)
                .join(', ') || 'Slot dilepas'}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <div className="flex flex-col items-start gap-1">
            <Badge tone={APPOINTMENT_STATUS_TONES[row.original.status] ?? 'neutral'}>
              {APPOINTMENT_STATUS_LABELS[row.original.status] ?? row.original.status}
            </Badge>
            {row.original.queue_ticket && (
              <span className="font-mono text-[11px] text-forest-700">
                Tiket {row.original.queue_ticket.ticket_number}
              </span>
            )}
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        cell: ({ row }) => (
          <AppointmentActionBar
            orgId={orgId}
            branchId={branchId}
            appointment={row.original}
            canManage={canManage}
          />
        ),
      },
    ],
    [orgId, orgSlug, branchId, canManage],
  );

  const rawItems = query.data?.items ?? [];
  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: query.isPlaceholderData,
    getKey: (a) => a.id,
  });
  const meta = pagination.resolveMeta(query.data?.pagination, rawItems.length);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full max-w-sm flex-1 sm:min-w-[220px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama hewan, pemilik, atau keluhan…"
              className="pl-9"
            />
          </div>
          <Select
            placeholder="Semua status janji temu"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-52"
            aria-label="Filter status janji temu"
          >
            <option value="">Semua status janji temu</option>
            {Object.entries(APPOINTMENT_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/me/security#sinkron-kalender"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-sm font-medium text-ink transition-colors hover:bg-paper-deep"
          >
            <CalendarPlus className="h-4 w-4 text-forest-700" aria-hidden="true" />
            <span>Sinkron Kalender</span>
          </Link>
          {canManage && branchId && (
            <Button
              type="button"
              iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setCreateOpen(true)}
            >
              Buat Janji Temu
            </Button>
          )}
        </div>
      </div>

      <Panel flush>
        <DataTable
          columns={columns}
          data={items}
          isLoading={query.isLoading && items.length === 0}
          disablePagination
          emptyIcon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada janji temu pada cabang ini"
          emptyDescription="Buat janji temu baru untuk memesan slot dokter, ruang periksa, atau stasiun grooming."
          emptyAction={
            canManage && branchId ? (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setCreateOpen(true)}
              >
                Buat Janji Temu
              </Button>
            ) : undefined
          }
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
              isLoadingMore: query.isFetching && pagination.page > 1,
              onLoadMore: () => pagination.setPage(pagination.page + 1),
            }}
          />
        )}
      </Panel>

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createSubmitting) setCreateOpen(false);
        }}
        size="lg"
        title="Buat Janji Temu Baru"
        description="Sistem otomatis mencegah jadwal ganda pada dokter atau ruang yang sama."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={createSubmitting}
              onClick={() => setCreateOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="appointment-create-form"
              loading={createSubmitting}
              disabled={!branchId}
            >
              Simpan jadwal
            </Button>
          </>
        }
      >
        <AppointmentCreateForm
          orgId={orgId}
          orgSlug={orgSlug}
          branchId={branchId}
          embedded
          formId="appointment-create-form"
          hideFooter
          onSubmittingChange={setCreateSubmitting}
          onSuccess={() => setCreateOpen(false)}
          onCancel={() => setCreateOpen(false)}
        />
      </Drawer>
    </div>
  );
}
