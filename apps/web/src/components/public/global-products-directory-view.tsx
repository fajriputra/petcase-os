'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  LocateFixed,
  LocateOff,
  MapPin,
  QrCode,
  Search,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { HomeFooter } from '@/components/home/home-footer';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge } from '@/components/ui/panel';
import type { SelectOption } from '@/components/ui/select.types';
import { useAutoGpsLocation } from '@/hooks/use-auto-gps';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest } from '@/lib/api-client';
import { formatEnumLabel, formatIdr } from '@/lib/format';
import { usePublicPreferencesStore } from '@/stores/public-preferences.store';
import { PUBLIC_RADIUS_OPTIONS } from './public.constants';
import type { PublicGlobalProductItem } from './public.types';
import { PublicNavbar } from './public-navbar';

const PRODUCT_PAGE_SIZE_OPTIONS: readonly SelectOption[] = [
  { value: '6', label: '6 / halaman' },
  { value: '9', label: '9 / halaman' },
  { value: '12', label: '12 / halaman' },
  { value: '24', label: '24 / halaman' },
];

export function GlobalProductsDirectoryView() {
  const { coords, locating, requestLocation, clearGps } = useAutoGpsLocation();
  const radiusKm = usePublicPreferencesStore((s) => s.productsRadiusKm);
  const setRadiusKm = usePublicPreferencesStore((s) => s.setProductsRadiusKm);

  const [keyword, setKeyword] = useState('');
  const [city, setCity] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(9);

  const debouncedKeyword = useDebouncedValue(keyword, 350);
  const debouncedCity = useDebouncedValue(city, 350);

  useEffect(() => {
    setPage(1);
  }, [debouncedKeyword, debouncedCity, radiusKm, coords]);

  const query = useQuery({
    queryKey: [
      'public',
      'global-products',
      { keyword: debouncedKeyword, city: debouncedCity, radiusKm, coords },
    ],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (debouncedKeyword.trim()) qs.set('q', debouncedKeyword.trim());
      if (debouncedCity.trim()) qs.set('city', debouncedCity.trim());
      if (coords) {
        qs.set('lat', String(coords.lat));
        qs.set('lng', String(coords.lng));
        if (radiusKm) qs.set('radius_km', radiusKm);
      }
      return (await apiRequest<PublicGlobalProductItem[]>(`/public/products?${qs.toString()}`))
        .data;
    },
  });

  const allItems = query.data ?? [];
  const totalPages = Math.max(1, Math.ceil(allItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedItems = allItems.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <section className="rounded-2xl border border-line bg-white p-6 shadow-sm sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
                Belanja Produk Petshop Lintas Cabang
              </p>
              <h1 className="mt-1.5 font-display text-3xl tracking-tight text-ink">
                Temukan pakan, vitamin & perlengkapan anabul terdekat
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-soft">
                Stok asli dari petshop & klinik terdaftar dengan dukungan QRIS, ambil di cabang, dan
                pengiriman kurir instan maupun ekspedisi.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant={coords ? 'primary' : 'secondary'}
                loading={locating}
                iconLeft={<LocateFixed className="h-4 w-4" />}
                onClick={() =>
                  requestLocation({ successMessage: 'Produk diurutkan dari cabang terdekat.' })
                }
              >
                {coords ? 'GPS Aktif · Perbarui' : 'Gunakan GPS Saya'}
              </Button>
              {coords && (
                <Button
                  type="button"
                  variant="secondary"
                  iconLeft={<LocateOff className="h-4 w-4" />}
                  onClick={clearGps}
                >
                  Matikan GPS
                </Button>
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Cari pakan kucing, vitamin, pasir…"
                className="pl-9"
              />
            </div>
            <Input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Filter kota (mis. Jakarta, Tangerang)"
            />
            <Select
              value={radiusKm}
              placeholder="Pilih batas radius…"
              disabled={!coords}
              options={PUBLIC_RADIUS_OPTIONS}
              onChange={(e) => setRadiusKm(e.target.value)}
            />
          </div>
        </section>

        {query.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-52 w-full" />
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : allItems.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada produk yang cocok"
            description="Coba ubah kata kunci pencarian, perluas filter kota, atau jelajahi seluruh cabang di direktori."
            action={
              <Link
                href="/discover"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-forest-700 px-4 text-xs font-medium text-white hover:bg-forest-800"
              >
                <span>Buka Direktori Cabang</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {pagedItems.map((item) => (
                <div
                  key={`${item.branch_id}-${item.variant_id}`}
                  className="flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone="forest">{formatEnumLabel(item.kind)}</Badge>
                      <span className="font-mono text-xs text-ink-mute">
                        Stok {item.available_stock} {item.base_unit}
                      </span>
                    </div>
                    <h2 className="mt-3 text-base font-semibold text-ink">{item.product_name}</h2>
                    <p className="text-xs text-ink-soft">
                      {item.variant_name} · SKU {item.sku}
                    </p>
                    <p className="mt-3 font-mono text-lg font-bold text-forest-800 tabular-nums">
                      {formatIdr(item.sell_price)}
                    </p>

                    <div className="mt-3 space-y-1 border-t border-line/70 pt-3 text-xs text-ink-soft">
                      <p className="font-medium text-ink">
                        {item.org_name} — {item.branch_name}
                      </p>
                      <p className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                        <span>
                          {item.city ?? 'Indonesia'}
                          {item.distance_km !== null ? ` · ${item.distance_km} km` : ''}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="inline-flex items-center gap-1 rounded-full bg-paper px-2 py-0.5 text-[11px] text-ink">
                          <QrCode className="h-3 w-3 text-forest-700" aria-hidden="true" />
                          QRIS
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-paper px-2 py-0.5 text-[11px] text-ink">
                          <Truck className="h-3 w-3 text-forest-700" aria-hidden="true" />
                          Kurir mulai {formatIdr(item.base_shipping_fee)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/stores/${item.org_slug}/${item.branch_code}?tab=shop`}
                    className="mt-4 inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-forest-800"
                  >
                    <span>Beli di Cabang Ini</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>
            <div className="overflow-hidden rounded-2xl border border-line bg-white">
              <TablePagination
                currentPage={safePage}
                totalPages={totalPages}
                totalItems={allItems.length}
                pageSize={pageSize}
                pageSizeOptions={PRODUCT_PAGE_SIZE_OPTIONS}
                onPageChange={(nextPage) => setPage(nextPage)}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
              />
            </div>
          </div>
        )}
      </main>
      <HomeFooter />
    </div>
  );
}
