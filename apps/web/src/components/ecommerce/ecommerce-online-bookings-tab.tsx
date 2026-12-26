'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck2, CalendarPlus, Check, Search, X } from 'lucide-react';
import { useState } from 'react';
import { PUBLIC_BOOKING_STATUS_LABELS } from '@/components/public/public.constants';
import type { PublicBookingItem } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';

export function EcommerceOnlineBookingsTab({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const pagination = useServerPagination(5, debouncedSearch);

  const query = useQuery({
    queryKey: [
      ...tenantQueryKey(orgId, branchId ?? null, 'ecommerce-bookings'),
      debouncedSearch,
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
      return apiRequest<PublicBookingItem[]>(`/ecommerce/online-bookings?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/ecommerce/online-bookings/${id}/confirm`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Permintaan booking online dikonfirmasi.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-bookings'),
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengonfirmasi booking.')),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/ecommerce/online-bookings/${id}/reject`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { reason: 'Slot jadwal penuh, silakan pilih waktu lain.' },
      }),
    onSuccess: () => {
      toast.info('Permintaan booking online ditolak.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-bookings'),
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menolak booking.')),
  });

  const convertMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/ecommerce/online-bookings/${id}/convert`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {},
      }),
    onSuccess: () => {
      toast.success('Booking berhasil dikonversi menjadi Janji Temu di kalender operasional!');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-bookings'),
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengonversi booking ke kalender.')),
  });

  const items = query.data?.data ?? [];
  const meta = pagination.resolveMeta(query.data?.meta, items.length);

  if (query.isLoading && items.length === 0) return <Skeleton className="h-56 w-full" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  return (
    <Panel
      title={`Permintaan Booking Online Masuk (${meta.totalItems})`}
      description="Konfirmasi atau tolak permintaan jadwal kunjungan yang dikirim pemilik hewan dari halaman publik."
      actions={
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode booking, pelanggan, hewan…"
            className="pl-9"
          />
        </div>
      }
    >
      {items.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck2 className="h-5 w-5" aria-hidden="true" />}
          title={
            debouncedSearch.trim() ? 'Booking tidak ditemukan' : 'Belum ada booking online masuk'
          }
          description={
            debouncedSearch.trim()
              ? 'Coba ubah kata kunci pencarian kode booking, nama pelanggan, atau layanan.'
              : 'Booking dari halaman publik cabang Anda akan muncul di sini untuk ditinjau resepsionis.'
          }
          compact={Boolean(debouncedSearch.trim())}
        />
      ) : (
        <div className="space-y-4">
          <div className="space-y-3">
            {items.map((bk) => (
              <div
                key={bk.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-paper/30 p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink">
                      {bk.booking_code}
                    </span>
                    <Badge
                      tone={
                        bk.status === 'CONFIRMED'
                          ? 'ok'
                          : bk.status === 'REJECTED'
                            ? 'danger'
                            : 'warn'
                      }
                    >
                      {PUBLIC_BOOKING_STATUS_LABELS[bk.status]}
                    </Badge>
                    {bk.voucher_code && <Badge tone="forest">Promo: {bk.voucher_code}</Badge>}
                  </div>
                  <p className="mt-1 font-medium text-ink">
                    {bk.service_name_snapshot} — {bk.pet_name} ({bk.species_label})
                  </p>
                  <p className="text-xs text-ink-soft">
                    {bk.customer_name} · <span className="font-mono">{bk.customer_phone}</span> ·
                    Jadwal diminta:{' '}
                    <span className="font-mono">{formatDateTime(bk.requested_start_at)}</span>
                  </p>
                  {bk.notes && <p className="mt-1 text-xs text-ink-mute">Catatan: {bk.notes}</p>}
                </div>

                {canManage && (bk.status === 'PENDING' || bk.status === 'CONFIRMED') && (
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {bk.status === 'PENDING' && (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          iconLeft={<X className="h-3.5 w-3.5" />}
                          loading={rejectMutation.isPending}
                          onClick={() => rejectMutation.mutate(bk.id)}
                        >
                          Tolak
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          iconLeft={<Check className="h-3.5 w-3.5" />}
                          loading={confirmMutation.isPending}
                          onClick={() => confirmMutation.mutate(bk.id)}
                        >
                          Konfirmasi
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      iconLeft={<CalendarPlus className="h-3.5 w-3.5" />}
                      loading={convertMutation.isPending}
                      onClick={() => convertMutation.mutate(bk.id)}
                    >
                      Konversi ke Jadwal
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <TablePagination
              currentPage={meta.currentPage}
              totalPages={meta.totalPages}
              totalItems={meta.totalItems}
              pageSize={meta.pageSize}
              pageSizeOptions={[5, 10, 20]}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
            />
          </div>
        </div>
      )}
    </Panel>
  );
}
