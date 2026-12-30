'use client';

import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  PackageSearch,
  QrCode,
  ShoppingBag,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/panel';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type {
  DeliveryMethod,
  StorefrontOrder,
  StorefrontOrderPaymentInstruction,
  StorefrontPaymentMethod,
} from './public.types';
import { StorefrontPaymentProofUploader } from './storefront-payment-proof-uploader';

const PAID_OR_PROGRESS_STATUSES = new Set([
  'PAID',
  'PACKING',
  'READY_FOR_PICKUP',
  'SHIPPED',
  'COMPLETED',
]);

export interface ActiveOrderSummaryView {
  orderNumber: string;
  customerPhone?: string | null;
  totalAmount: string;
  deliveryMethod?: DeliveryMethod;
  paymentMethod?: StorefrontPaymentMethod;
  voucherCode?: string | null;
  discountAmount?: string | null;
}

export interface StorefrontOrderPaymentModalProps {
  open: boolean;
  order: ActiveOrderSummaryView;
  liveStatus: string | null;
  liveInstruction: StorefrontOrderPaymentInstruction | null;
  onCloseTemporary: () => void;
  onFinishAndDismiss: () => void;
  onProofUploaded?: (updated: StorefrontOrder) => void;
}

/**
 * Modal Fokus Pembayaran & Konfirmasi Pesanan 3 Tahap:
 * 1. Menunggu Pembayaran (QRIS langsung tampil di tengah layar tanpa scroll)
 * 2. Bukti Terkirim (QRIS dilipat otomatis, fokus status menunggu verifikasi kasir real-time)
 * 3. Lunas / Siap Diproses (tombol jelas: Lacak Pesanan & Selesai / Belanja Lagi — tidak nyangkut di atas form)
 */
