'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type {
  WarehouseItem,
  WarehouseLocationItem,
} from '@/components/inventory/inventory.types';
import { WarehouseLocationDrawer } from '@/components/inventory/warehouse-location-drawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';

export function WarehouseLocationsTab({
  orgId,
  canManage,
}: {
  orgId: string;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [selectedWhId, setSelectedWhId] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<WarehouseLocationItem | null>(null);
  const [deletingLocation, setDeletingLocation] = useState<WarehouseLocationItem | null>(null);
  const [locSearch, setLocSearch] = useState('');
  const debouncedLocSearch = useDebouncedValue(locSearch, 300);

  const warehousesQuery = useQuery({
    queryKey: ['inventory', orgId, 'warehouses', 'locations-selector'],
    queryFn: async () =>
      extractList<WarehouseItem>(
        (
          await apiRequest<unknown>('/warehouses?page=1&page_size=100', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const warehouseItems = warehousesQuery.data ?? [];
  const activeWarehouse =
    warehouseItems.find((w) => w.id === selectedWhId) ?? warehouseItems[0] ?? null;
  const activeWhId = activeWarehouse?.id ?? '';

  const locPagination = useServerPagination(10, `${activeWhId}|${debouncedLocSearch.trim()}`);

  const locationsQuery = useQuery({
    queryKey: [
      'inventory',
      orgId,
      'warehouse-locations',
      activeWhId,
      debouncedLocSearch.trim(),
      locPagination.page,
      locPagination.pageSize,
    ],
    enabled: Boolean(activeWhId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(locPagination.page),
        page_size: String(locPagination.pageSize),
      });
      if (debouncedLocSearch.trim()) qs.set('q', debouncedLocSearch.trim());
      return apiRequest<{ items: WarehouseLocationItem[] }>(
        `/warehouses/${activeWhId}/locations?${qs.toString()}`,
        { organizationId: orgId },
      );
    },
  });

  const locationItems = extractList<WarehouseLocationItem>(locationsQuery.data?.data);
  const locMeta = locPagination.resolveMeta(locationsQuery.data?.meta, locationItems.length);

  const deleteLocMut = useMutation({
    mutationFn: (locationId: string) =>
      apiRequest(`/warehouses/${activeWhId}/locations/${locationId}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: () => {
      toast.success('Lokasi rak berhasil dihapus.');
      setDeletingLocation(null);
      void qc.invalidateQueries({
        queryKey: ['inventory', orgId, 'warehouse-locations', activeWhId],
      });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal menghapus lokasi rak.'));
      setDeletingLocation(null);
    },
  });

  return (
    <>
      <Panel
        title={
          activeWarehouse
            ? `Lokasi Rak & Bin — ${activeWarehouse.name} (${locMeta.totalItems})`
            : 'Lokasi Rak & Bin Penyimpanan'
        }
        description="Pilih gudang lalu atur nomor rak, lemari obat, atau pendingin vaksin pada gudang tersebut."
        actions={
          canManage && activeWhId ? (
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditingLocation(null);
                setDrawerOpen(true);
              }}
            >
              Tambah Rak
            </Button>
          ) : undefined
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Select
            aria-label="Pilih gudang"
            placeholder="Pilih gudang…"
            value={activeWhId}
            onChange={(e) => setSelectedWhId(e.target.value)}
            options={warehouseItems.map((w) => ({
              value: w.id,
              label: `${w.name} (${w.code})`,
            }))}
            className="w-full sm:w-64"
          />
          {activeWhId && (
            <div className="relative w-full flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={locSearch}
                onChange={(e) => setLocSearch(e.target.value)}
                placeholder="Cari kode atau nama rak…"
                className="pl-9"
              />
            </div>
          )}
        </div>

        {warehousesQuery.isLoading ? (
          <p className="text-sm text-ink-soft">Memuat daftar gudang…</p>
        ) : !activeWhId ? (
          <EmptyState
            compact
            icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada gudang terdaftar"
            description="Tambahkan gudang terlebih dahulu pada menu Daftar Gudang sebelum membuat lokasi rak."
          />
        ) : locationsQuery.isLoading && locationItems.length === 0 ? (
          <p className="text-sm text-ink-soft">Memuat lokasi rak…</p>
        ) : locationItems.length === 0 ? (
          <EmptyState
            compact
            icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
            title={
              debouncedLocSearch.trim()
                ? 'Lokasi rak tidak ditemukan'
                : 'Belum ada lokasi rak pada gudang ini'
            }
            description={
              debouncedLocSearch.trim()
                ? 'Coba ubah kata kunci pencarian.'
                : 'Tambahkan kode rak atau lemari penyimpanan untuk memudahkan pengambilan barang.'
            }
          />
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-line rounded-xl border border-line bg-white text-sm">
              {locationItems.map((loc) => (
                <li
                  key={loc.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-forest-800">
                        {loc.code}
                      </span>
                      <Badge tone={loc.is_active ? 'forest' : 'neutral'}>
                        {loc.is_active ? 'Aktif' : 'Nonaktif'}
                      </Badge>
                    </div>
                    <p className="text-sm text-ink">{loc.name}</p>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        iconLeft={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setEditingLocation(loc);
                          setDrawerOpen(true);
                        }}
                      >
                        Ubah
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Hapus lokasi ${loc.name}`}
                        onClick={() => setDeletingLocation(loc)}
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
                {...locMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={locPagination.setPage}
                onPageSizeChange={locPagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      {activeWhId && (
        <WarehouseLocationDrawer
          open={drawerOpen}
          orgId={orgId}
          warehouseId={activeWhId}
          warehouseName={activeWarehouse?.name}
          editingLocation={editingLocation}
          onClose={() => {
            setDrawerOpen(false);
            setEditingLocation(null);
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingLocation)}
        tone="danger"
        title="Hapus lokasi rak ini?"
        description={
          deletingLocation ? (
            <>
              Lokasi <strong>{deletingLocation.name}</strong> ({deletingLocation.code}) akan dihapus
              permanen dari gudang ini.
            </>
          ) : null
        }
        confirmLabel="Ya, hapus lokasi"
        loading={deleteLocMut.isPending}
        onCancel={() => setDeletingLocation(null)}
        onConfirm={() => {
          if (deletingLocation) deleteLocMut.mutate(deletingLocation.id);
        }}
      />
    </>
  );
}
