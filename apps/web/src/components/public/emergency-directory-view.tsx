'use client';

import { useQuery } from '@tanstack/react-query';
import { LocateFixed, Siren } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { apiRequest } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import type { PublicDirectoryBranch } from './public.types';
import { PublicBranchCard } from './public-branch-card';
import { PublicNavbar } from './public-navbar';

export function EmergencyDirectoryView() {
  const [city, setCity] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const query = useQuery({
    queryKey: ['public', 'emergency', { city, coords }],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (city.trim()) qs.set('city', city.trim());
      if (coords) {
        qs.set('lat', String(coords.lat));
        qs.set('lng', String(coords.lng));
      }
      return (await apiRequest<PublicDirectoryBranch[]>(`/public/emergency?${qs.toString()}`)).data;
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
        toast.success('Lokasi terdeteksi. Klinik IGD diurutkan dari jarak terdekat.');
      },
      () => toast.error('Gagal membaca lokasi GPS.'),
    );
  }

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
            <Button
              type="button"
              variant="danger"
              iconLeft={<LocateFixed className="h-4 w-4" />}
              onClick={detectLocation}
            >
              Cari IGD terdekat
            </Button>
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
        ) : (query.data ?? []).length === 0 ? (
          <EmptyState
            icon={<Siren className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada klinik IGD terdaftar di wilayah ini"
            description="Kosongkan filter kota untuk melihat seluruh klinik IGD yang tersedia."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {(query.data ?? []).map((branch) => (
              <PublicBranchCard key={branch.id} branch={branch} highlightEmergency />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
