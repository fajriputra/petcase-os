'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, Search, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { HomeFooter } from '@/components/home/home-footer';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { useAutoGpsLocation } from '@/hooks/use-auto-gps';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { usePublicPreferencesStore } from '@/stores/public-preferences.store';
import { GlobalProductCard } from './global-product-card';
import { PRODUCT_PAGE_SIZE_OPTIONS, PUBLIC_RADIUS_OPTIONS } from './public.constants';
import type { PublicGlobalProductItem } from './public.types';
import { PublicLocationPill } from './public-location-pill';
import { PublicNavbar } from './public-navbar';

export function GlobalProductsDirectoryView() {
  const isMobile = useIsMobile();
  const {
    coords,
    locationLabel,
    locationSource,
    locationAccuracyM,
    locating,
    requestLocation,
    setManualLocation,
    clearGps,
  } = useAutoGpsLocation();
  const radiusKm = usePublicPreferencesStore((s) => s.productsRadiusKm);
  const setRadiusKm = usePublicPreferencesStore((s) => s.setProductsRadiusKm);

  const [keyword, setKeyword] = useState('');
  const [city, setCity] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);

  const debouncedKeyword = useDebouncedValue(keyword, 350);
  const debouncedCity = useDebouncedValue(city, 350);

  const filterKey = [
    debouncedKeyword,
    debouncedCity,
    radiusKm,
    inStockOnly ? '1' : '0',
    coords?.lat ?? '',
    coords?.lng ?? '',
  ].join('|');
  const pagination = useServerPagination(9, filterKey);

  const query = useQuery({
    queryKey: [
      'public',
      'global-products',
      {
        keyword: debouncedKeyword,
        city: debouncedCity,
        radiusKm,
        inStockOnly,
        coords,
        page: pagination.page,
        pageSize: pagination.pageSize,
      },
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedKeyword.trim()) qs.set('q', debouncedKeyword.trim());
      if (debouncedCity.trim()) qs.set('city', debouncedCity.trim());
      if (inStockOnly) qs.set('in_stock_only', 'true');
      if (coords) {
        qs.set('lat', String(coords.lat));
        qs.set('lng', String(coords.lng));
        if (radiusKm) qs.set('radius_km', radiusKm);
      }
      return apiRequest<PublicGlobalProductItem[]>(`/public/products?${qs.toString()}`);
    },
  });

  const rawItems = query.data?.data ?? [];
  const pagedItems = useMobileAccumulatedRows(rawItems, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: query.isPlaceholderData,
    getKey: (item) => `${item.branch_id}:${item.variant_id}`,
  });
  const meta = pagination.resolveMeta(query.data?.meta, rawItems.length);

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-6 sm:py-8">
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
            <PublicLocationPill
              coords={coords}
              locationLabel={locationLabel}
              locationSource={locationSource}
              locationAccuracyM={locationAccuracyM}
              locating={locating}
              onRequestGps={() =>
                requestLocation({ successMessage: 'Produk diurutkan dari cabang terdekat.' })
              }
              onSelectManual={setManualLocation}
              onClear={clearGps}
            />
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

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-paper/50 px-3 py-1.5 text-xs font-medium text-ink">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-line-strong text-forest-700 focus:ring-forest-600"
              />
              <span>Hanya tampilkan produk yang stoknya tersedia</span>
            </label>
          </div>
        </section>

        {query.isLoading && pagedItems.length === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-52 w-full" />
            <Skeleton className="h-52 w-full" />
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : pagedItems.length === 0 ? (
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
                <GlobalProductCard key={`${item.branch_id}-${item.variant_id}`} item={item} />
              ))}
            </div>
            <div className="overflow-hidden rounded-2xl border border-line bg-white">
              <TablePagination
                currentPage={meta.currentPage}
                totalPages={meta.totalPages}
                totalItems={meta.totalItems}
                pageSize={meta.pageSize}
                pageSizeOptions={PRODUCT_PAGE_SIZE_OPTIONS}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
                mobileInfinite={{
                  enabled: true,
                  loadedCount: pagedItems.length,
                  isLoadingMore: query.isFetching && pagination.page > 1,
                  onLoadMore: () => pagination.setPage(pagination.page + 1),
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
