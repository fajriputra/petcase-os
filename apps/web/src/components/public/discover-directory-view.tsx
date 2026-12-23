'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Compass, LocateFixed, LocateOff, MapPin, Search } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Input, Select } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import type { SelectOption } from '@/components/ui/select.types';
import { useAutoGpsLocation } from '@/hooks/use-auto-gps';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { POPULAR_INDONESIAN_CITIES, SEO_CATEGORY_DEFINITIONS, slugifyCity } from '@/lib/seo';
import { usePublicPreferencesStore } from '@/stores/public-preferences.store';
import { PUBLIC_BUSINESS_FILTER_OPTIONS, PUBLIC_RADIUS_OPTIONS } from './public.constants';
import type { PublicDirectoryBranch } from './public.types';
import { BranchInteractiveMap } from './branch-interactive-map';
import { PublicBranchCard } from './public-branch-card';
import { PublicNavbar } from './public-navbar';

const DISCOVER_PAGE_SIZE_OPTIONS: readonly SelectOption[] = [
  { value: '4', label: '4 / halaman' },
  { value: '8', label: '8 / halaman' },
  { value: '12', label: '12 / halaman' },
  { value: '20', label: '20 / halaman' },
];

export interface DiscoverDirectoryViewProps {
  initialCity?: string;
  initialBusinessType?: string;
  initialKeyword?: string;
  initialEmergencyOnly?: boolean;
  initialOpen24h?: boolean;
  initialEcommerceOnly?: boolean;
  initialBranches?: PublicDirectoryBranch[];
  seoEyebrow?: string;
  seoHeading?: string;
  seoDescription?: string;
  activeCitySlug?: string;
  activeCategorySlug?: string;
}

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
  const { coords, locating, requestLocation, clearGps } = useAutoGpsLocation();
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
  const [ecommerceOnly, setEcommerceOnly] = useState(
    () => searchParams.get('ecommerce_only') === 'true' || initialEcommerceOnly,
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(4);

  // Debounce seluruh input teks pencarian agar tidak spam request API pada tiap ketikan
  const debouncedKeyword = useDebouncedValue(keyword, 350);
  const debouncedProvince = useDebouncedValue(province, 350);
  const debouncedCity = useDebouncedValue(city, 350);
  const debouncedDistrict = useDebouncedValue(district, 350);
  const debouncedSubdistrict = useDebouncedValue(subdistrict, 350);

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

  useEffect(() => {
    setPage(1);
  }, [
    debouncedKeyword,
    debouncedProvince,
    debouncedCity,
    debouncedDistrict,
    debouncedSubdistrict,
    businessType,
    radiusKm,
    emergencyOnly,
    open24h,
    ecommerceOnly,
    coords,
  ]);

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
      ecommerceOnly === initialEcommerceOnly &&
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
    ecommerceOnly,
    initialEcommerceOnly,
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
        ecommerceOnly,
        coords,
      },
    ],
    initialData: isDefaultFilterState && initialBranches ? initialBranches : undefined,
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (debouncedKeyword.trim()) qs.set('q', debouncedKeyword.trim());
      if (debouncedProvince.trim()) qs.set('province', debouncedProvince.trim());
      if (debouncedCity.trim()) qs.set('city', debouncedCity.trim());
      if (debouncedDistrict.trim()) qs.set('district', debouncedDistrict.trim());
      if (debouncedSubdistrict.trim()) qs.set('subdistrict', debouncedSubdistrict.trim());
      if (businessType) qs.set('business_type', businessType);
      if (emergencyOnly) qs.set('emergency_only', 'true');
      if (open24h) qs.set('open_24h', 'true');
      if (ecommerceOnly) qs.set('ecommerce_only', 'true');
      if (coords) {
        qs.set('lat', String(coords.lat));
        qs.set('lng', String(coords.lng));
        if (radiusKm) qs.set('radius_km', radiusKm);
      }
      return (await apiRequest<PublicDirectoryBranch[]>(`/public/discover?${qs.toString()}`)).data;
    },
  });

  const allBranches = query.data ?? [];
  const totalPages = Math.max(1, Math.ceil(allBranches.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedBranches = allBranches.slice((safePage - 1) * pageSize, safePage * pageSize);

  const activeCategoryObj = SEO_CATEGORY_DEFINITIONS.find((c) => c.slug === activeCategorySlug);

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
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
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant={coords ? 'primary' : 'secondary'}
                loading={locating}
                iconLeft={<LocateFixed className="h-4 w-4" />}
                onClick={() => requestLocation()}
              >
                {coords ? 'GPS Aktif · Perbarui' : 'Gunakan lokasi saya'}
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
            <Input
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              placeholder="Provinsi (mis. DKI Jakarta)"
            />
            <Input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Kota / Kabupaten (mis. Jakarta Selatan)"
            />
            <Input
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder="Kecamatan (mis. Mampang)"
            />
            <Input
              value={subdistrict}
              onChange={(e) => setSubdistrict(e.target.value)}
              placeholder="Kelurahan / Desa (mis. Kemang)"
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
              disabled={!coords}
              options={PUBLIC_RADIUS_OPTIONS}
              onChange={(e) => setRadiusKm(e.target.value)}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-5 border-t border-line pt-4">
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

        {query.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : allBranches.length === 0 ? (
          <EmptyState
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada klinik atau toko yang cocok"
            description="Coba ubah kata kunci pencarian, perluas filter kota, atau reset filter layanan."
          />
        ) : (
          <div className="space-y-6">
            <BranchInteractiveMap branches={allBranches} />
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                {paginatedBranches.map((branch) => (
                  <PublicBranchCard key={branch.id} branch={branch} />
                ))}
              </div>
              <div className="overflow-hidden rounded-2xl border border-line bg-white">
                <TablePagination
                  currentPage={safePage}
                  totalPages={totalPages}
                  totalItems={allBranches.length}
                  pageSize={pageSize}
                  pageSizeOptions={DISCOVER_PAGE_SIZE_OPTIONS}
                  onPageChange={(nextPage) => setPage(nextPage)}
                  onPageSizeChange={(nextSize) => {
                    setPageSize(nextSize);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Tautan Kota Populer untuk Navigasi Cepat & Internal Linking SEO */}
        <section className="rounded-2xl border border-line bg-white p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <MapPin className="h-4 w-4 text-forest-700" aria-hidden="true" />
            <h2>Jelajahi Klinik Hewan & Petshop per Kota</h2>
          </div>
          <p className="mt-1 text-xs text-ink-soft">
            Pilih kota untuk melihat daftar klinik dokter hewan, petshop, grooming, pet hotel & IGD
            24 jam terdekat.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {POPULAR_INDONESIAN_CITIES.map((cityName) => {
              const slug = slugifyCity(cityName);
              const href = activeCategorySlug
                ? `/discover/${slug}/${activeCategorySlug}`
                : `/discover/${slug}`;
              const isCurrent = activeCitySlug === slug;
              return (
                <Link
                  key={slug}
                  href={href}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                    isCurrent
                      ? 'border-forest-700 bg-forest-50 text-forest-800'
                      : 'border-line bg-paper/50 text-ink-soft hover:border-forest-600 hover:bg-white hover:text-ink',
                  )}
                >
                  {cityName}
                </Link>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
