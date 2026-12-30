'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  BedDouble,
  CalendarCheck2,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
  UserX,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/feedback';
import { Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel, formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { BoardingCheckInDrawer } from './boarding-check-in-drawer';
import { BoardingConfirmDepositDrawer } from './boarding-confirm-deposit-drawer';
import { BoardingReservationDrawer } from './boarding-reservation-drawer';
import { formatBoardingDateRange } from './boarding.utils';
import { BOARDING_STATUS_META } from './pet-services.constants';
import type {
  BoardingReservationItem,
  BoardingRoomItem,
  BoardingZoneItem,
} from './pet-services.types';

type CancelOrNoShowTarget = {
  reservation: BoardingReservationItem;
  nextStatus: 'CANCELLED' | 'NO_SHOW';
};

export function BoardingReservationsPanel({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingReservation, setEditingReservation] = useState<BoardingReservationItem | null>(
    null,
  );
  const [checkInTarget, setCheckInTarget] = useState<BoardingReservationItem | null>(null);
  const [confirmDepositTarget, setConfirmDepositTarget] = useState<BoardingReservationItem | null>(
    null,
  );
  const [statusActionTarget, setStatusActionTarget] = useState<CancelOrNoShowTarget | null>(null);
  const [deletingReservation, setDeletingReservation] = useState<BoardingReservationItem | null>(
    null,
  );
  const resPagination = useServerPagination(10, statusFilter);

  const zonesQuery = useQuery({
    queryKey: ['boarding-zones', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<BoardingZoneItem[]>('/boarding-zones', { organizationId: orgId, branchId }))
        .data,
  });

  const roomsQuery = useQuery({
    queryKey: ['boarding-rooms', orgId, branchId],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<BoardingRoomItem[]>('/boarding-rooms', { organizationId: orgId, branchId }))
        .data,
  });

  const reservationsQuery = useQuery({
    queryKey: [
      'boarding-reservations',
      orgId,
      branchId,
      statusFilter,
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
      if (statusFilter) qs.set('status', statusFilter);
      return apiRequest<BoardingReservationItem[]>(`/boarding-reservations?${qs.toString()}`, {
        organizationId: orgId,
        branchId,
      });
    },
  });

  const invalidateAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['boarding-zones', orgId, branchId] }),
      qc.invalidateQueries({ queryKey: ['boarding-rooms', orgId, branchId] }),
      qc.invalidateQueries({ queryKey: ['boarding-reservations', orgId, branchId] }),
      qc.invalidateQueries({ queryKey: ['boarding-stays', orgId, branchId] }),
    ]);
  };

  const statusTransitionMut = useMutation({
    mutationFn: async (target: CancelOrNoShowTarget) => {
      await apiRequest(`/boarding-reservations/${target.reservation.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          version: target.reservation.version,
          status: target.nextStatus,
        },
      });
    },
    onSuccess: async (_, target) => {
      toast.success(
        target.nextStatus === 'CANCELLED'
          ? 'Reservasi penitipan berhasil dibatalkan.'
          : 'Reservasi ditandai sebagai Tidak Hadir (No-Show).',
      );
      setStatusActionTarget(null);
      await invalidateAll();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal memperbarui status reservasi.'));
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (reservationId: string) => {
      await apiRequest(`/boarding-reservations/${reservationId}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: async () => {
      toast.success('Reservasi penitipan berhasil dihapus.');
      setDeletingReservation(null);
      await invalidateAll();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus reservasi penitipan.'));
    },
  });

  const roomStats = useMemo(() => {
    const active = (roomsQuery.data ?? []).filter((r) => r.is_active);
    const available = active.filter((r) => !r.is_occupied);
    return { total: active.length, available: available.length };
  }, [roomsQuery.data]);

  const reservations = reservationsQuery.data?.data ?? [];
  const resMeta = resPagination.resolveMeta(reservationsQuery.data?.meta, reservations.length);

  return (
    <div className="space-y-6">
      <Panel
        title={`Reservasi Penitipan (${resMeta.totalItems})`}
        description="Kelola pemesanan Pet Hotel, konfirmasi DP, ubah jadwal, serta proses check-in ke zona dan kamar."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                roomStats.available > 0
                  ? 'border-forest-200 bg-forest-50 text-forest-800'
                  : 'border-ochre-300 bg-ochre-50 text-ochre-800'
              }`}
            >
              <BedDouble className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {roomStats.available} dari {roomStats.total} kamar tersedia
              </span>
            </span>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-44"
              aria-label="Filter status reservasi penitipan"
            >
              <option value="">Semua status</option>
              {Object.entries(BOARDING_STATUS_META).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </Select>
            {canManage && (
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => {
                  setEditingReservation(null);
                  setDrawerOpen(true);
                }}
              >
                Reservasi Baru
              </Button>
            )}
          </div>
        }
      >
        {reservations.length === 0 ? (
          <EmptyState
            compact
            icon={<CalendarCheck2 className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada reservasi penitipan"
            description="Reservasi penitipan yang dibuat pada cabang ini akan tampil di sini."
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {reservations.map((res) => {
                const meta = BOARDING_STATUS_META[res.status] ?? {
                  label: formatEnumLabel(res.status),
                  tone: 'neutral' as const,
                };
                const isBookedOrConfirmed = ['BOOKED', 'CONFIRMED'].includes(res.status);
                const hasPaidDeposit =
                  Number(res.deposit?.deposit_paid_amount ?? res.deposit_paid_amount ?? 0) > 0;
                const canDelete = ['BOOKED', 'CONFIRMED', 'CANCELLED', 'NO_SHOW'].includes(
                  res.status,
                );

                return (
                  <div
                    key={res.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line bg-white p-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">{res.pet_name}</span>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        {res.deposit?.require_deposit && (
                          <Badge tone={res.deposit.deposit_status === 'PAID' ? 'ok' : 'warn'}>
                            {res.deposit.deposit_status === 'PAID'
                              ? `DP Lunas (${formatMoney(res.deposit.deposit_paid_amount)})`
                              : Number(res.deposit.deposit_paid_amount) > 0
                                ? `Menunggu Sisa DP ${formatMoney(String(Math.max(0, Number(res.deposit.deposit_amount) - Number(res.deposit.deposit_paid_amount))))}`
                                : `Menunggu DP ${formatMoney(res.deposit.deposit_amount)}`}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-ink-soft">
                        {res.customer_name} ·{' '}
                        {formatBoardingDateRange(res.planned_check_in, res.planned_check_out)}
                      </p>
                      {(res.feeding_instructions ||
                        res.medication_instructions ||
                        res.special_notes) && (
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-mute">
                          {res.feeding_instructions && (
                            <span>
                              <strong className="text-ink-soft">Makan:</strong>{' '}
                              {res.feeding_instructions}
                            </span>
                          )}
                          {res.medication_instructions && (
                            <span>
                              <strong className="text-ink-soft">Obat:</strong>{' '}
                              {res.medication_instructions}
                            </span>
                          )}
                          {res.special_notes && (
                            <span>
                              <strong className="text-ink-soft">Catatan:</strong>{' '}
                              {res.special_notes}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {canManage && (isBookedOrConfirmed || canDelete) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isBookedOrConfirmed &&
                          res.deposit?.require_deposit &&
                          res.deposit.deposit_status !== 'PAID' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              iconLeft={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                              onClick={() => setConfirmDepositTarget(res)}
                            >
                              Konfirmasi DP
                            </Button>
                          )}
                        {isBookedOrConfirmed && (
                          <Button type="button" size="sm" onClick={() => setCheckInTarget(res)}>
                            Check-In
                          </Button>
                        )}
                        {isBookedOrConfirmed && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => {
                              setEditingReservation(res);
                              setDrawerOpen(true);
                            }}
                          >
                            Ubah
                          </Button>
                        )}
                        {isBookedOrConfirmed && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              iconLeft={<Ban className="h-3.5 w-3.5" aria-hidden="true" />}
                              onClick={() =>
                                setStatusActionTarget({
                                  reservation: res,
                                  nextStatus: 'CANCELLED',
                                })
                              }
                            >
                              Batal
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              iconLeft={<UserX className="h-3.5 w-3.5" aria-hidden="true" />}
                              onClick={() =>
                                setStatusActionTarget({
                                  reservation: res,
                                  nextStatus: 'NO_SHOW',
                                })
                              }
                            >
                              No-Show
                            </Button>
                          </>
                        )}
                        {canDelete && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={hasPaidDeposit}
                            title={
                              hasPaidDeposit
                                ? 'Reservasi yang sudah memiliki pembayaran DP tidak dapat dihapus; gunakan pembatalan reservasi.'
                                : undefined
                            }
                            className="text-danger-700 hover:bg-danger-50 hover:text-danger-800"
                            iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => setDeletingReservation(res)}
                          >
                            Hapus
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...resMeta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={resPagination.setPage}
                onPageSizeChange={resPagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <BoardingReservationDrawer
        open={drawerOpen}
        reservation={editingReservation}
        availableRoomsCount={roomStats.available}
        totalRoomsCount={roomStats.total}
        orgId={orgId}
        branchId={branchId}
        onClose={() => {
          setDrawerOpen(false);
          setEditingReservation(null);
        }}
      />

      <BoardingCheckInDrawer
        target={checkInTarget}
        zones={zonesQuery.data ?? []}
        rooms={roomsQuery.data ?? []}
        orgId={orgId}
        branchId={branchId}
        onClose={() => setCheckInTarget(null)}
        onCheckedIn={invalidateAll}
      />

      <BoardingConfirmDepositDrawer
        reservation={confirmDepositTarget}
        orgId={orgId}
        branchId={branchId}
        onClose={() => setConfirmDepositTarget(null)}
        onConfirmed={invalidateAll}
      />

      <ConfirmDialog
        open={Boolean(statusActionTarget)}
        tone="danger"
        title={
          statusActionTarget?.nextStatus === 'CANCELLED'
            ? 'Batalkan reservasi penitipan?'
            : 'Tandai reservasi sebagai Tidak Hadir?'
        }
        description={
          statusActionTarget?.nextStatus === 'CANCELLED' ? (
            <>
              Reservasi penitipan untuk <strong>{statusActionTarget.reservation.pet_name}</strong>{' '}
              ({statusActionTarget.reservation.customer_name}) akan dibatalkan dan tidak dapat
              diubah kembali.
            </>
          ) : (
            <>
              Reservasi untuk <strong>{statusActionTarget?.reservation.pet_name}</strong> akan
              ditandai sebagai <strong>Tidak Hadir (No-Show)</strong>.
            </>
          )
        }
        confirmLabel={
          statusActionTarget?.nextStatus === 'CANCELLED'
            ? 'Ya, batalkan reservasi'
            : 'Ya, tandai Tidak Hadir'
        }
        loading={statusTransitionMut.isPending}
        onCancel={() => {
          if (!statusTransitionMut.isPending) setStatusActionTarget(null);
        }}
        onConfirm={() => {
          if (statusActionTarget) statusTransitionMut.mutate(statusActionTarget);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingReservation)}
        tone="danger"
        title="Hapus reservasi penitipan ini?"
        description={
          <>
            Reservasi penitipan untuk <strong>{deletingReservation?.pet_name}</strong> (
            {deletingReservation?.customer_name}) beserta catatan uang mukanya akan dihapus
            permanen. Tindakan ini tidak dapat dibatalkan.
          </>
        }
        confirmLabel="Ya, hapus reservasi"
        loading={deleteMut.isPending}
        onCancel={() => {
          if (!deleteMut.isPending) setDeletingReservation(null);
        }}
        onConfirm={() => {
          if (deletingReservation) deleteMut.mutate(deletingReservation.id);
        }}
      />
    </div>
  );
}
