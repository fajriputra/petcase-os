'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { BookOpen, Check, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { UOM_STANDARD_PRESETS } from './catalogs.constants';
import type { UnitOfMeasureRow } from './catalogs.types';
import { UomCreateForm } from './uom-create-form';

const UOM_FORM_ID = 'catalog-uom-drawer-form';

export function UnitsCatalogTab({
  orgId,
  orgSlug,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const [uomSearch, setUomSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<UnitOfMeasureRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [addingPresetCode, setAddingPresetCode] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<UnitOfMeasureRow | null>(null);
  const debouncedUomSearch = useDebouncedValue(uomSearch, 350);
  const uomPag = useServerPagination(10, debouncedUomSearch.trim());

  const openCreate = useCallback(() => {
    setEditing(null);
    setDrawerOpen(true);
  }, []);

  const openEdit = useCallback((row: UnitOfMeasureRow) => {
    setEditing(row);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    if (isSubmitting) return;
    setDrawerOpen(false);
    setEditing(null);
  }, [isSubmitting]);

  const uomQuery = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, null, 'catalog-uoms'),
      debouncedUomSearch.trim(),
      uomPag.page,
      uomPag.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(uomPag.page),
        page_size: String(uomPag.pageSize),
      });
      if (debouncedUomSearch.trim()) qs.set('q', debouncedUomSearch.trim());
      const res = await apiRequest<UnitOfMeasureRow[]>(
        `/catalogs/units-of-measure?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<UnitOfMeasureRow>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const allCodesQuery = useQuery({
    queryKey: [...tenantQueryKey(orgId, null, 'catalog-uoms'), 'all-codes'],
    enabled: canManage,
    queryFn: async () => {
      const res = await apiRequest<UnitOfMeasureRow[]>(
        '/catalogs/units-of-measure?page=1&page_size=100',
        { organizationId: orgId },
      );
      return extractList<UnitOfMeasureRow>(res.data).map((u) => u.code.toUpperCase());
    },
    retry: false,
  });

  const existingCodeSet = useMemo(() => new Set(allCodesQuery.data ?? []), [allCodesQuery.data]);

  const presetMutation = useMutation({
    mutationFn: async (preset: (typeof UOM_STANDARD_PRESETS)[number]) => {
      setAddingPresetCode(preset.code);
      return apiRequest('/catalogs/units-of-measure', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: preset.code,
          name: preset.name,
          is_fractional: preset.is_fractional,
        },
      });
    },
    onSuccess: (_res, preset) => {
      setAddingPresetCode(null);
      toast.success(`Satuan standar ${preset.code} (${preset.name}) berhasil ditambahkan.`);
      void queryClient.invalidateQueries({ queryKey: tenantQueryKey(orgId, null, 'catalog-uoms') });
    },
    onError: (err) => {
      setAddingPresetCode(null);
      toast.error(describeApiError(err, 'Gagal menambahkan satuan preset.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (row: UnitOfMeasureRow) =>
      apiRequest(`/catalogs/units-of-measure/${row.id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Satuan ukuran berhasil dihapus.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-uoms'),
      });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus satuan ukuran.'));
    },
  });

  const uomCols = useMemo<ColumnDef<UnitOfMeasureRow, unknown>[]>(() => {
    const cols: ColumnDef<UnitOfMeasureRow, unknown>[] = [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama satuan',
        cell: ({ getValue }) => <span className="font-medium text-ink">{String(getValue())}</span>,
      },
      {
        accessorKey: 'is_fractional',
        header: 'Pecahan desimal',
        cell: ({ getValue }) =>
          getValue() ? <Badge tone="forest">Ya (desimal)</Badge> : <Badge>Bilangan bulat</Badge>,
      },
    ];
    if (canManage) {
      cols.push({
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => (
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
        ),
      });
    }
    return cols;
  }, [canManage, openEdit]);

  const uomItems = uomQuery.data?.items ?? [];
  const uomMeta = uomPag.resolveMeta(uomQuery.data?.meta, uomItems.length);

  return (
    <>
      <Panel
        title={`Satuan ukuran (${uomMeta.totalItems})`}
        description="Satuan stok & resep obat klinik hewan. Gunakan preset cepat di bawah atau tambah satuan kustom."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={uomSearch}
                onChange={(e) => setUomSearch(e.target.value)}
                placeholder="Cari satuan…"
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
                Tambah Satuan
              </Button>
            )}
          </div>
        }
        flush
      >
        {canManage && (
          <div className="border-b border-line bg-paper/45 px-5 py-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-soft">
              <Sparkles className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Tambah cepat satuan standar klinik hewan (1 klik):</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {UOM_STANDARD_PRESETS.map((preset) => {
                const exists = existingCodeSet.has(preset.code);
                const busy = addingPresetCode === preset.code;
                return (
                  <button
                    key={preset.code}
                    type="button"
                    disabled={exists || presetMutation.isPending}
                    onClick={() => presetMutation.mutate(preset)}
                    title={
                      exists
                        ? `${preset.code} sudah terdaftar`
                        : `Tambahkan ${preset.code} (${preset.name})`
                    }
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                      exists
                        ? 'cursor-default border-ok-600/20 bg-ok-50 text-ok-600'
                        : 'border-line bg-white text-ink hover:border-forest-700 hover:bg-forest-50 hover:text-forest-800 disabled:opacity-50',
                    )}
                  >
                    {exists ? (
                      <Check className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Plus className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span className="font-mono">{preset.code}</span>
                    <span className="text-[11px] font-normal opacity-80">
                      {busy ? 'Menambah…' : preset.name.split(' / ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {uomQuery.isError ? (
          <ErrorState error={uomQuery.error} onRetry={() => void uomQuery.refetch()} />
        ) : (
          <>
            <DataTable
              columns={uomCols}
              data={uomItems}
              isLoading={uomQuery.isLoading && uomItems.length === 0}
              disablePagination
              emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
              emptyTitle="Belum ada satuan ukuran"
              emptyDescription="Klik preset cepat di atas atau tambahkan satuan kustom Anda."
            />
            {uomItems.length > 0 && (
              <TablePagination
                {...uomMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={uomPag.setPage}
                onPageSizeChange={uomPag.setPageSize}
              />
            )}
          </>
        )}
      </Panel>

      <Drawer
        open={drawerOpen}
        onClose={closeDrawer}
        size="md"
        title={editing ? 'Ubah Satuan Ukuran' : 'Tambah Satuan Ukuran'}
        description={
          editing
            ? 'Perbarui kode, nama, atau dukungan angka desimal satuan ukuran.'
            : 'Contoh: PCS, BOX, TAB, ML, VIAL, atau KG.'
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
            <Button type="submit" form={UOM_FORM_ID} loading={isSubmitting}>
              Simpan
            </Button>
          </>
        }
      >
        <UomCreateForm
          key={editing?.id ?? 'create'}
          orgId={orgId}
          orgSlug={orgSlug}
          initialData={editing}
          formId={UOM_FORM_ID}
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
        title="Hapus satuan ukuran ini?"
        description={`Satuan "${pendingDelete?.name ?? ''}" (${pendingDelete?.code ?? ''}) akan dihapus secara permanen. Jika sudah digunakan pada varian produk atau resep obat, penghapusan akan ditolak.`}
        confirmLabel="Ya, hapus"
        loading={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete)}
      />
    </>
  );
}
