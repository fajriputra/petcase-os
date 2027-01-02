'use client';

import {
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  PackageCheck,
  ReceiptText,
  Star,
  Truck,
} from 'lucide-react';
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
  PortalPosSaleItem,
} from './portal.types';

const REVIEWABLE_ORDER_STATUSES = new Set([
  'PAID',
  'PACKING',
  'READY_FOR_PICKUP',
  'SHIPPED',
  'COMPLETED',
]);

const REVIEWABLE_BOOKING_STATUSES = new Set(['CONFIRMED', 'CONVERTED']);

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

  const posSalesFeed = useServerInfiniteList<PortalPosSaleItem>({
    queryKey: ['portal', 'me', 'pos-sales'],
    enabled,
    pageSize: 8,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<PortalPosSaleItem[]>(
        `/portal/me/pos-sales?page=${page}&page_size=${pageSize}`,
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  return (
    <>
      <div className="space-y-4">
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
                  order.organization_slug &&
                    order.branch_code &&
                    REVIEWABLE_ORDER_STATUSES.has(order.status),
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
                      <Badge
                        tone={
                          order.status === 'CANCELLED'
                            ? 'danger'
                            : order.status === 'PENDING_PAYMENT'
                              ? 'warn'
                              : order.status === 'COMPLETED' || order.status === 'PAID'
                                ? 'forest'
                                : 'neutral'
                        }
                      >
                        {formatEnumLabel(order.status)}
                      </Badge>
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
                  bk.organization_slug &&
                    bk.branch_code &&
                    REVIEWABLE_BOOKING_STATUSES.has(bk.status),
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

        <Panel
          title={`Transaksi Langsung di Kasir Toko (POS) (${posSalesFeed.totalItems})`}
          description="Riwayat belanja dan layanan yang dibayar langsung di meja kasir cabang menggunakan nomor HP atau Kartu Member QR Anda."
        >
          {posSalesFeed.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : posSalesFeed.items.length === 0 ? (
            <EmptyState
              compact
              icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
              title="Belum ada riwayat transaksi kasir POS"
              description="Saat Anda berbelanja langsung di cabang dan menyebutkan nomor HP atau memindai Kartu Member QR, struk otomatis tersimpan di sini."
            />
          ) : (
            <div className="max-h-[34rem] space-y-3 overflow-y-auto pr-1">
              {posSalesFeed.items.map((sale) => {
                const canReview = Boolean(
                  sale.organization_slug && sale.branch_code && sale.status === 'COMPLETED',
                );
                const alreadyReviewed = Boolean(reviewedRefs[sale.sale_number]);
                const discountNum = Number(sale.discount_total ?? 0);
                return (
                  <div
                    key={sale.id}
                    className="rounded-xl border border-line bg-paper/40 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-sm font-semibold text-ink">
                          {sale.sale_number}
                        </p>
                        {sale.payment_methods.length > 0 && (
                          <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-ink-soft ring-1 ring-line">
                            {sale.payment_methods.map((m) => formatEnumLabel(m)).join(' + ')}
                          </span>
                        )}
                      </div>
                      <Badge
                        tone={
                          sale.status === 'COMPLETED'
                            ? 'ok'
                            : sale.status === 'VOIDED' || sale.status === 'REFUNDED'
                              ? 'danger'
                              : 'warn'
                        }
                      >
                        {formatEnumLabel(sale.status)}
                      </Badge>
                    </div>

                    <p className="mt-1 text-ink-soft">
                      {sale.organization_name}
                      {sale.branch_name ? ` · ${sale.branch_name}` : ''} ·{' '}
                      <strong className="text-ink">{formatIdr(sale.grand_total)}</strong>
                      {discountNum > 0 && (
                        <span className="ml-1.5 text-forest-700">
                          (Hemat {formatIdr(sale.discount_total)})
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-mute">
                      {formatDateTime(sale.completed_at ?? sale.created_at)}
                    </p>

                    {sale.items.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-line/70 pt-2 text-[11.5px] text-ink-soft">
                        {sale.items.slice(0, 5).map((line) => (
                          <li key={line.id} className="flex items-center justify-between gap-2">
                            <span className="truncate">
                              {Number(line.quantity)}× {line.description}
                            </span>
                            <span className="shrink-0 font-mono text-ink">
                              {formatIdr(line.line_total)}
                            </span>
                          </li>
                        ))}
                        {sale.items.length > 5 && (
                          <li className="text-[11px] text-ink-mute">
                            +{sale.items.length - 5} item lainnya
                          </li>
                        )}
                      </ul>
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
                                org_slug: sale.organization_slug,
                                branch_code: sale.branch_code!,
                                branch_name: sale.branch_name ?? sale.organization_name,
                                verified_source_type: 'POS_SALE',
                                source_reference: sale.sale_number,
                                subtitle: `Struk Kasir POS ${sale.sale_number} (${formatIdr(sale.grand_total)})`,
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
                hasNextPage={posSalesFeed.hasNextPage}
                isFetchingNextPage={posSalesFeed.isFetchingNextPage}
                onLoadMore={posSalesFeed.fetchNextPage}
                totalLoaded={posSalesFeed.items.length}
                totalItems={posSalesFeed.totalItems}
                endLabel="Seluruh transaksi kasir POS ditampilkan"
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
