'use client';

import {
  ArrowRight,
  Building2,
  HeartHandshake,
  LocateFixed,
  Search,
  ShieldCheck,
  Siren,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { toast } from '@/stores/toast.store';
import { HOME_CATEGORY_SHORTCUTS } from './home.constants';

/**
 * Hero editorial asimetris khas PetCare OS:
 * latar kertas hangat (paper) di kiri dengan pencarian terpadu + kartu bento hijau gelap & aksen tanah liat di kanan.
 */
export function HomeHeroSection({
  onCoordsDetected,
}: {
  onCoordsDetected: (coords: { lat: number; lng: number }) => void;
}) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [cityQuery, setCityQuery] = useState('');
  const [locating, setLocating] = useState(false);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (searchQuery.trim()) qs.set('q', searchQuery.trim());
    if (cityQuery.trim()) qs.set('city', cityQuery.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    router.push(`/discover${suffix}`);
  }

  function handleUseGps() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Peramban tidak mendukung deteksi lokasi GPS.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onCoordsDetected({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        toast.success('Lokasi terdeteksi! Mitra terdekat ditampilkan di bawah.');
        const el = document.getElementById('mitra-terdekat');
        el?.scrollIntoView({ behavior: 'smooth' });
      },
      () => {
        setLocating(false);
        toast.error('Izin lokasi belum diberikan atau GPS tidak aktif.');
      },
    );
  }

  return (
    <section className="relative overflow-hidden border-b border-line bg-paper">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:py-16">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.9fr)] lg:items-stretch">
          {/* Kolom Kiri — Editorial Hangat + Pencarian Langsung */}
          <div className="flex flex-col justify-between animate-fade-up">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-clay-500/30 bg-clay-50 px-3.5 py-1 text-xs font-semibold text-clay-600">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>PetCare OS · Ekosistem Digital Perawatan Hewan Indonesia</span>
              </div>

              <h1 className="mt-5 font-display text-[36px] leading-[1.08] tracking-tight text-ink sm:text-[48px] lg:text-[52px]">
                Temukan layanan hewan terpercaya, atau jalankan bisnis pet care lebih presisi.
              </h1>

              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink-soft sm:text-base">
                Menghubungkan pemilik hewan dengan klinik, IGD 24 jam, petshop, grooming, dan pet
                hotel terdekat—sekaligus menghadirkan sistem operasional multi-cabang hingga rumah
                sakit hewan.
              </p>

              {/* Bilah Pencarian Direktori */}
              <form
                onSubmit={handleSearch}
                className="mt-7 rounded-2xl border border-line-strong bg-white p-2 shadow-sm sm:p-2.5"
              >
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)_auto]">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari klinik, petshop, vaksin, atau grooming…"
                      aria-label="Cari layanan atau mitra"
                      className="h-11 w-full rounded-xl border border-transparent bg-paper/70 pl-10 pr-3 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="Kota / wilayah…"
                    aria-label="Filter kota"
                    className="h-11 w-full rounded-xl border border-transparent bg-paper/70 px-3.5 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:bg-white focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      loading={locating}
                      onClick={handleUseGps}
                      iconLeft={<LocateFixed className="h-4 w-4" />}
                      className="h-11 flex-1 sm:flex-none"
                    >
                      Terdekat
                    </Button>
                    <Button
                      type="submit"
                      size="md"
                      iconRight={<ArrowRight className="h-4 w-4" />}
                      className="h-11 flex-1 sm:flex-none"
                    >
                      Cari
                    </Button>
                  </div>
                </div>
              </form>
            </div>

            {/* 2 Kartu Pintu Masuk Cepat Bawah Hero */}
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <Link
                href="/auth/register?type=pet_parent"
                className="group flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3.5 transition-all hover:border-forest-600"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-clay-50 text-clay-600">
                    <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink">Pemilik Hewan</p>
                    <p className="text-xs text-ink-soft">Buku vaksin, booking & belanja</p>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-ink-mute transition-transform group-hover:translate-x-0.5 group-hover:text-forest-700"
                  aria-hidden="true"
                />
              </Link>

              <Link
                href="/auth/register?type=business"
                className="group flex items-center justify-between gap-3 rounded-xl border border-forest-700/30 bg-forest-50/70 px-4 py-3.5 transition-all hover:border-forest-700"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest-700 text-white">
                    <Building2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink">Pelaku Usaha Pet Care</p>
                    <p className="text-xs text-ink-soft">Uji coba gratis 14 hari · Multi-cabang</p>
                  </div>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-forest-700 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </div>

          {/* Kolom Kanan — Kartu Bento Botani Gelap (Ikonik PetCare OS) */}
          <div className="bg-ruled flex flex-col justify-between rounded-2xl border border-forest-900 bg-forest-950 p-5 text-paper shadow-sm sm:p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-forest-200">
                  Akses Cepat Layanan
                </p>
                <Link
                  href="/emergency"
                  className="inline-flex items-center gap-1 rounded-full bg-danger-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-danger-500"
                >
                  <Siren className="h-3 w-3" aria-hidden="true" />
                  <span>IGD 24 Jam</span>
                </Link>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {HOME_CATEGORY_SHORTCUTS.map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <Link
                      key={cat.id}
                      href={cat.href}
                      className={cn(
                        'group flex flex-col justify-between rounded-xl border p-3.5 transition-all',
                        cat.urgent
                          ? 'border-danger-500/50 bg-danger-600/20 hover:border-danger-500 hover:bg-danger-600/30'
                          : 'border-paper/15 bg-paper/[0.06] hover:border-forest-200/60 hover:bg-paper/10',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-8 w-8 items-center justify-center rounded-lg',
                          cat.urgent
                            ? 'bg-danger-500 text-white'
                            : 'bg-forest-800 text-forest-200 group-hover:bg-forest-700',
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="mt-3">
                        <p className="text-xs font-semibold leading-snug text-paper sm:text-sm">
                          {cat.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-paper/65">{cat.subtitle}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-paper/15 pt-4 text-xs text-paper/75">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-forest-200" aria-hidden="true" />
                <span>Isolasi Tenant & Kepatuhan UU PDP</span>
              </span>
              <span className="font-mono text-[11px] text-forest-200">WIB · WITA · WIT</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
