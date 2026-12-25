'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Home, LogOut, Plus, Scissors } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { BoardingCheckInDrawer } from './boarding-check-in-drawer';
import { BoardingDailyLogDrawer } from './boarding-daily-log-drawer';
import { BOARDING_STATUS_META } from './pet-services.constants';
import type {
  BoardingReservationItem,
  BoardingRoomItem,
  BoardingStayItem,
} from './pet-services.types';

export function BoardingPanel({
  orgId,
  orgSlug,
  branchId,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [logStayId, setLogStayId] = useState<string | null>(null);
  const [checkInTarget, setCheckInTarget] = useState<BoardingReservationItem | null>(null);

  const roomsQuery = useQuery({
    queryKey: ['boarding-rooms', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<BoardingRoomItem[]>('/boarding-rooms', { organizationId: orgId, branchId }))
        .data,
  });

  const resPagination = useServerPagination(6);
  const stayPagination = useServerPagination(6);

  const reservationsQuery = useQuery({
    queryKey: [
      'boarding-reservations',
      orgId,
      branchId,
      resPagination.page,
      resPagination.pageSize,
    ],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(resPagination.page),
        page_size: String(resPagination.pageSize),
      });
      return apiRequest<BoardingReservationItem[]>(`/boarding-reservations?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const staysQuery = useQuery({
    queryKey: ['boarding-stays', orgId, branchId, stayPagination.page, stayPagination.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        active_only: 'true',
        page: String(stayPagination.page),
        page_size: String(stayPagination.pageSize),
      });
      return apiRequest<BoardingStayItem[]>(`/boarding-stays?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const reservations = reservationsQuery.data?.data ?? [];
  const resMeta = resPagination.resolveMeta(reservationsQuery.data?.meta, reservations.length);
  const stays = staysQuery.data?.data ?? [];
  const stayMeta = stayPagination.resolveMeta(staysQuery.data?.meta, stays.length);

  const invalidateAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['boarding-rooms', orgId, branchId] }),
      qc.invalidateQueries({ queryKey: ['boarding-reservations', orgId, branchId] }),
      qc.invalidateQueries({ queryKey: ['boarding-stays', orgId, branchId] }),
    ]);
  };

  const confirmDepositMut = useMutation({
    mutationFn: async (res: BoardingReservationItem) => {
      const due = Math.max(
        0,
        Number(res.deposit?.deposit_amount ?? 0) - Number(res.deposit?.deposit_paid_amount ?? 0),
      );
      await apiRequest(`/boarding-reservations/${res.id}/confirm-deposit`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          amount_paid: (due > 0 ? due : Number(res.deposit?.deposit_amount ?? 1)).toFixed(4),
          payment_method: 'QRIS / Transfer',
        },
      });
    },
    onSuccess: async () => {
      toast.success('Pembayaran DP Pet Hotel dikonfirmasi lunas.');
      await invalidateAll();
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mengonfirmasi DP reservasi.')),
  });

  const checkOutMut = useMutation({
    mutationFn: async (stayId: string) => {
      await apiRequest(`/boarding-stays/${stayId}/check-out`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: async () => {
      toast.success('Check-out penitipan hewan berhasil dicatat.');
      await invalidateAll();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal melakukan check-out penitipan.')),
  });

  return (
    <div className="space-y-6">
      <Panel
        title="Kamar Penitipan Hewan"
        description="Pantau ketersediaan kamar penitipan secara langsung pada cabang ini."
        actions={
          canManage ? (
            <Link
              href={`/org/${orgSlug}/pet-services/rooms/new`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-paper shadow-xs transition-colors hover:bg-forest-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah Kamar
            </Link>
          ) : undefined
        }
      >
        {(roomsQuery.data ?? []).length === 0 ? (
          <EmptyState
            compact
            icon={<Scissors className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada kamar penitipan"
            description="Tambahkan daftar kamar agar Anda dapat menerima tamu penitipan hewan."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(roomsQuery.data ?? []).map((room) => (
              <div key={room.id} className="rounded-xl border border-line bg-paper/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Home className="h-4 w-4 text-forest-700" />
                    <span className="font-mono text-sm font-semibold text-ink">{room.code}</span>
                  </div>
                  <Badge tone={room.is_occupied ? 'ochre' : 'ok'}>
                    {room.is_occupied ? 'Terisi' : 'Kosong'}
                  </Badge>
                </div>
                <p className="mt-1.5 text-sm font-medium text-ink">{room.name}</p>
                <p className="text-xs text-ink-soft">
                  {formatEnumLabel(room.room_tier)} ·{' '}
                  {formatMoney(room.daily_rate, room.currency_code)}/hari
                </p>
                {room.active_pet_name && (
                  <p className="mt-2.5 rounded-lg bg-white px-2.5 py-1.5 text-xs text-ink ring-1 ring-line/70">
                    Tamu: <span className="font-semibold">{room.active_pet_name}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel
          title={`Reservasi Penitipan (${resMeta.totalItems})`}
          actions={
            canManage ? (
              <Link
                href={`/org/${orgSlug}/pet-services/reservations/new`}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Reservasi Baru
              </Link>
            ) : undefined
          }
        >
          {reservations.length === 0 ? (
            <EmptyState
              compact
              icon={<Scissors className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada reservasi"
              description="Reservasi penitipan yang dibuat akan muncul di daftar ini."
            />
          ) : (
            <div className="space-y-3">
              <div className="space-y-2.5">
                {reservations.map((res) => {
                  const meta = BOARDING_STATUS_META[res.status] ?? {
                    label: formatEnumLabel(res.status),
                    tone: 'neutral' as const,
                  };
                  return (
                    <div
                      key={res.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{res.pet_name}</span>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          {res.deposit?.require_deposit && (
                            <Badge tone={res.deposit.deposit_status === 'PAID' ? 'ok' : 'warn'}>
                              {res.deposit.deposit_status === 'PAID'
                                ? `DP Lunas (${formatMoney(res.deposit.deposit_paid_amount)})`
                                : `Menunggu DP ${formatMoney(res.deposit.deposit_amount)}`}
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-ink-soft">
                          {res.customer_name} ·{' '}
                          {new Date(res.planned_check_in).toLocaleDateString('id-ID')} –{' '}
                          {new Date(res.planned_check_out).toLocaleDateString('id-ID')}
                        </p>
                      </div>
                      {canManage && ['BOOKED', 'CONFIRMED'].includes(res.status) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {res.deposit?.require_deposit &&
                            res.deposit.deposit_status !== 'PAID' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                                loading={confirmDepositMut.isPending}
                                onClick={() => confirmDepositMut.mutate(res)}
                              >
                                Konfirmasi DP
                              </Button>
                            )}
                          <Button size="sm" onClick={() => setCheckInTarget(res)}>
                            Check-In
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <TablePagination
                  {...resMeta}
                  pageSizeOptions={[6, 12, 24]}
                  onPageChange={resPagination.setPage}
                  onPageSizeChange={resPagination.setPageSize}
                />
              </div>
            </div>
          )}
        </Panel>

        <Panel title={`Hewan Sedang Menginap (${stayMeta.totalItems})`}>
          {stays.length === 0 ? (
            <EmptyState
              compact
              icon={<Scissors className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada hewan menginap"
              description="Hewan yang sudah check-in akan tampil di sini bersama laporan hariannya."
            />
          ) : (
            <div className="space-y-3">
              <div className="space-y-2.5">
                {stays.map((stay) => (
                  <div key={stay.id} className="rounded-xl border border-line p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-ink">
                          {stay.pet_name}{' '}
                          <span className="font-mono text-xs text-ink-soft">
                            ({stay.room_code})
                          </span>
                        </p>
                        <p className="text-xs text-ink-soft">
                          Masuk: {new Date(stay.checked_in_at).toLocaleString('id-ID')} ·{' '}
                          {stay.daily_logs?.length ?? 0} laporan harian
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setLogStayId(stay.id)}
                          >
                            Catat Laporan
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            iconLeft={<LogOut className="h-3.5 w-3.5" />}
                            disabled={checkOutMut.isPending}
                            onClick={() => checkOutMut.mutate(stay.id)}
                          >
                            Check-Out
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <TablePagination
                  {...stayMeta}
                  pageSizeOptions={[6, 12, 24]}
                  onPageChange={stayPagination.setPage}
                  onPageSizeChange={stayPagination.setPageSize}
                />
              </div>
            </div>
          )}
        </Panel>
      </div>

      <BoardingCheckInDrawer
        target={checkInTarget}
        rooms={roomsQuery.data ?? []}
        orgId={orgId}
        branchId={branchId}
        onClose={() => setCheckInTarget(null)}
        onCheckedIn={invalidateAll}
      />
      <BoardingDailyLogDrawer
        stayId={logStayId}
        orgId={orgId}
        branchId={branchId}
        onClose={() => setLogStayId(null)}
        onSaved={invalidateAll}
      />
    </div>
  );
}
