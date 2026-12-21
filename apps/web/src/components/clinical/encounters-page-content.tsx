'use client';

import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ENCOUNTER_STATUS_LABELS,
  ENCOUNTER_STATUS_TONES,
} from '@/components/clinical/clinical.constants';
import type { EncounterSummaryItem } from '@/components/clinical/clinical.types';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';

export function EncountersPageContent({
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
  const [status, setStatus] = useState('');
  const canDraft = can('clinical.encounter.draft');

  const query = useQuery({
    queryKey: ['encounters', orgId, branchId, status],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (status) qs.set('status', status);
      return (
        await apiRequest<{ items: EncounterSummaryItem[] }>(`/encounters?${qs.toString()}`, {
          organizationId: orgId,
          branchId,
        })
      ).data.items;
    },
  });

  const columns = useMemo<ColumnDef<EncounterSummaryItem>[]>(
    () => [
      {
        accessorKey: 'occurred_at',
        header: 'Waktu kunjungan',
        cell: ({ row }) => (
          <Link
            href={`/org/${orgSlug}/clinical/encounters/${row.original.id}`}
            className="font-medium text-ink hover:text-forest-700 hover:underline"
          >
            {formatDateTime(row.original.occurred_at)}
          </Link>
        ),
      },
      {
        accessorKey: 'pet_name',
        header: 'Pasien & pemilik',
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-semibold text-ink">{row.original.pet_name}</div>
            <div className="text-ink-mute">
              {row.original.owner_name ?? '—'} · {row.original.species_name}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'chief_complaint',
        header: 'Keluhan utama',
        cell: ({ row }) => (
          <span className="line-clamp-1 text-xs text-ink-soft">
            {row.original.chief_complaint ?? '—'}
          </span>
        ),
      },
      {
        accessorKey: 'author_name',
        header: 'Dokter / Penulis',
        cell: ({ row }) => <span className="text-xs">{row.original.author_name ?? '—'}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge tone={ENCOUNTER_STATUS_TONES[row.original.status] ?? 'neutral'}>
            {ENCOUNTER_STATUS_LABELS[row.original.status] ?? row.original.status}
          </Badge>
        ),
      },
    ],
    [orgSlug],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select
          placeholder="Semua status rekam medis"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="w-56"
          aria-label="Filter status kunjungan klinis"
        >
          <option value="">Semua status rekam medis</option>
          {Object.entries(ENCOUNTER_STATUS_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>

        {canDraft && branchId && (
          <Link
            href={`/org/${orgSlug}/clinical/encounters/new`}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Kunjungan klinis baru
          </Link>
        )}
      </div>

      <Panel flush>
        <DataTable
          columns={columns}
          data={query.data ?? []}
          isLoading={query.isLoading}
          emptyIcon={<Stethoscope className="h-5 w-5" aria-hidden="true" />}
          emptyTitle="Belum ada kunjungan klinis"
          emptyDescription="Buka catatan pemeriksaan baru untuk mencatat keluhan, pemeriksaan fisik, diagnosis, dan rencana perawatan."
          emptyAction={
            canDraft && branchId ? (
              <Link
                href={`/org/${orgSlug}/clinical/encounters/new`}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-paper hover:bg-forest-800"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Kunjungan klinis baru
              </Link>
            ) : undefined
          }
        />
      </Panel>
    </div>
  );
}
