'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LockOpen, Package, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import type { StockReservationRow } from './inventory.types';

export function StockReservationsTab({
  orgId,
  branchId,
  canAdjust,
}: {
  orgId: string;
  branchId: string | undefined;
  canAdjust: boolean;
}) {
  const queryClient = useQueryClient();
  const [pendingRelease, setPendingRelease] = useState<StockReservationRow | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const pagination = useServerPagination(10, debouncedSearch.trim());

  const query = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, branchId ?? null, 'stock-reservations'),
      debouncedSearch.trim(),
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
      return apiRequest<unknown>(`/inventory/reservations?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const releaseMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/inventory/reservations/${id}/release`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      setPendingRelease(null);
      toast.success('Reservasi stok berhasil dilepas kembali ke saldo tersedia.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'stock-reservations'),
      });
    },
    onError: (err) => {
      setPendingRelease(null);
      toast.error(describeApiError(err, 'Gagal melepas reservasi stok.'));
    },
  });

  const items = extractList<StockReservationRow>(query.data?.data);
  const meta = pagination.resolveMeta(query.data?.meta, items.length);

  if (query.isLoading && items.length === 0) return <Skeleton className="h-56 w-full" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  return (
    <>
      <Panel
        title={`Reservasi Stok Cabang (${meta.totalItems})`}
        description="Stok yang ditahan sementara untuk pesanan toko online, jadwal bedah, atau penyerahan obat tanpa memotong buku besar sebelum barang keluar."
      >
        <div className="mb-4">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari produk, SKU, gudang, atau sumber…"
              className="pl-9"
            />
          </div>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={<Package className="h-5 w-5" aria-hidden="true" />}
            title={
              debouncedSearch.trim()
                ? 'Reservasi stok tidak ditemukan'
                : 'Belum ada reservasi stok'
            }
            description={
              debouncedSearch.trim()
                ? 'Coba ubah kata kunci pencarian Anda.'
                : 'Reservasi akan dibuat otomatis ketika ada pesanan toko online atau penahanan stok operasional.'
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-paper/30 p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink">{item.product_name}</span>
                      <Badge
                        tone={
                          item.status === 'ACTIVE'
                            ? 'warn'
                            : item.status === 'CONSUMED'
                              ? 'ok'
                              : 'neutral'
                        }
                      >
                        {formatEnumLabel(item.status)}
                      </Badge>
                      <Badge tone="neutral">{formatEnumLabel(item.source_type)}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">
                      Gudang: {item.warehouse_name} · SKU:{' '}
                      <span className="font-mono">{item.sku}</span> · Qty:{' '}
                      <strong className="font-mono">{Number(item.quantity).toFixed(2)}</strong>
                    </p>
                    <p className="mt-0.5 text-xs text-ink-mute">
                      {formatDateTime(item.created_at)}
                      {item.notes ? ` · ${item.notes}` : ''}
                    </p>
                  </div>

                  {canAdjust && item.status === 'ACTIVE' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      iconLeft={<LockOpen className="h-3.5 w-3.5" />}
                      onClick={() => setPendingRelease(item)}
                    >
                      Lepas Reservasi
                    </Button>
                  )}
                </div>
              ))}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(pendingRelease)}
        title="Lepas reservasi stok ini?"
        description={
          pendingRelease ? (
            <>
              Kuantitas <strong>{Number(pendingRelease.quantity).toFixed(2)}</strong> untuk{' '}
              <strong>{pendingRelease.product_name}</strong> akan dilepas kembali ke stok tersedia
              cabang.
            </>
          ) : null
        }
        confirmLabel="Ya, lepas reservasi"
        loading={releaseMutation.isPending}
        onCancel={() => setPendingRelease(null)}
        onConfirm={() => {
          if (pendingRelease) releaseMutation.mutate(pendingRelease.id);
        }}
      />
    </>
  );
}
