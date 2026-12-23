'use client';

import { useQuery } from '@tanstack/react-query';
import { LocateFixed, LocateOff, Siren } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import type { SelectOption } from '@/components/ui/select.types';
import { useAutoGpsLocation } from '@/hooks/use-auto-gps';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest } from '@/lib/api-client';
import type { PublicDirectoryBranch } from './public.types';
import { PublicBranchCard } from './public-branch-card';
import { PublicNavbar } from './public-navbar';

const EMERGENCY_PAGE_SIZE_OPTIONS: readonly SelectOption[] = [
  { value: '4', label: '4 / halaman' },
  { value: '8', label: '8 / halaman' },
  { value: '12', label: '12 / halaman' },
];

export function EmergencyDirectoryView() {
  const { coords, locating, requestLocation, clearGps } = useAutoGpsLocation();
  const [city, setCity] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(4);
  const debouncedCity = useDebouncedValue(city, 350);

  useEffect(() => {
    setPage(1);
  }, [debouncedCity, coords]);

  const query = useQuery({
    queryKey: ['public', 'emergency', { city: debouncedCity, coords }],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (debouncedCity.trim()) qs.set('city', debouncedCity.trim());
      if (coords) {
        qs.set('lat', String(coords.lat));
        qs.set('lng', String(coords.lng));
      }
      return (await apiRequest<PublicDirectoryBranch[]>(`/public/emergency?${qs.toString()}`)).data;
    },
  });

  const allBranches = query.data ?? [];
  const totalPages = Math.max(1, Math.ceil(allBranches.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedBranches = allBranches.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <section className="rounded-2xl border border-danger-500/35 bg-white p-6 shadow-xs sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-danger-50 px-3 py-1 text-xs font-semibold text-danger-600">
                <Siren className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Layanan Darurat Veteriner</span>
              </div>
              <h1 className="mt-2 font-display text-3xl tracking-tight text-ink">
                Pencari Klinik Hewan Darurat & IGD 24 Jam
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-ink-soft">
                Daftar fasilitas klinik dan rumah sakit hewan yang menandai kesiapan IGD. Hubungi
                cabang terlebih dahulu sebelum berangkat agar tim jaga bersiap.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="danger"
                loading={locating}
                iconLeft={<LocateFixed className="h-4 w-4" />}
                onClick={() =>
                  requestLocation({
                    successMessage: 'Lokasi terdeteksi. Klinik IGD diurutkan dari jarak terdekat.',
                  })
                }
              >
                {coords ? 'GPS Aktif · Perbarui' : 'Cari IGD terdekat'}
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

          <div className="mt-5 max-w-md">
            <Input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ketik nama kota untuk menyaring klinik IGD…"
            />
          </div>
        </section>

        <Alert tone="warn">
          Untuk kasus sesak napas berat, perdarahan aktif, kejang, atau dugaan keracunan, segera
          hubungi nomor telepon cabang IGD terdekat sambil menuju lokasi.
        </Alert>

        {query.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : allBranches.length === 0 ? (
          <EmptyState
            icon={<Siren className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada klinik IGD terdaftar di wilayah ini"
            description="Kosongkan filter kota untuk melihat seluruh klinik IGD yang tersedia."
          />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              {pagedBranches.map((branch) => (
                <PublicBranchCard key={branch.id} branch={branch} highlightEmergency />
              ))}
            </div>
            <div className="overflow-hidden rounded-2xl border border-line bg-white">
              <TablePagination
                currentPage={safePage}
                totalPages={totalPages}
                totalItems={allBranches.length}
                pageSize={pageSize}
                pageSizeOptions={EMERGENCY_PAGE_SIZE_OPTIONS}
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
    </div>
  );
}
