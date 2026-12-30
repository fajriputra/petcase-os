import { AlertCircle, Home, LockKeyhole, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import {
  AnimatedLostPuppyScene,
  AnimatedRestingCatScene,
} from '@/components/illustrations/pet-status-illustrations';
import { ApiClientError } from '@/lib/api-client';
import { Button } from './button';

/**
 * Status galat yang membedakan 403 (akses), 404 (tidak ditemukan), dan 5xx/jaringan
 * dengan ilustrasi anabul beranimasi ala aplikasi mobile Pawsnora.
 */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const apiErr = error instanceof ApiClientError ? error : null;
  const forbidden = Boolean(apiErr?.isForbidden);
  const notFound = Boolean(apiErr && apiErr.status === 404);
  const serverOrNetwork = Boolean(
    !forbidden && !notFound && (!apiErr || apiErr.status >= 500 || apiErr.status === 0),
  );

  const badgeLabel = notFound
    ? '404 · TIDAK DITEMUKAN'
    : serverOrNetwork
      ? apiErr && apiErr.status >= 500
        ? `${apiErr.status} · LAYANAN SEDANG DIPULIHKAN`
        : 'KENDALA KONEKSI SEMENTARA'
      : null;

  const title = forbidden
    ? 'Anda tidak memiliki akses ke bagian ini'
    : notFound
      ? 'Data atau halaman tidak ditemukan'
      : serverOrNetwork
        ? 'Sebentar ya, layanan sedang memulihkan diri'
        : 'Data belum dapat dimuat';

  const message = forbidden
    ? 'Hubungi pemilik atau manajer bisnis bila Anda memerlukan izin tambahan.'
    : notFound
      ? apiErr?.message || 'Tautan atau data yang Anda buka mungkin sudah tidak aktif atau dipindahkan.'
      : serverOrNetwork
        ? 'Terjadi gangguan sementara pada koneksi atau layanan kami. Data Anda tetap aman — silakan coba muat ulang beberapa saat lagi.'
        : apiErr
          ? apiErr.message
          : 'Periksa koneksi Anda lalu coba lagi.';

  return (
    <div className="rounded-2xl border border-line bg-white px-6 py-10 text-center">
      {notFound ? (
        <AnimatedLostPuppyScene size="sm" className="mb-2" />
      ) : serverOrNetwork ? (
        <AnimatedRestingCatScene size="sm" className="mb-2" />
      ) : (
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-paper-deep text-ink-soft">
          {forbidden ? <LockKeyhole className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
        </div>
      )}

      {badgeLabel && (
        <span
          className={
            notFound
              ? 'inline-flex items-center rounded-full bg-forest-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-forest-700'
              : 'inline-flex items-center rounded-full bg-clay-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-clay-600'
          }
        >
          {badgeLabel}
        </span>
      )}

      <p className="mt-2.5 font-display text-lg text-ink">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-mute">{message}</p>

      {!forbidden && (onRetry || notFound) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {onRetry && !notFound && (
            <Button
              variant="secondary"
              size="sm"
              iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={onRetry}
            >
              Coba lagi
            </Button>
          )}
          {notFound && (
            <Link
              href="/"
              className="touch-press inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
            >
              <Home className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Kembali ke Beranda</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
