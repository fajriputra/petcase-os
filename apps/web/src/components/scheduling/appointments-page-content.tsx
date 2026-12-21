'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { CalendarClock, Plus } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { AppointmentActionBar } from '@/components/scheduling/appointment-action-bar';
import {
  APPOINTMENT_STATUS_LABELS,
  APPOINTMENT_STATUS_TONES,
} from '@/components/scheduling/scheduling.constants';
import type { AppointmentItem } from '@/components/scheduling/scheduling.types';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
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
  const [statusFilter, setStatusFilter] = useState('');
  const canManage = can('scheduling.appointment.manage');

  const query = useQuery({
    queryKey: ['appointments', orgId, branchId, statusFilter],
    enabled: Boolean(branchId),
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      return (
        await apiRequest<{ items: AppointmentItem[] }>(`/appointments?${qs.toString()}`, {
          organizationId: orgId,
          branchId,
        })
      ).data.items;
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select
          placeholder="Semua status janji temu"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-52"
          aria-label="Filter status janji temu"
        >
          <option value="">Semua status janji temu</option>
          {Object.entries(APPOINTMENT_STATUS_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>

        {canManage && branchId && (
          <Link
            href={`/org/${orgSlug}/appointments/new`}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Buat janji temu
          </Link>
        )}
      </div>

      <Panel flush>
        <DataTable
          columns={columns}
          data={query.data ?? []}
          isLoading={query.isLoading}
          emptyIcon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada janji temu pada cabang ini"
          emptyDescription="Buat janji temu baru untuk memesan slot dokter, ruang periksa, atau stasiun grooming."
          emptyAction={
            canManage && branchId ? (
              <Link
                href={`/org/${orgSlug}/appointments/new`}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-paper hover:bg-forest-800"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Buat janji temu
              </Link>
            ) : undefined
          }
        />
      </Panel>
    </div>
  );
}
