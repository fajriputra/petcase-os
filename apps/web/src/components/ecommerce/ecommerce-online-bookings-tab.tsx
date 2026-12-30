'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarCheck2,
  CalendarPlus,
  Check,
  CheckCircle2,
  ExternalLink,
  QrCode,
  Scissors,
  Search,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { PUBLIC_BOOKING_STATUS_LABELS } from '@/components/public/public.constants';
import type { PublicBookingItem } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatMoney } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import type { ConvertBookingResultResponse } from './ecommerce.types';

const DEFAULT_BOOKING_REJECT_REASON = 'Slot jadwal penuh, silakan pilih waktu lain.';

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
  const [pendingVerifyDp, setPendingVerifyDp] = useState<PublicBookingItem | null>(null);
  const [pendingReject, setPendingReject] = useState<PublicBookingItem | null>(null);
  const [rejectReason, setRejectReason] = useState(DEFAULT_BOOKING_REJECT_REASON);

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

  const invalidateBookings = () => {
    void queryClient.invalidateQueries({
      queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-bookings'),
    });
  };

  const confirmMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/ecommerce/online-bookings/${id}/confirm`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Permintaan booking online dikonfirmasi.');
      invalidateBookings();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengonfirmasi booking.')),
  });

  const rejectMutation = useMutation({
    mutationFn: (params: { id: string; reason: string }) =>
      apiRequest(`/ecommerce/online-bookings/${params.id}/reject`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { reason: params.reason.trim() || DEFAULT_BOOKING_REJECT_REASON },
      }),
    onSuccess: () => {
      setPendingReject(null);
      setRejectReason(DEFAULT_BOOKING_REJECT_REASON);
      toast.info('Permintaan booking online ditolak.');
      invalidateBookings();
    },
    onError: (err) => {
      setPendingReject(null);
      toast.error(describeApiError(err, 'Gagal menolak booking.'));
    },
  });

  const verifyDepositMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<PublicBookingItem>(`/ecommerce/online-bookings/${id}/verify-deposit`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {},
      }),
    onSuccess: (res) => {
      setPendingVerifyDp(null);
      toast.success(
        `DP booking ${res.data.booking_code} terverifikasi lunas dan jadwal dikonfirmasi!`,
      );
      invalidateBookings();
    },
    onError: (err) => {
      setPendingVerifyDp(null);
      toast.error(describeApiError(err, 'Gagal memverifikasi pembayaran DP.'));
    },
  });

  const convertMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<ConvertBookingResultResponse>(`/ecommerce/online-bookings/${id}/convert`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {},
      }),
    onSuccess: (res) => {
      if (res.data.converted_target === 'GROOMING') {
        toast.success('Booking berhasil dikonversi ke Antrean Grooming!');
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(orgId, branchId ?? null, 'grooming'),
        });
      } else {
        toast.success('Booking berhasil dikonversi menjadi Janji Temu di kalender operasional!');
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(orgId, branchId ?? null, 'appointments'),
        });
      }
      invalidateBookings();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengonversi booking ke jadwal.')),
  });

  const items = query.data?.data ?? [];
  const meta = pagination.resolveMeta(query.data?.meta, items.length);

  if (query.isLoading && items.length === 0) return <Skeleton className="h-56 w-full" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  return (
    <>
      <Panel
        title={`Permintaan Booking Online Masuk (${meta.totalItems})`}
        description="Konfirmasi permintaan jadwal, verifikasi bukti DP QRIS bila cabang mengaktifkan mode DP, lalu konversi otomatis ke Antrean Grooming atau Janji Temu."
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
              {items.map((bk) => {
                const dpStatus = bk.deposit_status ?? 'NOT_REQUIRED';
                const priceNum = Number(bk.service_price_snapshot ?? 0);
                const discountNum = Number(bk.discount_amount ?? 0);
                const dpRequiredNum = Number(bk.deposit_required_amount ?? 0);
                const dpPaidNum = Number(bk.deposit_paid_amount ?? 0);
                const proofUrl = bk.deposit_payment_proof_url
                  ? resolveApiMediaUrl(bk.deposit_payment_proof_url)
                  : null;
                const isActive = bk.status === 'PENDING' || bk.status === 'CONFIRMED';
                const blockedByUnverifiedDp = dpStatus === 'PENDING';

                return (
                  <div
                    key={bk.id}
                    className="space-y-3 rounded-xl border border-line bg-white p-4 shadow-2xs"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-ink">
                            {bk.booking_code}
                          </span>
                          <Badge
                            tone={
                              bk.status === 'CONFIRMED' || bk.status === 'CONVERTED'
                                ? 'ok'
                                : bk.status === 'REJECTED'
                                  ? 'danger'
                                  : 'warn'
                            }
                          >
                            {PUBLIC_BOOKING_STATUS_LABELS[bk.status]}
                          </Badge>

                          {bk.status === 'CONVERTED' && (
                            <Badge tone="forest">
                              {bk.converted_grooming_booking_id ? (
                                <>
                                  <Scissors className="mr-1 h-3 w-3" aria-hidden="true" />
                                  Masuk Antrean Grooming
                                </>
                              ) : (
                                <>
                                  <CalendarCheck2 className="mr-1 h-3 w-3" aria-hidden="true" />
                                  Masuk Janji Temu
                                </>
                              )}
                            </Badge>
                          )}

                          {dpStatus === 'PENDING' && (
                            <Badge tone="warn">
                              <QrCode className="mr-1 h-3 w-3" aria-hidden="true" />
                              Menunggu DP {formatMoney(String(dpRequiredNum))}
                            </Badge>
                          )}
                          {dpStatus === 'PAID' && (
                            <Badge tone="ok">
                              <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
                              DP Lunas {formatMoney(String(dpPaidNum || dpRequiredNum))}
                            </Badge>
                          )}
                          {dpStatus === 'NOT_REQUIRED' && (
                            <Badge tone="neutral">Bayar di Klinik</Badge>
                          )}

                          {bk.voucher_code && (
                            <Badge tone="forest">
                              Promo: {bk.voucher_code}
                              {discountNum > 0 ? ` (-${formatMoney(String(discountNum))})` : ''}
                            </Badge>
                          )}
                        </div>

                        <p className="mt-1.5 font-medium text-ink">
                          {bk.service_name_snapshot} — {bk.pet_name} ({bk.species_label})
                          {priceNum > 0 && (
                            <span className="ml-2 font-mono text-xs font-semibold text-forest-800">
                              {formatMoney(String(Math.max(0, priceNum - discountNum)))}
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-soft">
                          {bk.customer_name} ·{' '}
                          <span className="font-mono">{bk.customer_phone}</span> · Jadwal diminta:{' '}
                          <span className="font-mono">{formatDateTime(bk.requested_start_at)}</span>
                        </p>
                        {bk.notes && (
                          <p className="mt-1 text-xs text-ink-mute">Catatan: {bk.notes}</p>
                        )}
                      </div>

                      {canManage && isActive && (
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {bk.status === 'PENDING' && (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                iconLeft={<X className="h-3.5 w-3.5" />}
                                loading={rejectMutation.isPending}
                                onClick={() => {
                                  setRejectReason(DEFAULT_BOOKING_REJECT_REASON);
                                  setPendingReject(bk);
                                }}
                              >
                                Tolak
                              </Button>
                              {dpStatus !== 'PENDING' && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  iconLeft={<Check className="h-3.5 w-3.5" />}
                                  loading={confirmMutation.isPending}
                                  onClick={() => confirmMutation.mutate(bk.id)}
                                >
                                  Konfirmasi
                                </Button>
                              )}
                            </>
                          )}

                          {dpStatus === 'PENDING' && (
                            <Button
                              size="sm"
                              variant="primary"
                              iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                              loading={verifyDepositMutation.isPending}
                              onClick={() => setPendingVerifyDp(bk)}
                            >
                              Verifikasi DP Lunas
                            </Button>
                          )}

                          <span
                            title={
                              blockedByUnverifiedDp
                                ? 'Verifikasi pembayaran DP terlebih dahulu sebelum mengonversi booking ke jadwal.'
                                : 'Konversi otomatis ke Antrean Grooming (layanan grooming) atau Janji Temu Klinik'
                            }
                          >
                            <Button
                              size="sm"
                              variant={blockedByUnverifiedDp ? 'secondary' : 'primary'}
                              disabled={blockedByUnverifiedDp}
                              iconLeft={<CalendarPlus className="h-3.5 w-3.5" />}
                              loading={convertMutation.isPending}
                              onClick={() => convertMutation.mutate(bk.id)}
                            >
                              Konversi ke Jadwal
                            </Button>
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Panel Pratinjau Bukti Pembayaran DP QRIS */}
                    {proofUrl && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-forest-200 bg-forest-50/45 p-3">
                        <div className="flex items-center gap-3">
                          <a
                            href={proofUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-line bg-white"
                          >
                            <img
                              src={proofUrl}
                              alt={`Bukti DP ${bk.booking_code}`}
                              className="h-full w-full object-cover"
                            />
                          </a>
                          <div className="text-xs">
                            <p className="font-semibold text-forest-900">
                              {dpStatus === 'PAID'
                                ? 'Bukti DP QRIS Terverifikasi Lunas'
                                : 'Bukti Transfer DP QRIS Diunggah Pelanggan'}
                            </p>
                            {bk.deposit_sender_note && (
                              <p className="text-ink-soft">Catatan: {bk.deposit_sender_note}</p>
                            )}
                            {bk.deposit_verified_at && (
                              <p className="text-[11px] text-ink-mute">
                                Diverifikasi {formatDateTime(bk.deposit_verified_at)}
                              </p>
                            )}
                            <a
                              href={proofUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-forest-700 hover:underline"
                            >
                              <span>Buka bukti bayar</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          </div>
                        </div>
                      </div>
                    )}

                    {canManage && isActive && blockedByUnverifiedDp && !proofUrl && (
                      <p className="text-[11px] text-warn-700">
                        Pelanggan belum mengunggah bukti transfer DP sebesar{' '}
                        <strong className="font-mono">{formatMoney(String(dpRequiredNum))}</strong>.
                        Tombol <strong>Konversi ke Jadwal</strong> aktif setelah DP diverifikasi
                        lunas.
                      </p>
                    )}
                  </div>
                );
              })}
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

      <ConfirmDialog
        open={Boolean(pendingVerifyDp)}
        tone="primary"
        title="Verifikasi DP booking telah lunas?"
        description={
          pendingVerifyDp ? (
            <>
              Pastikan mutasi masuk sebesar{' '}
              <strong className="font-mono">
                {formatMoney(pendingVerifyDp.deposit_required_amount ?? '0')}
              </strong>{' '}
              untuk booking <strong className="font-mono">{pendingVerifyDp.booking_code}</strong> (
              {pendingVerifyDp.customer_name}) sudah diterima di rekening QRIS cabang. Booking akan
              otomatis berstatus Dikonfirmasi dan siap dikonversi ke jadwal.
            </>
          ) : (
            ''
          )
        }
        confirmLabel="Ya, verifikasi DP lunas"
        loading={verifyDepositMutation.isPending}
        onCancel={() => setPendingVerifyDp(null)}
        onConfirm={() => {
          if (pendingVerifyDp) verifyDepositMutation.mutate(pendingVerifyDp.id);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingReject)}
        tone="danger"
        title="Tolak permintaan booking ini?"
        description={
          pendingReject ? (
            <div className="space-y-3 text-left">
              <p>
                Booking <strong className="font-mono">{pendingReject.booking_code}</strong> dari{' '}
                <strong>{pendingReject.customer_name}</strong> akan ditolak dan pelanggan menerima
                notifikasi otomatis.
              </p>
              <Field label="Alasan penolakan untuk pelanggan" htmlFor="booking-reject-reason">
                <Textarea
                  id="booking-reject-reason"
                  rows={3}
                  value={rejectReason}
                  placeholder={DEFAULT_BOOKING_REJECT_REASON}
                  onChange={(e) => setRejectReason(e.target.value)}
                />
              </Field>
            </div>
          ) : (
            ''
          )
        }
        confirmLabel="Ya, tolak booking"
        loading={rejectMutation.isPending}
        onCancel={() => {
          setPendingReject(null);
          setRejectReason(DEFAULT_BOOKING_REJECT_REASON);
        }}
        onConfirm={() => {
          if (pendingReject) {
            rejectMutation.mutate({
              id: pendingReject.id,
              reason: rejectReason.trim() || DEFAULT_BOOKING_REJECT_REASON,
            });
          }
        }}
      />
    </>
  );
}
