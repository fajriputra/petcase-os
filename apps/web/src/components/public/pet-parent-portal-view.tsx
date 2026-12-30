'use client';

import { useMutation } from '@tanstack/react-query';
import { CalendarSearch, PackageSearch, Search } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { PortalAuthenticatedDashboard } from './portal-authenticated-dashboard';
import { PortalBookingTrackingCard } from './portal-booking-tracking-card';
import { PortalOrderTrackingCard } from './portal-order-tracking-card';
import type { PublicBookingItem, StorefrontOrder } from './public.types';
import { PublicNavbar } from './public-navbar';

export function PetParentPortalView() {
  const searchParams = useSearchParams();
  const initialOrderParam = (searchParams.get('order') ?? '').trim();
  const initialBookingParam = (searchParams.get('booking') ?? '').trim();
  const [orderCode, setOrderCode] = useState(initialOrderParam);
  const [bookingCode, setBookingCode] = useState(initialBookingParam);
  const [orderResult, setOrderResult] = useState<StorefrontOrder | null>(null);
  const [bookingResult, setBookingResult] = useState<PublicBookingItem | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const autoLookedUpOrder = useRef<string>('');
  const autoLookedUpBooking = useRef<string>('');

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

  const lookupOrderMutate = orderLookup.mutate;
  const lookupBookingMutate = bookingLookup.mutate;

  useEffect(() => {
    if (initialOrderParam && autoLookedUpOrder.current !== initialOrderParam) {
      autoLookedUpOrder.current = initialOrderParam;
      setOrderCode(initialOrderParam);
      lookupOrderMutate(initialOrderParam);
      window.setTimeout(() => {
        document
          .getElementById('portal-order-lookup')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 180);
    }
  }, [initialOrderParam, lookupOrderMutate]);

  useEffect(() => {
    if (initialBookingParam && autoLookedUpBooking.current !== initialBookingParam) {
      autoLookedUpBooking.current = initialBookingParam;
      setBookingCode(initialBookingParam);
      lookupBookingMutate(initialBookingParam);
    }
  }, [initialBookingParam, lookupBookingMutate]);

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

        <div id="portal-order-lookup" className="grid gap-6 lg:grid-cols-2">
          <Panel
            title="Lacak Pesanan & Pengiriman Kurir"
            description="Pantau status pengemasan, unggah bukti bayar QRIS Statis, nomor resi, dan riwayat paket Anda."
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
              <PortalOrderTrackingCard order={orderResult} onOrderUpdated={setOrderResult} />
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

            {bookingResult && <PortalBookingTrackingCard booking={bookingResult} />}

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
