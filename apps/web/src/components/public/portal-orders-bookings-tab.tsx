'use client';

import { CalendarClock, CalendarPlus, CheckCircle2, PackageCheck, Star, Truck } from 'lucide-react';
import { useState } from 'react';
import { InfiniteScrollSentinel } from '@/components/shared/infinite-scroll-sentinel';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerInfiniteList } from '@/hooks/use-server-infinite-list';
import { apiRequest } from '@/lib/api-client';
import { buildGoogleCalendarUrl } from '@/lib/calendar-links';
import { formatDateTime, formatEnumLabel, formatIdr } from '@/lib/format';
import { PortalReviewModal, type PortalReviewTarget } from './portal-review-modal';
import type {
  PortalBookingItem,
  PortalOrderItem,
  PortalOrdersBookingsTabProps,
} from './portal.types';

export function PortalOrdersBookingsTab({ enabled }: PortalOrdersBookingsTabProps) {
  const [reviewTarget, setReviewTarget] = useState<PortalReviewTarget | null>(null);
  const [reviewedRefs, setReviewedRefs] = useState<Record<string, true>>({});

  const ordersFeed = useServerInfiniteList<PortalOrderItem>({
    queryKey: ['portal', 'me', 'orders'],
    enabled,
    pageSize: 8,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<PortalOrderItem[]>(
        `/portal/me/orders?page=${page}&page_size=${pageSize}`,
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const bookingsFeed = useServerInfiniteList<PortalBookingItem>({
    queryKey: ['portal', 'me', 'bookings'],
    enabled,
    pageSize: 8,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<PortalBookingItem[]>(
        `/portal/me/bookings?page=${page}&page_size=${pageSize}`,
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title={`Pesanan Toko Online (${ordersFeed.totalItems})`}
          description="Riwayat belanja produk, nomor resi kurir, status pengiriman, dan ulasan terverifikasi."
        >
          {ordersFeed.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : ordersFeed.items.length === 0 ? (
            <EmptyState
              compact
              icon={<PackageCheck className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada pesanan toko online"
              description="Pesanan yang Anda buat memakai nomor HP atau email terdaftar akan tampil di sini."
            />
          ) : (
            <div className="max-h-[34rem] space-y-3 overflow-y-auto pr-1">
              {ordersFeed.items.map((order) => {
                const canReview = Boolean(
                  order.organization_slug && order.branch_code && order.status !== 'CANCELLED',
                );
                const alreadyReviewed = Boolean(reviewedRefs[order.order_number]);
                return (
                  <div
                    key={order.id}
                    className="rounded-xl border border-line bg-paper/40 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-sm font-semibold text-ink">
                        {order.order_number}
                      </p>
                      <Badge tone="forest">{formatEnumLabel(order.status)}</Badge>
                    </div>
                    <p className="mt-1 text-ink-soft">
                      {order.organization_name}
                      {order.branch_name ? ` · ${order.branch_name}` : ''} ·{' '}
                      <strong className="text-ink">{formatIdr(order.total_amount)}</strong>
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-ink-mute">
                      <span className="inline-flex items-center gap-1">
                        <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatEnumLabel(order.courier_provider)} (
                        {formatEnumLabel(order.delivery_method)})
                      </span>
                      {order.tracking_number && (
                        <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-forest-800">
                          Resi: {order.tracking_number}
                        </span>
                      )}
                    </div>
                    {order.tracking_events.length > 0 && (
                      <p className="mt-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] text-ink-soft">
                        Update terakhir: {order.tracking_events[0]?.description} (
                        {formatDateTime(order.tracking_events[0]?.occurred_at ?? order.created_at)})
                      </p>
                    )}
                    {canReview && (
                      <div className="mt-2.5 flex justify-end border-t border-line/70 pt-2.5">
                        {alreadyReviewed ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-forest-700">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Ulasan terkirim
                          </span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            iconLeft={<Star className="h-3.5 w-3.5 text-warn-500" />}
                            onClick={() =>
                              setReviewTarget({
                                org_slug: order.organization_slug!,
                                branch_code: order.branch_code!,
                                branch_name: order.branch_name ?? order.organization_name,
                                verified_source_type: 'ONLINE_ORDER',
                                source_reference: order.order_number,
                                subtitle: `Pesanan ${order.order_number} · ${order.organization_name}`,
                              })
                            }
                          >
                            Beri Ulasan ★
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              <InfiniteScrollSentinel
                hasNextPage={ordersFeed.hasNextPage}
                isFetchingNextPage={ordersFeed.isFetchingNextPage}
                onLoadMore={ordersFeed.fetchNextPage}
                totalLoaded={ordersFeed.items.length}
                totalItems={ordersFeed.totalItems}
                endLabel="Seluruh riwayat pesanan ditampilkan"
              />
            </div>
          )}
        </Panel>

        <Panel
          title={`Booking Online Saya (${bookingsFeed.totalItems})`}
          description="Status konfirmasi booking grooming, pet hotel, dan janji temu klinik."
        >
          {bookingsFeed.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : bookingsFeed.items.length === 0 ? (
            <EmptyState
              compact
              icon={<CalendarClock className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada booking online"
              description="Booking layanan yang Anda ajukan di halaman direktori akan tampil otomatis di sini."
            />
          ) : (
            <div className="max-h-[34rem] space-y-3 overflow-y-auto pr-1">
              {bookingsFeed.items.map((bk) => {
                const canReview = Boolean(
                  bk.organization_slug && bk.branch_code && bk.status !== 'REJECTED',
                );
                const alreadyReviewed = Boolean(reviewedRefs[bk.booking_code]);
                return (
                  <div
                    key={bk.id}
                    className="rounded-xl border border-line bg-paper/40 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-sm font-semibold text-ink">{bk.booking_code}</p>
                      <Badge
                        tone={
                          bk.status === 'CONFIRMED' || bk.status === 'CONVERTED'
                            ? 'ok'
                            : bk.status === 'REJECTED'
                              ? 'danger'
                              : 'warn'
                        }
                      >
                        {formatEnumLabel(bk.status)}
                      </Badge>
                    </div>
                    <p className="mt-1 font-medium text-ink">
                      {bk.service_name_snapshot} · {bk.pet_name}
                    </p>
                    <p className="mt-0.5 text-ink-soft">
                      {bk.organization_name}
                      {bk.branch_name ? ` · ${bk.branch_name}` : ''} ·{' '}
                      {formatDateTime(bk.requested_start_at)}
                    </p>
                    {bk.rejection_reason && (
                      <p className="mt-1.5 text-danger-700">Catatan: {bk.rejection_reason}</p>
                    )}
                    {(bk.status !== 'REJECTED' || canReview) && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                        {bk.status !== 'REJECTED' ? (
                          <a
                            href={buildGoogleCalendarUrl({
                              title: `${bk.service_name_snapshot}: ${bk.pet_name} (${bk.branch_name ?? bk.organization_name})`,
                              startsAt: bk.requested_start_at,
                              location: [bk.branch_name, bk.organization_name]
                                .filter(Boolean)
                                .join(' — '),
                              details: `Kode Booking: ${bk.booking_code} · Layanan: ${bk.service_name_snapshot} untuk ${bk.pet_name}`,
                            })}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-forest-300 bg-white px-2.5 text-[11px] font-medium text-forest-800 hover:bg-forest-50"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>+ Google Calendar</span>
                          </a>
                        ) : (
                          <span />
                        )}
                        {canReview &&
                          (alreadyReviewed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-forest-700">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Ulasan terkirim
                            </span>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              iconLeft={<Star className="h-3.5 w-3.5 text-warn-500" />}
                              onClick={() =>
                                setReviewTarget({
                                  org_slug: bk.organization_slug!,
                                  branch_code: bk.branch_code!,
                                  branch_name: bk.branch_name ?? bk.organization_name,
                                  verified_source_type: 'ONLINE_BOOKING',
                                  source_reference: bk.booking_code,
                                  subtitle: `Booking ${bk.service_name_snapshot} (${bk.pet_name})`,
                                })
                              }
                            >
                              Beri Ulasan ★
                            </Button>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}
              <InfiniteScrollSentinel
                hasNextPage={bookingsFeed.hasNextPage}
                isFetchingNextPage={bookingsFeed.isFetchingNextPage}
                onLoadMore={bookingsFeed.fetchNextPage}
                totalLoaded={bookingsFeed.items.length}
                totalItems={bookingsFeed.totalItems}
                endLabel="Seluruh riwayat booking ditampilkan"
              />
            </div>
          )}
        </Panel>
      </div>

      <PortalReviewModal
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onSubmitted={(ref) => setReviewedRefs((prev) => ({ ...prev, [ref]: true }))}
      />
    </>
  );
}
