'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { BookOpen, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { TabBar } from '@/components/ui/tab-bar';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import type { DiagnosisCatalogRow } from './catalogs.types';
import { DiagnosisCreateForm } from './diagnosis-create-form';
import { ObservationTypesPanel } from './observation-types-panel';

const DIAGNOSIS_FORM_ID = 'catalog-diagnosis-drawer-form';

const CLINICAL_SUB_TABS = [
  { id: 'diagnoses', label: 'Katalog Diagnosis' },
  { id: 'observations', label: 'Tipe Observasi' },
] as const;

const SOURCE_FILTERS = [
  { id: 'ALL', label: 'Semua' },
  { id: 'GLOBAL', label: 'Standar Global' },
  { id: 'CUSTOM', label: 'Kustom Klinik' },
] as const;

export function DiagnosesCatalogTab({
  orgId,
  orgSlug,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const [activeSubTab, setActiveSubTab] = useState<'diagnoses' | 'observations'>('diagnoses');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'GLOBAL' | 'CUSTOM'>('ALL');
  const [diagSearch, setDiagSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<DiagnosisCatalogRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<DiagnosisCatalogRow | null>(null);
  const debouncedDiagSearch = useDebouncedValue(diagSearch, 350);
  const filterKey = `${debouncedDiagSearch.trim()}|${sourceFilter}`;
  const diagPag = useServerPagination(10, filterKey);

  const openCreate = useCallback(() => {
    setEditing(null);
    setDrawerOpen(true);
  }, []);

  const openEdit = useCallback((row: DiagnosisCatalogRow) => {
    setEditing(row);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    if (isSubmitting) return;
    setDrawerOpen(false);
    setEditing(null);
  }, [isSubmitting]);

  const diagQuery = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, null, 'catalog-diagnoses'),
      debouncedDiagSearch.trim(),
      sourceFilter,
      diagPag.page,
      diagPag.pageSize,
    ],
    enabled: activeSubTab === 'diagnoses',
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(diagPag.page),
        page_size: String(diagPag.pageSize),
        include_inactive: 'true',
      });
      if (debouncedDiagSearch.trim()) qs.set('q', debouncedDiagSearch.trim());
      if (sourceFilter !== 'ALL') qs.set('source', sourceFilter);
      const res = await apiRequest<DiagnosisCatalogRow[]>(
        `/catalogs/diagnoses?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<DiagnosisCatalogRow>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const deleteMutation = useMutation({
    mutationFn: (row: DiagnosisCatalogRow) =>
      apiRequest(`/catalogs/diagnoses/${row.id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Diagnosis kustom berhasil dihapus.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-diagnoses'),
      });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus diagnosis.'));
    },
  });

  const diagCols = useMemo<ColumnDef<DiagnosisCatalogRow, unknown>[]>(() => {
    const cols: ColumnDef<DiagnosisCatalogRow, unknown>[] = [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs">{row.original.code}</span>
            {row.original.code_system && (
              <span className="rounded bg-paper-deep px-1.5 py-0.5 font-mono text-[10px] text-ink-mute">
                {row.original.code_system}
              </span>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'display_name',
        header: 'Nama diagnosis',
        cell: ({ getValue }) => <span className="font-medium text-ink">{String(getValue())}</span>,
      },
      {
        accessorKey: 'is_global',
        header: 'Sumber',
        cell: ({ getValue }) =>
          getValue() ? <Badge tone="forest">Standar Global</Badge> : <Badge>Kustom Klinik</Badge>,
      },
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ getValue }) => (
          <Badge tone={getValue() ? 'ok' : 'neutral'}>{getValue() ? 'Aktif' : 'Nonaktif'}</Badge>
        ),
      },
    ];
    if (canManage) {
      cols.push({
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => {
          if (row.original.is_global) {
            return <span className="text-xs text-ink-mute">Baca-saja</span>;
          }
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => openEdit(row.original)}
              >
                Ubah
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-danger-600 hover:bg-danger-50 hover:text-danger-600"
                iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => setPendingDelete(row.original)}
              >
                Hapus
              </Button>
            </div>
          );
        },
      });
    }
    return cols;
  }, [canManage, openEdit]);

  const diagItems = diagQuery.data?.items ?? [];
  const diagMeta = diagPag.resolveMeta(diagQuery.data?.meta, diagItems.length);

  return (
    <div className="space-y-4">
      <TabBar
        tabs={CLINICAL_SUB_TABS}
        activeTab={activeSubTab}
        onChange={(next) => setActiveSubTab(next)}
      />

      {activeSubTab === 'observations' ? (
        <ObservationTypesPanel orgId={orgId} canManage={canManage} />
      ) : (
        <>
          <Panel
            title={`Katalog diagnosis (${diagMeta.totalItems})`}
            description="Daftar istilah diagnosis standar global dan kustom klinik untuk catatan pemeriksaan dokter hewan."
            actions={
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <div className="relative w-full sm:w-56">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                    aria-hidden="true"
                  />
                  <Input
                    value={diagSearch}
                    onChange={(e) => setDiagSearch(e.target.value)}
                    placeholder="Cari kode atau nama diagnosis…"
                    className="h-9 pl-9"
                  />
                </div>
                {canManage && (
                  <Button
                    type="button"
                    size="sm"
                    iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                    onClick={openCreate}
                  >
                    Tambah Diagnosis
                  </Button>
                )}
              </div>
            }
            flush
          >
            <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-paper/45 px-5 py-2.5">
              {SOURCE_FILTERS.map((sf) => {
                const active = sourceFilter === sf.id;
                return (
                  <button
                    key={sf.id}
                    type="button"
                    onClick={() => setSourceFilter(sf.id)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'border-forest-700 bg-forest-700 text-white'
                        : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                    )}
                  >
                    {sf.label}
                  </button>
                );
              })}
            </div>

            {diagQuery.isError ? (
              <ErrorState error={diagQuery.error} onRetry={() => void diagQuery.refetch()} />
            ) : (
              <>
                <DataTable
                  columns={diagCols}
                  data={diagItems}
                  isLoading={diagQuery.isLoading && diagItems.length === 0}
                  disablePagination
                  emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
                  emptyTitle="Belum ada katalog diagnosis sesuai filter"
                  emptyDescription="Tambahkan diagnosis kustom klinik untuk melengkapi istilah standar global."
                />
                {diagItems.length > 0 && (
                  <TablePagination
                    {...diagMeta}
                    pageSizeOptions={[10, 25, 50]}
                    onPageChange={diagPag.setPage}
                    onPageSizeChange={diagPag.setPageSize}
                  />
                )}
              </>
            )}
          </Panel>

          <Drawer
            open={drawerOpen}
            onClose={closeDrawer}
            size="md"
            title={editing ? 'Ubah Diagnosis Kustom' : 'Tambah Diagnosis Kustom'}
            description={
              editing
                ? 'Perbarui sistem kode, kode, nama diagnosis, atau status aktifnya.'
                : 'Tambahkan istilah diagnosis baru untuk melengkapi pilihan saat pemeriksaan.'
            }
            footer={
              <>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isSubmitting}
                  onClick={closeDrawer}
                >
                  Batal
                </Button>
                <Button type="submit" form={DIAGNOSIS_FORM_ID} loading={isSubmitting}>
                  Simpan
                </Button>
              </>
            }
          >
            <DiagnosisCreateForm
              key={editing?.id ?? 'create'}
              orgId={orgId}
              orgSlug={orgSlug}
              initialData={editing}
              formId={DIAGNOSIS_FORM_ID}
              embedded
              onPendingChange={setIsSubmitting}
              onSuccess={() => {
                setDrawerOpen(false);
                setEditing(null);
              }}
              onCancel={closeDrawer}
            />
          </Drawer>

          <ConfirmDialog
            open={Boolean(pendingDelete)}
            tone="danger"
            title="Hapus diagnosis kustom ini?"
            description={`Diagnosis "${pendingDelete?.display_name ?? ''}" (${pendingDelete?.code ?? ''}) akan dihapus secara permanen. Jika sudah tercatat pada rekam medis pasien, penghapusan akan ditolak dan Anda dapat menonaktifkannya saja.`}
            confirmLabel="Ya, hapus"
            loading={deleteMutation.isPending}
            onCancel={() => setPendingDelete(null)}
            onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete)}
          />
        </>
      )}
    </div>
  );
}
