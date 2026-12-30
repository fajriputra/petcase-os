'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Building2, Plus, QrCode, Search, Settings2, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import type { BranchRow } from '@/components/branches/branches.types';
import { DataTable } from '@/components/data-table';
import {
  BranchCreateDrawerForm,
  type BranchEditDrawerFooterState,
  BranchEditDrawerView,
} from '@/components/settings/branch-drawer-forms';
import type { UsageSummary } from '@/components/settings/settings.types';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { tenantQueryKey } from '@/lib/query-keys';

type BranchActiveFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

const BRANCH_FILTER_CHIPS: ReadonlyArray<{ id: BranchActiveFilter; label: string }> = [
  { id: 'ALL', label: 'Semua' },
  { id: 'ACTIVE', label: 'Aktif' },
  { id: 'INACTIVE', label: 'Nonaktif' },
];

export function BranchesPageContent({
  orgId,
  orgSlug,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}) {
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<BranchActiveFilter>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchRow | null>(null);
  const [editFooterState, setEditFooterState] = useState<BranchEditDrawerFooterState>({
    activeTab: 'profile',
    profileDirty: false,
    profileSaving: false,
    hoursDirty: false,
    hoursSaving: false,
  });
  const debouncedSearch = useDebouncedValue(search, 350);
  const filterKey = `${debouncedSearch.trim()}|${activeFilter}`;
  const pagination = useServerPagination(10, filterKey);

  const usageQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'subscription-usage'),
    queryFn: async () =>
      (await apiRequest<UsageSummary>('/subscription/usage', { organizationId: orgId })).data,
    retry: false,
  });

  const branchesQuery = useQuery({
    queryKey: tenantQueryKey(orgId, null, 'branches', {
      q: debouncedSearch.trim(),
      isActive: activeFilter,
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
      if (activeFilter === 'ACTIVE') qs.set('is_active', 'true');
      if (activeFilter === 'INACTIVE') qs.set('is_active', 'false');
      const res = await apiRequest<BranchRow[]>(`/branches?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<BranchRow>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const handleFooterStateChange = useCallback((state: BranchEditDrawerFooterState) => {
    setEditFooterState(state);
  }, []);

  const rawItems = branchesQuery.data?.items ?? [];
  const items = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: branchesQuery.isPlaceholderData,
    getKey: (row) => row.id,
  });
  const meta = pagination.resolveMeta(branchesQuery.data?.meta, rawItems.length);

  const branchUsage = usageQuery.data?.branches;
  const isAtOrOverQuota =
    branchUsage !== undefined &&
    branchUsage.limit !== null &&
    branchUsage.used >= branchUsage.limit;

  const columns = useMemo<ColumnDef<BranchRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama cabang',
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-ink">{row.original.name}</span>
              {row.original.is_primary && <Badge tone="forest">Cabang Utama</Badge>}
            </div>
            {row.original.address && (
              <p className="line-clamp-1 text-xs text-ink-mute">{row.original.address}</p>
            )}
          </div>
        ),
      },
      {
        id: 'capabilities',
        header: 'Operasional & Fitur',
        cell: ({ row }) => (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {row.original.is_24_hours ? (
                <Badge tone="forest">24 Jam</Badge>
              ) : (
                <Badge tone="neutral">Reguler</Badge>
              )}
              {row.original.is_emergency_ready && <Badge tone="warn">IGD</Badge>}
              {row.original.static_qris_file_asset_id && (
                <Badge tone="ok">
                  <QrCode className="mr-1 h-3 w-3" aria-hidden="true" />
                  QRIS
                </Badge>
              )}
            </div>
            {row.original.max_daily_grooming_bookings != null && (
              <p className="text-[11px] text-ink-mute">
                Kuota grooming: {row.original.max_daily_grooming_bookings}/hari
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ getValue }) => (
          <Badge tone={getValue() ? 'ok' : 'neutral'}>{getValue() ? 'Aktif' : 'Nonaktif'}</Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            iconLeft={<Settings2 className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => setEditingBranch(row.original)}
          >
            {canManage ? 'Kelola' : 'Lihat detail'}
          </Button>
        ),
      },
    ],
    [canManage],
  );

  const editDrawerBusy = editFooterState.profileSaving || editFooterState.hoursSaving;

  return (
    <Panel
      title="Daftar cabang"
      description="Kelola profil lokasi, jam operasional 7 hari, hari libur, serta QRIS statis setiap cabang."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {branchUsage && (
            <Badge tone={isAtOrOverQuota ? 'warn' : 'forest'}>
              {branchUsage.used} / {branchUsage.limit ?? '∞'} cabang
            </Badge>
          )}
          {canManage && (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setCreateOpen(true)}
            >
              Cabang Baru
            </Button>
          )}
        </div>
      }
      flush
    >
      {branchesQuery.isError ? (
        <ErrorState error={branchesQuery.error} onRetry={() => void branchesQuery.refetch()} />
      ) : (
        <>
          <DataTable
            columns={columns}
            data={items}
            isLoading={branchesQuery.isLoading && items.length === 0}
            searchable={false}
            disablePagination
            toolbar={
              <div className="flex w-full flex-wrap items-center justify-between gap-2.5 sm:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                    aria-hidden="true"
                  />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari kode atau nama cabang…"
                    aria-label="Cari kode atau nama cabang"
                    className="h-9 pl-9 pr-8"
                  />
                  {search.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-mute hover:bg-paper-deep hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 rounded-lg border border-line bg-paper/60 p-1">
                  {BRANCH_FILTER_CHIPS.map((chip) => {
                    const active = activeFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setActiveFilter(chip.id)}
                        className={cn(
                          'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                          active
                            ? 'bg-white text-forest-800 shadow-2xs ring-1 ring-line'
                            : 'text-ink-soft hover:text-ink',
                        )}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            }
            emptyIcon={
              debouncedSearch.trim() || activeFilter !== 'ALL' ? (
                <Search className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Building2 className="h-5 w-5" aria-hidden="true" />
              )
            }
            emptyTitle={
              debouncedSearch.trim() || activeFilter !== 'ALL'
                ? 'Tidak ada cabang yang cocok'
                : 'Belum ada cabang'
            }
            emptyDescription={
              debouncedSearch.trim() || activeFilter !== 'ALL'
                ? 'Coba ubah filter status atau kata kunci pencarian cabang.'
                : 'Tambahkan cabang fisik pertama untuk mulai mengatur jam operasional dan staf.'
            }
            emptyAction={
              debouncedSearch.trim() || activeFilter !== 'ALL' ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setActiveFilter('ALL');
                  }}
                  className="inline-flex h-9 items-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-sm font-medium text-ink hover:bg-paper-deep"
                >
                  Reset filter
                </button>
              ) : canManage ? (
                <Button
                  type="button"
                  size="sm"
                  iconLeft={<Plus className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setCreateOpen(true)}
                >
                  Cabang Baru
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
                isLoadingMore: branchesQuery.isFetching && pagination.page > 1,
                onLoadMore: () => pagination.setPage(pagination.page + 1),
              }}
            />
          )}
        </>
      )}

      <Drawer
        open={createOpen}
        onClose={() => {
          if (!createSubmitting) setCreateOpen(false);
        }}
        size="lg"
        title="Tambah Cabang Baru"
        description="Kuota cabang menyesuaikan paket langganan aktif; jadwal 7 hari standar dibuat otomatis."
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
            <Button type="submit" form="branch-create-drawer-form" loading={createSubmitting}>
              Simpan cabang
            </Button>
          </>
        }
      >
        <BranchCreateDrawerForm
          orgId={orgId}
          orgSlug={orgSlug}
          formId="branch-create-drawer-form"
          hideFooter
          onSubmittingChange={setCreateSubmitting}
          onSuccess={() => setCreateOpen(false)}
          onCancel={() => setCreateOpen(false)}
        />
      </Drawer>

      <Drawer
        open={Boolean(editingBranch)}
        onClose={() => {
          if (!editDrawerBusy) setEditingBranch(null);
        }}
        size="lg"
        title={editingBranch ? `Kelola Cabang — ${editingBranch.name}` : 'Kelola Cabang'}
        description="Atur profil lokasi, jam operasional 7 hari, hari libur khusus, dan QRIS statis cabang."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={editDrawerBusy}
              onClick={() => setEditingBranch(null)}
            >
              Tutup
            </Button>
            {canManage && editFooterState.activeTab === 'profile' && (
              <Button
                type="submit"
                form="branch-edit-profile-form"
                disabled={!editFooterState.profileDirty}
                loading={editFooterState.profileSaving}
                loadingText="Menyimpan…"
              >
                Simpan profil
              </Button>
            )}
            {canManage && editFooterState.activeTab === 'hours' && (
              <Button
                type="submit"
                form="branch-edit-hours-form"
                disabled={!editFooterState.hoursDirty}
                loading={editFooterState.hoursSaving}
                loadingText="Menyimpan jam…"
              >
                Simpan jam operasional
              </Button>
            )}
          </>
        }
      >
        {editingBranch && (
          <BranchEditDrawerView
            orgId={orgId}
            branchId={editingBranch.id}
            canManage={canManage}
            hideCloseButtons
            profileFormId="branch-edit-profile-form"
            hoursFormId="branch-edit-hours-form"
            onFooterStateChange={handleFooterStateChange}
            onClose={() => setEditingBranch(null)}
          />
        )}
      </Drawer>
    </Panel>
  );
}
