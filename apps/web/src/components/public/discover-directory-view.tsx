'use client';

import { useQuery } from '@tanstack/react-query';
import { Compass, LocateFixed, Search } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Input, Select } from '@/components/ui/field';
import { apiRequest } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import { PUBLIC_BUSINESS_FILTER_OPTIONS, PUBLIC_RADIUS_OPTIONS } from './public.constants';
import type { PublicDirectoryBranch } from './public.types';
import { BranchInteractiveMap } from './branch-interactive-map';
import { PublicBranchCard } from './public-branch-card';
import { PublicNavbar } from './public-navbar';

export function DiscoverDirectoryView() {
  const searchParams = useSearchParams();
  const [keyword, setKeyword] = useState(() => searchParams.get('q') ?? '');
  const [province, setProvince] = useState(() => searchParams.get('province') ?? '');
  const [city, setCity] = useState(() => searchParams.get('city') ?? '');
  const [district, setDistrict] = useState(() => searchParams.get('district') ?? '');
  const [subdistrict, setSubdistrict] = useState(() => searchParams.get('subdistrict') ?? '');
  const [businessType, setBusinessType] = useState(() => searchParams.get('business_type') ?? '');
  const [radiusKm, setRadiusKm] = useState('');
  const [emergencyOnly, setEmergencyOnly] = useState(
    () => searchParams.get('emergency_only') === 'true',
  );
  const [open24h, setOpen24h] = useState(() => searchParams.get('open_24h') === 'true');
  const [ecommerceOnly, setEcommerceOnly] = useState(
    () => searchParams.get('ecommerce_only') === 'true',
  );
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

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

  const query = useQuery({
    queryKey: [
      'public',
      'discover',
      {
        keyword,
        province,
        city,
        district,
        subdistrict,
        businessType,
        radiusKm,
        emergencyOnly,
        open24h,
        ecommerceOnly,
        coords,
      },
    ],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (keyword.trim()) qs.set('q', keyword.trim());
      if (province.trim()) qs.set('province', province.trim());
      if (city.trim()) qs.set('city', city.trim());
      if (district.trim()) qs.set('district', district.trim());
      if (subdistrict.trim()) qs.set('subdistrict', subdistrict.trim());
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

  function detectLocation() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Peramban tidak mendukung deteksi lokasi GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        toast.success('Lokasi GPS berhasil dideteksi. Daftar diurutkan dari jarak terdekat.');
      },
      () => {
        toast.error('Izin lokasi ditolak atau GPS belum aktif.');
      },
    );
  }

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <section className="rounded-2xl border border-line bg-white p-6 shadow-xs sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
                Direktori Lokasi PetCare OS
              </p>
              <h1 className="mt-1.5 font-display text-3xl tracking-tight text-ink">
                Temukan klinik hewan, petshop & grooming terdekat
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-soft">
                Cari berdasarkan kota, jenis layanan, kesiapan IGD 24 jam, atau belanja langsung
                dari toko online cabang dengan dukungan kurir.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              iconLeft={<LocateFixed className="h-4 w-4" />}
              onClick={detectLocation}
            >
              {coords ? 'Perbarui lokasi GPS' : 'Gunakan lokasi saya'}
            </Button>
          </div>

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
        ) : (query.data ?? []).length === 0 ? (
          <EmptyState
            icon={<Compass className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada klinik atau toko yang cocok"
            description="Coba ubah kata kunci pencarian, perluas filter kota, atau reset filter layanan."
          />
        ) : (
          <div className="space-y-6">
            <BranchInteractiveMap branches={query.data ?? []} />
            <div className="grid gap-4 md:grid-cols-2">
              {(query.data ?? []).map((branch) => (
                <PublicBranchCard key={branch.id} branch={branch} />
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