export function StorefrontOrderPaymentModal({
  open,
  order,
  liveStatus,
  liveInstruction,
  onCloseTemporary,
  onFinishAndDismiss,
  onProofUploaded,
}: StorefrontOrderPaymentModalProps) {
  const [copied, setCopied] = useState(false);
  const [showQrAgain, setShowQrAgain] = useState(false);

  const isPaidOrProgress = liveStatus !== null && PAID_OR_PROGRESS_STATUSES.has(liveStatus);
  const isCancelled = liveStatus === 'CANCELLED';
  const effectivePayMethod =
    liveInstruction?.payment_method ?? order.paymentMethod ?? 'PAY_ON_DELIVERY';
  const isPayOnDelivery = effectivePayMethod === 'PAY_ON_DELIVERY';
  const hasUploadedProof = Boolean(liveInstruction?.payment_proof_url);

  // Tutup dengan tombol Esc
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isPaidOrProgress || isCancelled || isPayOnDelivery) {
          onFinishAndDismiss();
        } else {
          onCloseTemporary();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCancelled, isPaidOrProgress, isPayOnDelivery, onCloseTemporary, onFinishAndDismiss, open]);

  if (!open) return null;

  const currentStage = isPaidOrProgress || isPayOnDelivery ? 3 : hasUploadedProof ? 2 : 1;

  function handleCopyOrderNumber() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(order.orderNumber);
      setCopied(true);
      toast.success(`Nomor pesanan ${order.orderNumber} disalin.`);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pembayaran pesanan ${order.orderNumber}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (isPaidOrProgress || isCancelled || isPayOnDelivery) {
            onFinishAndDismiss();
          } else {
            onCloseTemporary();
          }
        }
      }}
    >
      <div className="relative flex max-h-[92vh] w-full max-w-lg animate-scale-in flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-xl">
        {/* Garis aksen atas */}
        <div
          className={cn(
            'h-1.5 w-full shrink-0',
            isCancelled
              ? 'bg-danger-500'
              : isPaidOrProgress || isPayOnDelivery
                ? 'bg-gradient-to-r from-ok-600 via-forest-600 to-forest-700'
                : 'bg-gradient-to-r from-forest-700 via-forest-500 to-clay-500',
          )}
        />

        {/* Header Modal */}
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-forest-700">
              {isCancelled
                ? 'Pesanan Dibatalkan'
                : isPaidOrProgress
                  ? 'Pembayaran Terverifikasi Lunas'
                  : isPayOnDelivery
                    ? 'Pesanan Berhasil Dibuat'
                    : hasUploadedProof
                      ? 'Menunggu Verifikasi Kasir'
                      : 'Selesaikan Pembayaran'}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="font-mono text-base font-bold text-ink">{order.orderNumber}</span>
              <button
                type="button"
                onClick={handleCopyOrderNumber}
                className="inline-flex items-center gap-1 rounded-md border border-line bg-paper/70 px-2 py-0.5 text-[11px] font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-ok-600" aria-hidden="true" />
                    <span>Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Salin</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={
              isPaidOrProgress || isCancelled || isPayOnDelivery
                ? onFinishAndDismiss
                : onCloseTemporary
            }
            aria-label="Tutup jendela pembayaran"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-mute transition-colors hover:bg-paper-deep hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Isi Modal Scrollable */}
        <div className="overflow-y-auto px-5 py-5">
          {/* Indikator 3 Tahap untuk QRIS */}
          {!isCancelled && !isPayOnDelivery && (
            <div className="mb-5 grid grid-cols-3 gap-2 text-center text-[11px]">
              {[
                { step: 1, label: 'Scan QRIS' },
                {
                  step: 2,
                  label: effectivePayMethod === 'QRIS_STATIC' ? 'Kirim Bukti' : 'Verifikasi',
                },
                { step: 3, label: 'Lunas' },
              ].map((item) => {
                const done = currentStage > item.step || (item.step === 3 && currentStage === 3);
                const active = currentStage === item.step && !done;
                return (
                  <div
                    key={item.step}
                    className={cn(
                      'rounded-lg border px-2 py-1.5 font-medium transition-colors',
                      done
                        ? 'border-forest-200 bg-forest-50 text-forest-800'
                        : active
                          ? 'border-clay-500/40 bg-clay-50 text-clay-600'
                          : 'border-line bg-paper/40 text-ink-mute',
                    )}
                  >
                    <span className="font-mono font-bold">{item.step}.</span> {item.label}
                  </div>
                );
              })}
            </div>
          )}

          {/* Ringkasan Nominal */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper/45 px-4 py-3">
            <div>
              <p className="text-[11px] font-medium text-ink-mute">Total Pembayaran</p>
              <p className="font-mono text-xl font-bold text-ink">
                {formatMoney(liveInstruction?.amount ?? order.totalAmount)}
              </p>
            </div>
            <div className="text-right">
              {order.voucherCode && Number(order.discountAmount ?? 0) > 0 && (
                <p className="font-mono text-[11px] font-semibold text-forest-700">
                  Hemat {formatMoney(order.discountAmount ?? '0')} ({order.voucherCode})
                </p>
              )}
              <Badge
                tone={
                  isCancelled
                    ? 'danger'
                    : isPaidOrProgress
                      ? 'ok'
                      : isPayOnDelivery
                        ? 'forest'
                        : 'warn'
                }
              >
                {isCancelled
                  ? 'Dibatalkan / Kedaluwarsa'
                  : isPaidOrProgress
                    ? 'Terverifikasi Lunas'
                    : isPayOnDelivery
                      ? 'Bayar di Lokasi / Saat Terima'
                      : hasUploadedProof
                        ? 'Menunggu Verifikasi Kasir'
                        : 'Menunggu Pembayaran (Realtime)'}
              </Badge>
            </div>
          </div>

          {/* KONTEN BERDASARKAN TAHAP */}
          {isCancelled ? (
            <div className="space-y-4 rounded-xl border border-danger-200 bg-danger-50/70 p-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger-100 text-danger-600">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-lg font-semibold text-ink">
                  Pesanan dibatalkan atau kedaluwarsa
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                  Kode pembayaran QRIS sudah tidak berlaku. Anda dapat menutup jendela ini dan
                  membuat pesanan baru kapan saja.
                </p>
              </div>
              <Button type="button" onClick={onFinishAndDismiss} className="w-full">
                Tutup &amp; Buat Pesanan Baru
              </Button>
            </div>
          ) : isPaidOrProgress ? (
            <div className="space-y-4 rounded-xl border border-forest-200 bg-forest-50/45 p-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ok-50 text-ok-600 ring-4 ring-ok-50/70">
                <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-xl font-semibold text-ink">
                  Pembayaran Terverifikasi Lunas!
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                  Terima kasih! Pesanan <strong className="font-mono">{order.orderNumber}</strong>{' '}
                  sudah masuk antrean proses cabang. Pantau status pengemasan dan pengambilan/kurir
                  di Portal Pelanggan.
                </p>
              </div>
              <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
                <Link
                  href={`/portal?order=${encodeURIComponent(order.orderNumber)}`}
                  onClick={onFinishAndDismiss}
                  className="touch-press inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-forest-800"
                >
                  <PackageSearch className="h-4 w-4" aria-hidden="true" />
                  <span>Lacak Pesanan</span>
                </Link>
                <Button
                  type="button"
                  variant="secondary"
                  iconLeft={<ShoppingBag className="h-4 w-4" />}
                  onClick={onFinishAndDismiss}
                  className="flex-1"
                >
                  Selesai &amp; Belanja Lagi
                </Button>
              </div>
            </div>
          ) : isPayOnDelivery ? (
            <div className="space-y-4 rounded-xl border border-forest-200 bg-forest-50/40 p-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-forest-100 text-forest-700">
                <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-xl font-semibold text-ink">
                  Pesanan Berhasil Dibuat!
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                  Simpan nomor pesanan <strong className="font-mono">{order.orderNumber}</strong>.
                  Pembayaran dilakukan langsung saat Anda mengambil di kasir atau saat kurir tiba.
                </p>
              </div>
              <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
                <Link
                  href={`/portal?order=${encodeURIComponent(order.orderNumber)}`}
                  onClick={onFinishAndDismiss}
                  className="touch-press inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-forest-800"
                >
                  <PackageSearch className="h-4 w-4" aria-hidden="true" />
                  <span>Lacak Pesanan</span>
                </Link>
                <Button
                  type="button"
                  variant="secondary"
                  iconLeft={<ShoppingBag className="h-4 w-4" />}
                  onClick={onFinishAndDismiss}
                  className="flex-1"
                >
                  Selesai &amp; Belanja Lagi
                </Button>
              </div>
            </div>
          ) : (
            /* TAHAP 1 (Scan QRIS) & TAHAP 2 (Bukti Terkirim) */
            <div className="space-y-4">
              {(!hasUploadedProof || showQrAgain) && (
                <div className="space-y-3 rounded-xl border border-line bg-paper/40 p-4 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <QrCode className="h-4 w-4 text-forest-700" aria-hidden="true" />
                    <p className="text-sm font-semibold text-ink">
                      {effectivePayMethod === 'QRIS_DYNAMIC'
                        ? 'Scan QRIS Dinamis untuk Membayar'
                        : 'Scan QRIS Statis Cabang'}
                    </p>
                  </div>

                  {liveInstruction?.qr_string ? (
                    <div className="flex justify-center">
                      <QrCodeImage
                        value={liveInstruction.qr_string}
                        size={196}
                        alt={`QRIS Pesanan ${order.orderNumber}`}
                      />
                    </div>
                  ) : liveInstruction?.static_qris_url ? (
                    <div className="flex justify-center">
                      <img
                        src={liveInstruction.static_qris_url}
                        alt="QRIS Statis Cabang"
                        className="max-h-56 rounded-lg border border-line bg-white p-2"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-ink-soft">
                      Memuat kode QRIS cabang… Jika belum tampil, hubungi kasir cabang.
                    </p>
                  )}

                  {liveInstruction?.payment_reference && (
                    <p className="font-mono text-[11px] text-ink-mute">
                      Ref: {liveInstruction.payment_reference}
                    </p>
                  )}
                </div>
              )}

              {hasUploadedProof && (
                <button
                  type="button"
                  onClick={() => setShowQrAgain((prev) => !prev)}
                  className="flex w-full items-center justify-between rounded-lg border border-line bg-paper/40 px-3.5 py-2 text-xs font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <QrCode className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                    <span>{showQrAgain ? 'Sembunyikan kode QRIS' : 'Lihat ulang kode QRIS'}</span>
                  </span>
                  {showQrAgain ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              )}

              {effectivePayMethod === 'QRIS_STATIC' && (
                <StorefrontPaymentProofUploader
                  orderNumber={order.orderNumber}
                  customerPhone={order.customerPhone}
                  existingProofUrl={liveInstruction?.payment_proof_url}
                  existingProofUploadedAt={liveInstruction?.payment_proof_uploaded_at}
                  existingProofNote={liveInstruction?.payment_proof_note}
                  onUploaded={onProofUploaded}
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <Link
                  href={`/portal?order=${encodeURIComponent(order.orderNumber)}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-forest-700 hover:underline"
                >
                  <PackageSearch className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Lacak di Portal</span>
                </Link>
                <Button type="button" size="sm" variant="ghost" onClick={onCloseTemporary}>
                  Tutup Sementara
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Bar ringkas tahan-refresh di bagian atas tab toko saat ada pesanan aktif (modal ditutup sementara / setelah F5).
 */
export function StorefrontActiveOrderBanner({
  order,
  liveStatus,
  hasUploadedProof,
  onOpenModal,
  onDismiss,
}: {
  order: ActiveOrderSummaryView;
  liveStatus: string | null;
  hasUploadedProof: boolean;
  onOpenModal: () => void;
  onDismiss: () => void;
}) {
  const isPaidOrProgress = liveStatus !== null && PAID_OR_PROGRESS_STATUSES.has(liveStatus);
  const isCancelled = liveStatus === 'CANCELLED';

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 shadow-xs',
        isCancelled
          ? 'border-danger-200 bg-danger-50/75 text-danger-800'
          : isPaidOrProgress
            ? 'border-forest-200 bg-forest-50/75 text-forest-900'
            : 'border-warn-600/30 bg-warn-50/80 text-ink',
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {isCancelled ? (
          <AlertTriangle className="h-4 w-4 shrink-0 text-danger-600" aria-hidden="true" />
        ) : isPaidOrProgress ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-ok-600" aria-hidden="true" />
        ) : (
          <Clock className="h-4 w-4 shrink-0 text-warn-600" aria-hidden="true" />
        )}
        <div className="min-w-0 text-xs sm:text-sm">
          <span className="font-semibold">
            {isCancelled
              ? `Pesanan ${order.orderNumber} dibatalkan / kedaluwarsa`
              : isPaidOrProgress
                ? `Pesanan ${order.orderNumber} terverifikasi LUNAS!`
                : hasUploadedProof
                  ? `Pesanan ${order.orderNumber} · Bukti bayar menunggu verifikasi kasir`
                  : `Pesanan ${order.orderNumber} menunggu pembayaran`}
          </span>{' '}
          <span className="font-mono text-xs text-ink-soft">
            ({formatMoney(order.totalAmount)})
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {!isCancelled && (
          <Button
            type="button"
            size="sm"
            variant={isPaidOrProgress ? 'primary' : 'secondary'}
            onClick={onOpenModal}
          >
            {isPaidOrProgress
              ? 'Lihat Detail'
              : hasUploadedProof
                ? 'Lihat Status'
                : 'Lanjutkan Pembayaran'}
          </Button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pemberitahuan pesanan aktif"
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-mute transition-colors hover:bg-white/80 hover:text-ink"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
