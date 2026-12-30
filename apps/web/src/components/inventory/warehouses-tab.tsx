'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Trash2, Warehouse } from 'lucide-react';
import { useState } from 'react';
import { WAREHOUSE_TYPE_LABELS } from '@/components/inventory/inventory.constants';
import type { WarehouseItem } from '@/components/inventory/inventory.types';
import { WarehouseFormDrawer } from '@/components/inventory/warehouse-form-drawer';
import { WarehouseGuideCard } from '@/components/inventory/warehouse-guide-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';

export function WarehousesTab({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<WarehouseItem | null>(null);
  const [deletingWarehouse, setDeletingWarehouse] = useState<WarehouseItem | null>(null);
  const [whSearch, setWhSearch] = useState('');
  const debouncedWhSearch = useDebouncedValue(whSearch, 300);
  const whPagination = useServerPagination(10, debouncedWhSearch.trim());

  const warehousesQuery = useQuery({
    queryKey: [
      'inventory',
      orgId,
      'warehouses',
      debouncedWhSearch.trim(),
      whPagination.page,
      whPagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(whPagination.page),
        page_size: String(whPagination.pageSize),
      });
      if (debouncedWhSearch.trim()) qs.set('q', debouncedWhSearch.trim());
      return apiRequest<{ items: WarehouseItem[] }>(`/warehouses?${qs.toString()}`, {
        organizationId: orgId,
      });
    },
  });

  const warehouseItems = extractList<WarehouseItem>(warehousesQuery.data?.data);
  const whMeta = whPagination.resolveMeta(warehousesQuery.data?.meta, warehouseItems.length);

  const deleteWhMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/warehouses/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Gudang berhasil dihapus.');
      setDeletingWarehouse(null);
      void qc.invalidateQueries({ queryKey: ['inventory', orgId, 'warehouses'] });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal menghapus gudang.'));
      setDeletingWarehouse(null);
    },
  });

  return (
    <>
      <Panel
        title={`Daftar Gudang Penyimpanan (${whMeta.totalItems})`}
        description="Kelola gudang umum/ritel cabang, gudang farmasi, stok bangsal rawat inap, dan gudang pusat multi-cabang."
        actions={
          canManage ? (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditingWarehouse(null);
                setDrawerOpen(true);
              }}
            >
              Tambah Gudang
            </Button>
          ) : undefined
        }
      >
        <WarehouseGuideCard />

        <div className="mb-4">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={whSearch}
              onChange={(e) => setWhSearch(e.target.value)}
              placeholder="Cari kode atau nama gudang…"
              className="pl-9"
            />
          </div>
        </div>

        {warehousesQuery.isLoading && warehouseItems.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat daftar gudang…</p>
        ) : warehouseItems.length === 0 ? (
          <EmptyState
            compact
            icon={<Warehouse className="h-5 w-5" aria-hidden="true" />}
            title={debouncedWhSearch.trim() ? 'Gudang tidak ditemukan' : 'Belum ada gudang'}
            description={
              debouncedWhSearch.trim()
                ? 'Coba ubah kata kunci pencarian.'
                : 'Tambahkan gudang penyimpanan untuk mulai melacak saldo stok.'
            }
          />
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-line rounded-xl border border-line bg-white">
              {warehouseItems.map((w) => (
                <li
                  key={w.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink">{w.name}</p>
                      <Badge tone={w.is_active ? 'forest' : 'neutral'}>
                        {w.is_active ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                      <Badge tone="neutral">
                        {WAREHOUSE_TYPE_LABELS[w.warehouse_type] ?? w.warehouse_type}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-ink-mute">
                      {w.code} · {w.branch_id ? 'Gudang Cabang' : 'Multi-Cabang (Pusat)'}
                    </p>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setEditingWarehouse(w);
                          setDrawerOpen(true);
                        }}
                      >
                        Ubah
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Hapus gudang ${w.name}`}
                        onClick={() => setDeletingWarehouse(w)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...whMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={whPagination.setPage}
                onPageSizeChange={whPagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <WarehouseFormDrawer
        open={drawerOpen}
        orgId={orgId}
        branchId={branchId}
        editingWarehouse={editingWarehouse}
        onClose={() => {
          setDrawerOpen(false);
          setEditingWarehouse(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingWarehouse)}
        tone="danger"
        title="Hapus gudang ini?"
        description={
          deletingWarehouse ? (
            <>
              Gudang <strong>{deletingWarehouse.name}</strong> ({deletingWarehouse.code}) akan
              dihapus permanen. Jika gudang sudah memiliki riwayat stok, lokasi rak, atau transaksi,
              penghapusan akan ditolak dan Anda dapat menonaktifkannya lewat tombol{' '}
              <strong>Ubah</strong>.
            </>
          ) : null
        }
        confirmLabel="Ya, hapus gudang"
        loading={deleteWhMut.isPending}
        onCancel={() => setDeletingWarehouse(null)}
        onConfirm={() => {
          if (deletingWarehouse) deleteWhMut.mutate(deletingWarehouse.id);
        }}
      />
    </>
  );
}
