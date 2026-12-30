'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Siren } from 'lucide-react';
import { useState } from 'react';
import { Alert, EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { useAutoGpsLocation } from '@/hooks/use-auto-gps';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { EMERGENCY_PAGE_SIZE_OPTIONS } from './public.constants';
import type { PublicDirectoryBranch } from './public.types';
import { PublicBranchCard } from './public-branch-card';
import { PublicLocationPill } from './public-location-pill';
import { PublicNavbar } from './public-navbar';

export function EmergencyDirectoryView() {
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
  const [city, setCity] = useState('');
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const debouncedCity = useDebouncedValue(city, 350);

  const filterKey = `${debouncedCity.trim()}|${openNowOnly ? '1' : '0'}|${coords ? `${coords.lat.toFixed(3)},${coords.lng.toFixed(3)}` : ''}`;
  const pagination = useServerPagination(4, filterKey);

  const query = useQuery({
    queryKey: [
      'public',
      'emergency',
      {
        city: debouncedCity.trim(),
        openNowOnly,
        coords,
        page: pagination.page,
        pageSize: pagination.pageSize,
      },
    ],
    placeholderData: keepPreviousData,
    staleTime: 10_000,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
        sort_by: 'open_nearest',
      });
      if (debouncedCity.trim()) qs.set('city', debouncedCity.trim());
      if (openNowOnly) qs.set('open_now', 'true');
      if (coords) {
        qs.set('lat', String(coords.lat));
        qs.set('lng', String(coords.lng));
      }
      const res = await apiRequest<PublicDirectoryBranch[]>(`/public/emergency?${qs.toString()}`);
      return { items: res.data, pagination: res.meta };
    },
  });

  const rawBranches = query.data?.items ?? [];
  const displayedBranches = useMobileAccumulatedRows(rawBranches, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: query.isPlaceholderData,
    getKey: (b) => b.id,
  });
  const meta = pagination.resolveMeta(query.data?.pagination, rawBranches.length);

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <section className="rounded-2xl border border-danger-500/35 bg-white p-6 shadow-xs sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-danger-50 px-3 py-1 text-xs font-semibold text-danger-600">
                <Siren className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Layanan Darurat Veteriner</span>
              </div>
              <h1 className="mt-2 font-display text-3xl tracking-tight text-ink">
                Pencari Klinik Hewan Darurat &amp; IGD 24 Jam
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-soft">
                Daftar fasilitas klinik dan rumah sakit hewan siaga IGD, otomatis memprioritaskan
                yang sedang buka dan paling dekat dengan lokasi Anda.
              </p>
            </div>
            <PublicLocationPill
              tone="emergency"
              coords={coords}
              locationLabel={locationLabel}
              locationSource={locationSource}
              locationAccuracyM={locationAccuracyM}
              locating={locating}
              onRequestGps={() =>
                requestLocation({
                  successMessage:
                    'Lokasi terdeteksi. Klinik IGD yang sedang buka & terdekat diprioritaskan.',
                })
              }
              onSelectManual={setManualLocation}
              onClear={clearGps}
            />
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="w-full max-w-md">
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ketik nama kota untuk menyaring klinik IGD…"
              />
            </div>
            <CheckboxField
              name="emergency-open-now"
              label="Hanya tampilkan yang sedang buka saat ini"
              checked={openNowOnly}
              onChange={(e) => setOpenNowOnly(e.target.checked)}
            />
          </div>
        </section>

        <Alert tone="warn">
          Untuk kasus sesak napas berat, perdarahan aktif, kejang, atau dugaan keracunan, segera
          hubungi nomor telepon cabang IGD terdekat sambil menuju lokasi.
        </Alert>

        {query.isLoading && displayedBranches.length === 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : displayedBranches.length === 0 ? (
          <EmptyState
            framed
            icon={<Siren className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada klinik IGD terdaftar di wilayah ini"
            description="Kosongkan filter kota atau matikan filter sedang buka untuk melihat seluruh klinik IGD."
          />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              {displayedBranches.map((branch) => (
                <PublicBranchCard key={branch.id} branch={branch} highlightEmergency />
              ))}
            </div>
            <div className="overflow-hidden rounded-2xl border border-line bg-white">
              <TablePagination
                currentPage={meta.currentPage}
                totalPages={meta.totalPages}
                totalItems={meta.totalItems}
                pageSize={meta.pageSize}
                pageSizeOptions={EMERGENCY_PAGE_SIZE_OPTIONS}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
                mobileInfinite={{
                  enabled: true,
                  loadedCount: displayedBranches.length,
                  isLoadingMore: query.isFetching && pagination.page > 1,
                  onLoadMore: () => pagination.setPage(pagination.page + 1),
                }}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
