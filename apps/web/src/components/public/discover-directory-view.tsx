'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, Compass, Search } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { GeoBounds } from '@/components/maps/map.types';
import { Combobox } from '@/components/ui/combobox';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import type { SelectOption } from '@/components/ui/select.types';
import { useAutoGpsLocation } from '@/hooks/use-auto-gps';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { useMobileAccumulatedRows } from '@/hooks/use-mobile-accumulated-rows';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { SEO_CATEGORY_DEFINITIONS } from '@/lib/seo';
import { usePublicPreferencesStore } from '@/stores/public-preferences.store';
import {
  DISCOVER_PAGE_SIZE_OPTIONS,
  PUBLIC_BUSINESS_FILTER_OPTIONS,
  PUBLIC_DISCOVER_SORT_OPTIONS,
  PUBLIC_RADIUS_OPTIONS,
} from './public.constants';
import type {
  DiscoverCityCountItem,
  DiscoverDirectoryViewProps,
  PublicDirectoryBranch,
} from './public.types';
import { BranchInteractiveMap } from './branch-interactive-map';
import { DiscoverActiveCitiesSection } from './discover-active-cities-section';
import { PublicBranchCard } from './public-branch-card';
import { PublicLocationPill } from './public-location-pill';
import { PublicNavbar } from './public-navbar';

