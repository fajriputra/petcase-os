'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Search, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ENCOUNTER_STATUS_LABELS,
  ENCOUNTER_STATUS_TONES,
} from '@/components/clinical/clinical.constants';
import type { EncounterSummaryItem } from '@/components/clinical/clinical.types';
import { DataTable } from '@/components/data-table';
import { Badge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { TapInfoPopover } from '@/components/ui/tap-info-popover';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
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
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 350);
  const [status, setStatus] = useState('');
  const canDraft = can('clinical.encounter.draft');
  const filterKey = `${debouncedSearch.trim()}|${status}`;
  const pagination = useServerPagination(10, filterKey);

  const query = useQuery({
    queryKey: [
      'encounters',
      orgId,
      branchId,
      debouncedSearch.trim(),
      status,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (status) qs.set('status', status);
      const res = await apiRequest<{ items: EncounterSummaryItem[] }>(
        `/encounters?${qs.toString()}`,
        {
          organizationId: orgId,
          branchId,
        },
      );
      return { items: res.data.items, pagination: res.meta };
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
        cell: ({ row }) =>
          row.original.chief_complaint ? (
            <TapInfoPopover
              label="Keluhan Utama"
              text={row.original.chief_complaint}
              clampLines={1}
              copyable={false}
              className="text-xs text-ink-soft"
            />
          ) : (
            <span className="text-xs text-ink-soft">—</span>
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

  const rawItems = query.data?.items ?? [];
  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: query.isPlaceholderData,
    getKey: (enc) => enc.id,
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
              placeholder="Cari pasien, pemilik, keluhan, atau dokter…"
              className="pl-9"
            />
          </div>
          <Select
            placeholder="Semua status rekam medis"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full sm:w-56"
            aria-label="Filter status kunjungan klinis"
          >
            <option value="">Semua status rekam medis</option>
            {Object.entries(ENCOUNTER_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </div>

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
          data={items}
          isLoading={query.isLoading && items.length === 0}
          disablePagination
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
    </div>
  );
}
