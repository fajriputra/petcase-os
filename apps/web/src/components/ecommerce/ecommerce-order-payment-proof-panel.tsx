'use client';

import { AlertTriangle, CheckCircle2, ExternalLink, ImageOff, X, ZoomIn } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import type { EcommerceOrderPaymentProofPanelProps } from './ecommerce.types';

export function EcommerceOrderPaymentProofPanel({
  orderNumber,
  proofUrl,
  uploadedAt,
  note,
  isCancelled = false,
  canVerifyPaid,
  verifying,
  onConfirmPaid,
}: EcommerceOrderPaymentProofPanelProps) {
  const fullUrl = resolveApiMediaUrl(proofUrl) ?? proofUrl;
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [fullUrl]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  const showVerifyAction = canVerifyPaid && !isCancelled;

  return (
    <>
      <div
        className={cn(
          'mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3',
          isCancelled
            ? 'border-warn-500/40 bg-warn-50/60'
            : 'border-forest-200 bg-forest-50/55',
        )}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-line bg-white transition-transform hover:scale-[1.03]"
            aria-label={`Perbesar bukti pembayaran ${orderNumber}`}
          >
            {imgError ? (
              <div className="flex h-full w-full items-center justify-center bg-paper text-ink-mute">
                <ImageOff className="h-5 w-5" aria-hidden="true" />
              </div>
            ) : (
              <img
                src={fullUrl}
                alt={`Bukti bayar ${orderNumber}`}
                onError={() => setImgError(true)}
                className={cn('h-full w-full object-cover', isCancelled && 'opacity-75 grayscale-[25%]')}
              />
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-ink/35 text-white opacity-0 transition-opacity group-hover:opacity-100">
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>

          <div className="text-xs">
            {isCancelled ? (
              <p className="inline-flex items-center gap-1.5 font-semibold text-warn-800">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn-600" aria-hidden="true" />
                <span>
                  Arsip bukti bayar sebelum dibatalkan — periksa pengembalian dana jika transfer
                  sudah masuk
                </span>
              </p>
            ) : (
              <p className="font-semibold text-forest-900">Bukti Pembayaran QRIS Statis Diunggah</p>
            )}
            {note && <p className="mt-0.5 text-ink-soft">Catatan pengirim: {note}</p>}
            {uploadedAt && (
              <p className="text-[11px] text-ink-mute">Diunggah {formatDateTime(uploadedAt)}</p>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className={cn(
                  'inline-flex items-center gap-1 text-[11px] font-semibold hover:underline',
                  isCancelled ? 'text-warn-800' : 'text-forest-700',
                )}
              >
                <ZoomIn className="h-3 w-3" aria-hidden="true" />
                <span>Perbesar bukti bayar</span>
              </button>
              <a
                href={fullUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-soft hover:text-ink hover:underline"
              >
                <span>Buka tab baru</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        {showVerifyAction && (
          <Button
            size="sm"
            loading={verifying}
            iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
            onClick={onConfirmPaid}
          >
            Verifikasi &amp; Konfirmasi Lunas
          </Button>
        )}
      </div>

      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau bukti pembayaran ${orderNumber}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxOpen(false);
          }}
        >
          <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <p className="font-mono text-xs font-semibold text-ink">
                  Bukti Bayar · {orderNumber}
                </p>
                {note && <p className="text-[11px] text-ink-soft">Pengirim: {note}</p>}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={fullUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-paper/60 px-2.5 py-1 text-xs font-medium text-ink hover:bg-paper-deep"
                >
                  <span>Tab Baru</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="Tutup pratinjau"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-mute hover:bg-paper-deep hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center overflow-auto bg-paper/50 p-4">
              {imgError ? (
                <div className="py-12 text-center text-xs text-ink-mute">
                  <ImageOff className="mx-auto mb-2 h-8 w-8" aria-hidden="true" />
                  <p>Gambar bukti bayar tidak dapat dimuat langsung. Coba klik &ldquo;Tab Baru&rdquo;.</p>
                </div>
              ) : (
                <img
                  src={fullUrl}
                  alt={`Bukti bayar ${orderNumber}`}
                  onError={() => setImgError(true)}
                  className="max-h-[68vh] w-auto rounded-lg border border-line bg-white object-contain shadow-xs"
                />
              )}
            </div>
            {showVerifyAction && (
              <div className="flex items-center justify-end gap-2 border-t border-line bg-white px-4 py-3">
                <Button size="sm" variant="secondary" onClick={() => setLightboxOpen(false)}>
                  Tutup
                </Button>
                <Button
                  size="sm"
                  loading={verifying}
                  iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
                  onClick={() => {
                    onConfirmPaid();
                    setLightboxOpen(false);
                  }}
                >
                  Verifikasi &amp; Konfirmasi Lunas
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