export function DiscoverDirectoryView({
  initialCity,
  initialBusinessType,
  initialKeyword,
  initialEmergencyOnly = false,
  initialOpen24h = false,
  initialEcommerceOnly = false,
  initialBranches,
  seoEyebrow,
  seoHeading,
  seoDescription,
  activeCitySlug,
  activeCategorySlug,
}: DiscoverDirectoryViewProps = {}) {
  const searchParams = useSearchParams();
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
  const radiusKm = usePublicPreferencesStore((s) => s.discoverRadiusKm);
  const setRadiusKm = usePublicPreferencesStore((s) => s.setDiscoverRadiusKm);

  const [keyword, setKeyword] = useState(() => searchParams.get('q') ?? initialKeyword ?? '');
  const [province, setProvince] = useState(() => searchParams.get('province') ?? '');
  const [city, setCity] = useState(() => searchParams.get('city') ?? initialCity ?? '');
  const [district, setDistrict] = useState(() => searchParams.get('district') ?? '');
  const [subdistrict, setSubdistrict] = useState(() => searchParams.get('subdistrict') ?? '');
  const [businessType, setBusinessType] = useState(
    () => searchParams.get('business_type') ?? initialBusinessType ?? '',
  );
  const [emergencyOnly, setEmergencyOnly] = useState(
    () => searchParams.get('emergency_only') === 'true' || initialEmergencyOnly,
  );
  const [open24h, setOpen24h] = useState(
    () => searchParams.get('open_24h') === 'true' || initialOpen24h,
  );
  const [openNowOnly, setOpenNowOnly] = useState(
    () => searchParams.get('open_now') === 'true',
  );
  const [ecommerceOnly, setEcommerceOnly] = useState(
    () => searchParams.get('ecommerce_only') === 'true' || initialEcommerceOnly,
  );
  const [sortBy, setSortBy] = useState(() => searchParams.get('sort_by') ?? '');
  const [mapBounds, setMapBounds] = useState<GeoBounds | null>(null);

  // Debounce seluruh input teks pencarian agar tidak spam request API pada tiap ketikan
  const debouncedKeyword = useDebouncedValue(keyword, 350);
  const debouncedProvince = useDebouncedValue(province, 200);
  const debouncedCity = useDebouncedValue(city, 200);
  const debouncedDistrict = useDebouncedValue(district, 200);
  const debouncedSubdistrict = useDebouncedValue(subdistrict, 200);

  const filterKey = [
    debouncedKeyword,
    debouncedProvince,
    debouncedCity,
    debouncedDistrict,
    debouncedSubdistrict,
    businessType,
    radiusKm,
    emergencyOnly,
    open24h,
    openNowOnly,
    ecommerceOnly,
    sortBy,
    coords?.lat ?? '',
    coords?.lng ?? '',
    mapBounds
      ? `${mapBounds.minLat},${mapBounds.maxLat},${mapBounds.minLng},${mapBounds.maxLng}`
      : '',
  ].join('|');

  const pagination = useServerPagination(4, filterKey);

  const regionsQuery = useQuery({
    queryKey: ['public', 'regions', province, city, district],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (province.trim()) qs.set('province', province.trim());
      if (city.trim()) qs.set('city', city.trim());
      if (district.trim()) qs.set('district', district.trim());
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return (
        await apiRequest<{
          provinces: string[];
          cities: string[];
          districts: string[];
          subdistricts: string[];
          city_counts: DiscoverCityCountItem[];
        }>(`/public/regions${suffix}`)
      ).data;
    },
  });

  const provinceOptions = useMemo<SelectOption[]>(() => {
    const items = regionsQuery.data?.provinces ?? [];
    const set = new Set<string>(items);
    if (province) set.add(province);
    return [
      { value: '', label: 'Semua provinsi' },
      ...Array.from(set).map((p) => ({ value: p, label: p })),
    ];
  }, [regionsQuery.data?.provinces, province]);

  const cityOptions = useMemo<SelectOption[]>(() => {
    const items = regionsQuery.data?.cities ?? [];
    const set = new Set<string>(items);
    if (city) set.add(city);
    return [
      { value: '', label: 'Semua kota / kabupaten' },
      ...Array.from(set).map((c) => ({ value: c, label: c })),
    ];
  }, [regionsQuery.data?.cities, city]);

  const districtOptions = useMemo<SelectOption[]>(() => {
    const items = regionsQuery.data?.districts ?? [];
    const set = new Set<string>(items);
    if (district) set.add(district);
    return [
      { value: '', label: 'Semua kecamatan' },
      ...Array.from(set).map((d) => ({ value: d, label: d })),
    ];
  }, [regionsQuery.data?.districts, district]);

  const subdistrictOptions = useMemo<SelectOption[]>(() => {
    const items = regionsQuery.data?.subdistricts ?? [];
    const set = new Set<string>(items);
    if (subdistrict) set.add(subdistrict);
    return [
      { value: '', label: 'Semua kelurahan' },
      ...Array.from(set).map((s) => ({ value: s, label: s })),
    ];
  }, [regionsQuery.data?.subdistricts, subdistrict]);

  useEffect(() => {
    const qParam = searchParams.get('q');
    const cityParam = searchParams.get('city');
    const typeParam = searchParams.get('business_type');
    const emergencyParam = searchParams.get('emergency_only');
    const open24hParam = searchParams.get('open_24h');
    const ecomParam = searchParams.get('ecommerce_only');
    if (qParam !== null) setKeyword(qParam);
    if (cityParam !== null) setCity(cityParam);
    if (typeParam !== null) setBusinessType(typeParam);
    if (emergencyParam !== null) setEmergencyOnly(emergencyParam === 'true');
    if (open24hParam !== null) setOpen24h(open24hParam === 'true');
    if (ecomParam !== null) setEcommerceOnly(ecomParam === 'true');
  }, [searchParams]);

  const isDefaultFilterState = useMemo(() => {
    return (
      debouncedKeyword === (initialKeyword ?? '') &&
      debouncedProvince === '' &&
      debouncedCity === (initialCity ?? '') &&
      debouncedDistrict === '' &&
      debouncedSubdistrict === '' &&
      businessType === (initialBusinessType ?? '') &&
      radiusKm === '' &&
      emergencyOnly === initialEmergencyOnly &&
      open24h === initialOpen24h &&
      !openNowOnly &&
      ecommerceOnly === initialEcommerceOnly &&
      sortBy === '' &&
      mapBounds === null &&
      coords === null
    );
  }, [
    debouncedKeyword,
    initialKeyword,
    debouncedProvince,
    debouncedCity,
    initialCity,
    debouncedDistrict,
    debouncedSubdistrict,
    businessType,
    initialBusinessType,
    radiusKm,
    emergencyOnly,
    initialEmergencyOnly,
    open24h,
    initialOpen24h,
    openNowOnly,
    ecommerceOnly,
    initialEcommerceOnly,
    sortBy,
    mapBounds,
    coords,
  ]);

  const query = useQuery({
    queryKey: [
      'public',
      'discover',
      {
        keyword: debouncedKeyword,
        province: debouncedProvince,
        city: debouncedCity,
        district: debouncedDistrict,
        subdistrict: debouncedSubdistrict,
        businessType,
        radiusKm,
        emergencyOnly,
        open24h,
        openNowOnly,
        ecommerceOnly,
        sortBy,
        coords,
        mapBounds,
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
      });
      if (debouncedKeyword.trim()) qs.set('q', debouncedKeyword.trim());
      if (debouncedProvince.trim()) qs.set('province', debouncedProvince.trim());
      if (debouncedCity.trim()) qs.set('city', debouncedCity.trim());
      if (debouncedDistrict.trim()) qs.set('district', debouncedDistrict.trim());
      if (debouncedSubdistrict.trim()) qs.set('subdistrict', debouncedSubdistrict.trim());
      if (businessType) qs.set('business_type', businessType);
      if (emergencyOnly) qs.set('emergency_only', 'true');
      if (open24h) qs.set('open_24h', 'true');
      if (openNowOnly) qs.set('open_now', 'true');
      if (ecommerceOnly) qs.set('ecommerce_only', 'true');
      if (sortBy) qs.set('sort_by', sortBy);
      if (coords) {
        qs.set('lat', String(coords.lat));
        qs.set('lng', String(coords.lng));
        if (radiusKm && !mapBounds) qs.set('radius_km', radiusKm);
      }
      if (mapBounds) {
        qs.set('min_lat', String(mapBounds.minLat));
        qs.set('max_lat', String(mapBounds.maxLat));
        qs.set('min_lng', String(mapBounds.minLng));
        qs.set('max_lng', String(mapBounds.maxLng));
      }
      return apiRequest<PublicDirectoryBranch[]>(`/public/discover?${qs.toString()}`);
    },
  });

  const mapQuery = useQuery({
    queryKey: [
      'public',
      'discover-map',
      {
        keyword: debouncedKeyword,
        province: debouncedProvince,
        city: debouncedCity,
        district: debouncedDistrict,
        subdistrict: debouncedSubdistrict,
        businessType,
        radiusKm,
        emergencyOnly,
        open24h,
        openNowOnly,
        ecommerceOnly,
        sortBy,
        coords,
        mapBounds,
      },
    ],
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: '1',
        page_size: '100',
      });
      if (debouncedKeyword.trim()) qs.set('q', debouncedKeyword.trim());
      if (debouncedProvince.trim()) qs.set('province', debouncedProvince.trim());
      if (debouncedCity.trim()) qs.set('city', debouncedCity.trim());
      if (debouncedDistrict.trim()) qs.set('district', debouncedDistrict.trim());
      if (debouncedSubdistrict.trim()) qs.set('subdistrict', debouncedSubdistrict.trim());
      if (businessType) qs.set('business_type', businessType);
      if (emergencyOnly) qs.set('emergency_only', 'true');
      if (open24h) qs.set('open_24h', 'true');
      if (openNowOnly) qs.set('open_now', 'true');
      if (ecommerceOnly) qs.set('ecommerce_only', 'true');
      if (sortBy) qs.set('sort_by', sortBy);
      if (coords) {
        qs.set('lat', String(coords.lat));
        qs.set('lng', String(coords.lng));
        if (radiusKm && !mapBounds) qs.set('radius_km', radiusKm);
      }
      if (mapBounds) {
        qs.set('min_lat', String(mapBounds.minLat));
        qs.set('max_lat', String(mapBounds.maxLat));
        qs.set('min_lng', String(mapBounds.minLng));
        qs.set('max_lng', String(mapBounds.maxLng));
      }
      return apiRequest<PublicDirectoryBranch[]>(`/public/discover?${qs.toString()}`);
    },
  });

  const rawBranches =
    query.data?.data ??
    (isDefaultFilterState && initialBranches ? initialBranches.slice(0, pagination.pageSize) : []);
  const mapBranches =
    mapQuery.data?.data ?? (isDefaultFilterState && initialBranches ? initialBranches : rawBranches);
  const displayedBranches = useMobileAccumulatedRows(rawBranches, {
    page: pagination.page,
    filterKey,
    isMobile,
    isPlaceholderData: query.isPlaceholderData,
    getKey: (b) => b.id,
  });
  const paginationMeta = pagination.resolveMeta(
    query.data?.meta,
    isDefaultFilterState && initialBranches ? initialBranches.length : rawBranches.length,
  );

  const activeCategoryObj = SEO_CATEGORY_DEFINITIONS.find((c) => c.slug === activeCategorySlug);

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        {activeCitySlug && (
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-ink-soft"
          >
            <Link href="/" className="hover:text-forest-700 hover:underline">
              Beranda
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
            <Link href="/discover" className="hover:text-forest-700 hover:underline">
              Direktori
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
            {activeCategoryObj ? (
              <>
                <Link
                  href={`/discover/${activeCitySlug}`}
                  className="hover:text-forest-700 hover:underline"
                >
                  {initialCity}
                </Link>
                <ChevronRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                <span className="font-medium text-ink">{activeCategoryObj.label}</span>
              </>
            ) : (
              <span className="font-medium text-ink">{initialCity}</span>
            )}
          </nav>
        )}

        <section className="rounded-2xl border border-line bg-white p-6 shadow-xs sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
                {seoEyebrow ?? 'Direktori Lokasi Pawsnora'}
              </p>
              <h1 className="mt-1.5 font-display text-3xl tracking-tight text-ink">
                {seoHeading ?? 'Temukan klinik hewan, petshop & grooming terdekat'}
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-soft">
                {seoDescription ??
                  'Cari berdasarkan kota, jenis layanan, kesiapan IGD 24 jam, atau belanja langsung dari toko online cabang dengan dukungan kurir.'}
              </p>
            </div>
            <PublicLocationPill
              coords={coords}
              locationLabel={locationLabel}
              locationSource={locationSource}
              locationAccuracyM={locationAccuracyM}
              locating={locating}
              onRequestGps={() => requestLocation()}
              onSelectManual={(nextCoords, label) => {
                setMapBounds(null);
                setManualLocation(nextCoords, label);
              }}
              onClear={() => {
                setMapBounds(null);
                clearGps();
              }}
            />
          </div>

          {activeCitySlug && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
              <Link
                href={`/discover/${activeCitySlug}`}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  !activeCategorySlug
                    ? 'border-forest-700 bg-forest-700 text-white'
                    : 'border-line-strong bg-white text-ink-soft hover:border-forest-600 hover:text-ink',
                )}
              >
                Semua di {initialCity}
              </Link>
              {SEO_CATEGORY_DEFINITIONS.map((cat) => (
                <Link
                  key={cat.slug}
                  href={`/discover/${activeCitySlug}/${cat.slug}`}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    activeCategorySlug === cat.slug
                      ? 'border-forest-700 bg-forest-700 text-white'
                      : 'border-line-strong bg-white text-ink-soft hover:border-forest-600 hover:text-ink',
                  )}
                >
                  {cat.shortLabel}
                </Link>
              ))}
            </div>
          )}

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Cari nama klinik atau toko…"
                className="pl-9"
              />
            </div>
            <Combobox
              value={province}
              placeholder="Semua provinsi"
              searchPlaceholder="Cari provinsi…"
              options={provinceOptions}
              onValueChange={(next) => {
                setProvince(next);
                if (next !== province) {
                  setCity('');
                  setDistrict('');
                  setSubdistrict('');
                }
              }}
            />
            <Combobox
              value={city}
              placeholder="Semua kota / kabupaten"
              searchPlaceholder="Cari kota…"
              options={cityOptions}
              onValueChange={(next) => {
                setCity(next);
                if (next !== city) {
                  setDistrict('');
                  setSubdistrict('');
                }
              }}
            />
            <Combobox
              value={district}
              placeholder="Semua kecamatan"
              searchPlaceholder="Cari kecamatan…"
              options={districtOptions}
              onValueChange={(next) => {
                setDistrict(next);
                if (next !== district) {
                  setSubdistrict('');
                }
              }}
            />
            <Combobox
              value={subdistrict}
              placeholder="Semua kelurahan"
              searchPlaceholder="Cari kelurahan…"
              options={subdistrictOptions}
              onValueChange={setSubdistrict}
            />
            <Select
              value={businessType}
              placeholder="Pilih tipe bisnis…"
              options={PUBLIC_BUSINESS_FILTER_OPTIONS}
              onChange={(e) => setBusinessType(e.target.value)}
            />
            <Select
              value={radiusKm}
              placeholder="Pilih batas radius…"
              disabled={!coords || Boolean(mapBounds)}
              options={PUBLIC_RADIUS_OPTIONS}
              onChange={(e) => setRadiusKm(e.target.value)}
            />
            <Select
              value={sortBy}
              placeholder="Urutkan hasil…"
              options={PUBLIC_DISCOVER_SORT_OPTIONS}
              onChange={(e) => setSortBy(e.target.value)}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-5 border-t border-line pt-4">
            <CheckboxField
              name="filter-open-now"
              label="Sedang Buka Sekarang"
              checked={openNowOnly}
              onChange={(e) => setOpenNowOnly(e.target.checked)}
            />
            <CheckboxField
              name="filter-igd"
              label="Siaga IGD Darurat"
              checked={emergencyOnly}
              onChange={(e) => setEmergencyOnly(e.target.checked)}
            />
            <CheckboxField
              name="filter-24h"
              label="Buka 24 Jam"
              checked={open24h}
              onChange={(e) => setOpen24h(e.target.checked)}
            />
            <CheckboxField
              name="filter-ecom"
              label="Melayani Toko Online & Kurir"
              checked={ecommerceOnly}
              onChange={(e) => setEcommerceOnly(e.target.checked)}
            />
          </div>
        </section>

        {query.isLoading && displayedBranches.length === 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : displayedBranches.length === 0 && !mapBounds ? (
          <EmptyState
            framed
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada klinik atau toko yang cocok"
            description="Coba ubah kata kunci pencarian, perluas filter kota, atau reset filter layanan."
          />
        ) : (
          <div className="space-y-6">
            <BranchInteractiveMap
              branches={mapBranches}
              userCoords={coords}
              hasActiveAreaFilter={Boolean(mapBounds)}
              onSearchArea={(bounds) => setMapBounds(bounds)}
              onResetArea={() => setMapBounds(null)}
            />
            {displayedBranches.length === 0 ? (
              <EmptyState
                framed
                icon={<Compass className="h-5 w-5" aria-hidden="true" />}
                title="Belum ada cabang pada area peta ini"
                description="Geser peta ke area lain atau klik Reset Area Peta untuk melihat semua lokasi."
              />
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  {displayedBranches.map((branch) => (
                    <PublicBranchCard key={branch.id} branch={branch} />
                  ))}
                </div>
                <div className="overflow-hidden rounded-2xl border border-line bg-white">
                  <TablePagination
                    currentPage={paginationMeta.currentPage}
                    totalPages={paginationMeta.totalPages}
                    totalItems={paginationMeta.totalItems}
                    pageSize={paginationMeta.pageSize}
                    pageSizeOptions={DISCOVER_PAGE_SIZE_OPTIONS}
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
          </div>
        )}

        <DiscoverActiveCitiesSection
          cities={regionsQuery.data?.city_counts ?? []}
          activeCitySlug={activeCitySlug}
          activeCategorySlug={activeCategorySlug}
        />
      </main>
    </div>
  );
}
