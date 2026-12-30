'use client';

import { ArrowLeft, Compass, Home, RefreshCw, Siren } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AnimatedLostPuppyScene,
  AnimatedRestingCatScene,
} from '@/components/illustrations/pet-status-illustrations';
import { Button } from '@/components/ui/button';
import { Wordmark } from '@/components/ui/wordmark';

interface StatusPageShellProps {
  variant: '404' | '5xx';
  codeLabel?: string;
  title?: string;
  description?: string;
  referenceId?: string | null;
  onRetry?: () => void;
}

/**
 * Halaman status 404 & 5xx penuh bernuansa anabul Pawsnora (selaras dengan animasi aplikasi mobile).
 */
export function StatusPageShell({
  variant,
  codeLabel,
  title,
  description,
  referenceId,
  onRetry,
}: StatusPageShellProps) {
  const router = useRouter();
  const isNotFound = variant === '404';

  const resolvedCode =
    codeLabel ?? (isNotFound ? '404 · HALAMAN TIDAK DITEMUKAN' : '500 · LAYANAN SEDANG DIPULIHKAN');
  const resolvedTitle =
    title ??
    (isNotFound
      ? 'Waduh, jejak anabulnya tidak ketemu di sini'
      : 'Sebentar ya, sistem kami sedang istirahat sejenak');
  const resolvedDescription =
    description ??
    (isNotFound
      ? 'Halaman yang Anda tuju mungkin sudah dipindahkan, berubah alamat, atau cabang/tautan tersebut sudah tidak aktif.'
      : 'Terjadi kendala sementara di layanan kami. Data Anda tetap aman — silakan muat ulang beberapa saat lagi atau kembali ke beranda.');

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-paper px-4 py-8 sm:px-6">
      {/* Dekorasi latar lembut */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-forest-50/75 to-transparent"
      />

      {/* Brand Header */}
      <header className="relative z-10 mx-auto flex w-full max-w-2xl items-center justify-center pt-1">
        <Link
          href="/"
          className="inline-flex items-center rounded-xl px-3 py-1.5 transition-opacity hover:opacity-85"
          aria-label="Kembali ke Beranda Pawsnora"
        >
          <Wordmark />
        </Link>
      </header>

      {/* Kartu Utama */}
      <main className="relative z-10 mx-auto my-8 w-full max-w-xl animate-fade-up">
        <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
          <div
            className={
              isNotFound
                ? 'h-1.5 w-full bg-gradient-to-r from-forest-700 via-forest-500 to-clay-500'
                : 'h-1.5 w-full bg-gradient-to-r from-clay-500 via-warn-600 to-forest-700'
            }
          />

          <div className="px-6 py-8 text-center sm:px-10 sm:py-10">
            <div className="mb-3">
              {isNotFound ? <AnimatedLostPuppyScene size="lg" /> : <AnimatedRestingCatScene size="lg" />}
            </div>

            <span
              className={
                isNotFound
                  ? 'inline-flex items-center gap-1.5 rounded-full bg-forest-50 px-3 py-1 font-mono text-[11px] font-semibold tracking-wider text-forest-700'
                  : 'inline-flex items-center gap-1.5 rounded-full bg-clay-50 px-3 py-1 font-mono text-[11px] font-semibold tracking-wider text-clay-600'
              }
            >
              {resolvedCode}
            </span>

            <h1 className="mt-4 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {resolvedTitle}
            </h1>

            <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-ink-soft">
              {resolvedDescription}
            </p>

            {referenceId && (
              <p className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper/70 px-3 py-1 font-mono text-[11px] text-ink-mute">
                <span>Kode referensi:</span>
                <span className="font-semibold text-ink">{referenceId}</span>
              </p>
            )}

            <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
              {isNotFound ? (
                <>
                  <Link
                    href="/"
                    className="touch-press inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-forest-800"
                  >
                    <Home className="h-4 w-4" aria-hidden="true" />
                    <span>Kembali ke Beranda</span>
                  </Link>
                  <Link
                    href="/discover"
                    className="touch-press inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-paper-deep"
                  >
                    <Compass className="h-4 w-4 text-forest-700" aria-hidden="true" />
                    <span>Cari Klinik &amp; Petshop</span>
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    iconLeft={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => router.back()}
                  >
                    Halaman Sebelumnya
                  </Button>
                </>
              ) : (
                <>
                  {onRetry && (
                    <Button
                      type="button"
                      variant="primary"
                      iconLeft={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
                      onClick={onRetry}
                    >
                      Coba Muat Ulang
                    </Button>
                  )}
                  <Link
                    href="/"
                    className="touch-press inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-paper-deep"
                  >
                    <Home className="h-4 w-4 text-forest-700" aria-hidden="true" />
                    <span>Kembali ke Beranda</span>
                  </Link>
                  <Link
                    href="/emergency"
                    className="touch-press inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-danger-100 bg-danger-50 px-4 text-sm font-medium text-danger-600 transition-colors hover:bg-danger-100/70"
                  >
                    <Siren className="h-4 w-4" aria-hidden="true" />
                    <span>IGD 24 Jam</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Footer Ringkas */}
      <footer className="relative z-10 mx-auto w-full max-w-2xl pb-1 text-center text-xs text-ink-mute">
        Pawsnora · Ekosistem Perawatan &amp; Layanan Kesehatan Hewan Indonesia
      </footer>
    </div>
  );
}
