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
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { resolveTaxRateComputedStatus } from './catalogs.constants';
import type { TaxRateRow } from './catalogs.types';
import { TaxRateCreateForm } from './tax-rate-create-form';

const TAX_RATE_FORM_ID = 'catalog-tax-rate-drawer-form';

interface TaxRatesCatalogTabProps {
  orgId: string;
  orgSlug: string;
  canManage: boolean;
}

export function TaxRatesCatalogTab({ orgId, orgSlug, canManage }: TaxRatesCatalogTabProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<TaxRateRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingToggle, setPendingToggle] = useState<TaxRateRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TaxRateRow | null>(null);
  const debouncedSearch = useDebouncedValue(search, 350);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const openCreate = useCallback(() => {
    setEditing(null);
    setDrawerOpen(true);
  }, []);

  const openEdit = useCallback((row: TaxRateRow) => {
    setEditing(row);
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    if (isSubmitting) return;
    setDrawerOpen(false);
    setEditing(null);
  }, [isSubmitting]);

  const query = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, null, 'catalog-tax-rates'),
      debouncedSearch.trim(),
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
      const res = await apiRequest<TaxRateRow[]>(`/catalogs/tax-rates?${qs.toString()}`, {
        organizationId: orgId,
      });
      return { items: extractList<TaxRateRow>(res.data), meta: res.meta };
    },
    retry: false,
  });

  const toggleMutation = useMutation({
    mutationFn: (row: TaxRateRow) =>
      apiRequest(`/catalogs/tax-rates/${row.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: { is_active: !row.is_active },
      }),
    onSuccess: () => {
      setPendingToggle(null);
      toast.success('Status tarif pajak diperbarui.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-tax-rates'),
      });
    },
    onError: (err) => {
      setPendingToggle(null);
      toast.error(describeApiError(err, 'Gagal memperbarui status tarif pajak.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (row: TaxRateRow) =>
      apiRequest(`/catalogs/tax-rates/${row.id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Tarif pajak berhasil dihapus.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, null, 'catalog-tax-rates'),
      });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus tarif pajak.'));
    },
  });

  const columns = useMemo<ColumnDef<TaxRateRow, unknown>[]>(() => {
    const cols: ColumnDef<TaxRateRow, unknown>[] = [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ getValue }) => <span className="font-mono text-xs">{String(getValue())}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama pajak',
        cell: ({ row }) => (
          <div>
            <span className="font-medium text-ink">{row.original.name}</span>
            <span className="ml-1.5 font-mono text-[11px] text-ink-mute">
              ({row.original.country_code})
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'rate_percent',
        header: 'Tarif',
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-semibold tabular-nums text-ink">
              {Number(row.original.rate_percent).toString()}%
            </span>
            <Badge tone={row.original.is_inclusive ? 'forest' : 'neutral'}>
              {row.original.is_inclusive ? 'Inklusif' : 'Eksklusif'}
            </Badge>
          </div>
        ),
      },
      {
        accessorKey: 'effective_from',
        header: 'Masa berlaku',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-ink-soft">
            {row.original.effective_from}
            {row.original.effective_until ? ` s/d ${row.original.effective_until}` : ' — seterusnya'}
          </span>
        ),
      },
      {
        id: 'computed_status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => {
          const status = resolveTaxRateComputedStatus(row.original);
          return <Badge tone={status.tone}>{status.label}</Badge>;
        },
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
              variant="secondary"
              onClick={() => {
                if (row.original.is_active) {
                  setPendingToggle(row.original);
                } else {
                  toggleMutation.mutate(row.original);
                }
              }}
            >
              {row.original.is_active ? 'Nonaktifkan' : 'Aktifkan'}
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
  }, [canManage, openEdit, toggleMutation]);

  const items = query.data?.items ?? [];
  const meta = pagination.resolveMeta(query.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Tarif pajak bertanggal efektif (${meta.totalItems})`}
        description="Status Berlaku, Terjadwal, atau Kedaluwarsa dihitung otomatis berdasarkan tanggal hari ini."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode atau nama pajak…"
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
                Tambah Tarif Pajak
              </Button>
            )}
          </div>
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
              emptyIcon={<BookOpen className="h-5 w-5" aria-hidden="true" />}
              emptyTitle="Belum ada tarif pajak"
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

      <Drawer
        open={drawerOpen}
        onClose={closeDrawer}
        size="md"
        title={editing ? 'Ubah Tarif Pajak' : 'Tambah Tarif Pajak'}
        description={
          editing
            ? 'Perbarui kode, nama, persentase, masa berlaku, atau status tarif pajak.'
            : 'Tarif pajak lama tetap tersimpan agar riwayat faktur sebelumnya selalu akurat.'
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
            <Button type="submit" form={TAX_RATE_FORM_ID} loading={isSubmitting}>
              Simpan
            </Button>
          </>
        }
      >
        <TaxRateCreateForm
          key={editing?.id ?? 'create'}
          orgId={orgId}
          orgSlug={orgSlug}
          initialData={editing}
          formId={TAX_RATE_FORM_ID}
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
        open={Boolean(pendingToggle)}
        tone="danger"
        title="Nonaktifkan tarif pajak ini?"
        description={`Tarif pajak "${pendingToggle?.name ?? ''}" (${pendingToggle?.code ?? ''}) tidak lagi dapat dipilih pada layanan/produk baru, tetapi faktur lama tetap akurat.`}
        confirmLabel="Ya, nonaktifkan"
        loading={toggleMutation.isPending}
        onCancel={() => setPendingToggle(null)}
        onConfirm={() => pendingToggle && toggleMutation.mutate(pendingToggle)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus tarif pajak ini?"
        description={`Tarif pajak "${pendingDelete?.name ?? ''}" (${pendingDelete?.code ?? ''}) akan dihapus secara permanen. Jika sudah terhubung dengan layanan, produk, atau faktur, penghapusan akan ditolak.`}
        confirmLabel="Ya, hapus"
        loading={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMutation.mutate(pendingDelete)}
      />
    </>
  );
}
