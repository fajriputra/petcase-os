'use client';

import { useMutation } from '@tanstack/react-query';
import { CalendarSearch, PackageSearch, Search, Truck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatMoney } from '@/lib/format';
import {
  COURIER_LABELS,
  PUBLIC_BOOKING_STATUS_LABELS,
  STOREFRONT_ORDER_STATUS_LABELS,
} from './public.constants';
import type { PublicBookingItem, StorefrontOrder } from './public.types';
import { PortalAuthenticatedDashboard } from './portal-authenticated-dashboard';
import { PublicNavbar } from './public-navbar';

export function PetParentPortalView() {
  const [orderCode, setOrderCode] = useState('');
  const [bookingCode, setBookingCode] = useState('');
  const [orderResult, setOrderResult] = useState<StorefrontOrder | null>(null);
  const [bookingResult, setBookingResult] = useState<PublicBookingItem | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const orderLookup = useMutation({
    mutationFn: (code: string) =>
      apiRequest<StorefrontOrder>(`/public/storefront/orders/${encodeURIComponent(code.trim())}`),
    onSuccess: (res) => {
      setOrderError(null);
      setOrderResult(res.data);
    },
    onError: (err) => {
      setOrderResult(null);
      setOrderError(describeApiError(err, 'Nomor pesanan tidak ditemukan.'));
    },
  });

  const bookingLookup = useMutation({
    mutationFn: (code: string) =>
      apiRequest<PublicBookingItem>(`/public/bookings/${encodeURIComponent(code.trim())}`),
    onSuccess: (res) => {
      setBookingError(null);
      setBookingResult(res.data);
    },
    onError: (err) => {
      setBookingResult(null);
      setBookingError(describeApiError(err, 'Kode booking tidak ditemukan.'));
    },
  });

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <PortalAuthenticatedDashboard />
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
            Portal Pelanggan & Pemilik Hewan
          </p>
          <h1 className="mt-1.5 font-display text-3xl tracking-tight text-ink">
            Lacak Pesanan Toko & Status Booking Online
          </h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            Masukkan kode pesanan (`ORD-...`) atau kode booking (`BKG-...`) untuk memantau progres
            secara real-time.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel
            title="Lacak Pesanan & Pengiriman Kurir"
            description="Pantau status pengemasan, nomor resi, dan riwayat perjalanan paket Anda."
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (orderCode.trim()) orderLookup.mutate(orderCode);
              }}
              className="flex gap-2"
            >
              <Input
                value={orderCode}
                onChange={(e) => setOrderCode(e.target.value)}
                placeholder="Masukkan nomor pesanan (contoh: ORD-261220-AB12CD)"
              />
              <Button
                type="submit"
                loading={orderLookup.isPending}
                iconLeft={<PackageSearch className="h-4 w-4" />}
              >
                Lacak
              </Button>
            </form>

            {orderError && (
              <div className="mt-4">
                <Alert>{orderError}</Alert>
              </div>
            )}

            {orderResult && (
              <div className="mt-5 space-y-4 rounded-xl border border-line bg-paper/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-sm font-semibold text-ink">
                      {orderResult.order_number}
                    </p>
                    <p className="text-xs text-ink-soft">
                      {orderResult.customer_name} · {COURIER_LABELS[orderResult.courier_provider]}
                    </p>
                  </div>
                  <Badge tone="forest">{STOREFRONT_ORDER_STATUS_LABELS[orderResult.status]}</Badge>
                </div>

                <div className="flex flex-wrap justify-between gap-2 border-y border-line py-2.5 text-xs">
                  <span className="text-ink-mute">
                    No. Resi:{' '}
                    <strong className="font-mono text-ink">
                      {orderResult.tracking_number ?? 'Belum diterbitkan'}
                    </strong>
                  </span>
                  <span className="font-mono font-semibold text-ink">
                    Total {formatMoney(orderResult.total_amount)}
                  </span>
                </div>

                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <Truck className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                    Riwayat Pengiriman
                  </p>
                  <ol className="space-y-2 border-l-2 border-forest-200 pl-3 text-xs">
                    {orderResult.tracking_events.map((ev) => (
                      <li key={ev.id}>
                        <p className="font-medium text-ink">{ev.description}</p>
                        <p className="text-ink-mute">
                          {formatDateTime(ev.occurred_at)}
                          {ev.location_note ? ` · ${ev.location_note}` : ''}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            )}
          </Panel>

          <Panel
            title="Cek Status Booking Online"
            description="Lihat konfirmasi jadwal kunjungan dokter hewan atau grooming Anda."
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (bookingCode.trim()) bookingLookup.mutate(bookingCode);
              }}
              className="flex gap-2"
            >
              <Input
                value={bookingCode}
                onChange={(e) => setBookingCode(e.target.value)}
                placeholder="Masukkan kode booking (contoh: BKG-261220-EF34GH)"
              />
              <Button
                type="submit"
                loading={bookingLookup.isPending}
                iconLeft={<CalendarSearch className="h-4 w-4" />}
              >
                Periksa
              </Button>
            </form>

            {bookingError && (
              <div className="mt-4">
                <Alert>{bookingError}</Alert>
              </div>
            )}

            {bookingResult && (
              <div className="mt-5 space-y-3 rounded-xl border border-line bg-paper/40 p-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-ink">
                    {bookingResult.booking_code}
                  </span>
                  <Badge
                    tone={
                      bookingResult.status === 'CONFIRMED'
                        ? 'ok'
                        : bookingResult.status === 'REJECTED'
                          ? 'danger'
                          : 'warn'
                    }
                  >
                    {PUBLIC_BOOKING_STATUS_LABELS[bookingResult.status]}
                  </Badge>
                </div>
                <dl className="grid gap-1.5 text-xs text-ink-soft">
                  <div>
                    <dt className="inline text-ink-mute">Layanan: </dt>
                    <dd className="inline font-medium text-ink">
                      {bookingResult.service_name_snapshot}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-ink-mute">Hewan: </dt>
                    <dd className="inline font-medium text-ink">
                      {bookingResult.pet_name} ({bookingResult.species_label})
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-ink-mute">Jadwal diminta: </dt>
                    <dd className="inline font-mono text-ink">
                      {formatDateTime(bookingResult.requested_start_at)}
                    </dd>
                  </div>
                  {bookingResult.rejection_reason && (
                    <div className="text-danger-600">
                      <dt className="inline font-medium">Alasan penolakan: </dt>
                      <dd className="inline">{bookingResult.rejection_reason}</dd>
                    </div>
                  )}
                </dl>
              </div>
            )}

            <div className="mt-5 rounded-xl border border-dashed border-line-strong bg-paper/40 p-4 text-xs text-ink-soft">
              <p className="flex items-center gap-1.5 font-medium text-ink">
                <Search className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                Ingin mengelola privasi data akun (UU PDP)?
              </p>
              <p className="mt-1">
                Anda dapat mengajukan permintaan penghapusan akun mandiri melalui halaman{' '}
                <a href="/account-deletion" className="font-medium text-forest-700 underline">
                  Penghapusan Akun Mandiri
                </a>
                .
              </p>
            </div>
          </Panel>
        </div>
      </main>
    </div>
  );
}
