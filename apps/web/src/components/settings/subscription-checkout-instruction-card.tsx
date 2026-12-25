'use client';

import { Check, ChevronDown, Clock, Copy, ExternalLink, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SubscriptionCheckoutInstructionCardProps } from '@/components/settings/settings.types';
import { formatCountdown } from '@/components/settings/subscription-checkout.utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/panel';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import { cn } from '@/lib/cn';
import { formatDateTime, formatEnumLabel, formatIdr } from '@/lib/format';
import { toast } from '@/stores/toast.store';

export function SubscriptionCheckoutInstructionCard({
  result,
  methodLabel,
  isProduction,
  cancelling,
  expiring,
  onCancel,
  onExpired,
}: SubscriptionCheckoutInstructionCardProps) {
  const [qrImgFailed, setQrImgFailed] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, Date.parse(result.expires_at) - Date.now()),
  );
  const expiredFiredRef = useRef<string | null>(null);
  const onExpiredRef = useRef(onExpired);
  onExpiredRef.current = onExpired;

  useEffect(() => {
    setQrImgFailed(false);
    setInstructionsOpen(false);
    expiredFiredRef.current = null;

    const targetMs = Date.parse(result.expires_at);
    if (!Number.isFinite(targetMs)) return;

    const tick = () => {
      const diff = Math.max(0, targetMs - Date.now());
      setRemainingMs(diff);
      if (diff <= 0 && expiredFiredRef.current !== result.payment_reference) {
        expiredFiredRef.current = result.payment_reference;
        onExpiredRef.current();
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [result.payment_reference, result.expires_at]);

  const isUrgent = remainingMs > 0 && remainingMs <= 2 * 60 * 1000;
  const isQrMethod = result.payment_method === 'QRIS' || result.payment_method === 'GOPAY';
  const isRetailStore =
    result.payment_method === 'CSTORE_ALFAMART' || result.payment_method === 'CSTORE_INDOMARET';
  const isShopeePay = result.payment_method === 'SHOPEEPAY';

  const envBadgeLabel =
    result.mode === 'LIVE'
      ? isProduction
        ? 'Midtrans Produksi'
        : 'Midtrans Sandbox'
      : 'Midtrans Simulasi';

  const instructions =
    result.instructions && result.instructions.length > 0
      ? result.instructions
      : [
          'Selesaikan pembayaran sesuai metode dan nominal yang tertera sebelum waktu habis.',
          'Paket langganan Pawsnora Anda akan aktif otomatis segera setelah pembayaran diterima (Settlement).',
        ];

  const handleCopy = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(`${label} berhasil disalin.`);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      toast.error('Gagal menyalin otomatis. Silakan blok dan salin secara manual.');
    }
  };

  return (
    <div className="mt-4 space-y-4 rounded-xl border border-forest-700/25 bg-forest-50/40 p-4 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p className="font-semibold text-ink">
            {methodLabel || formatEnumLabel(result.payment_method)}
          </p>
          <p className="font-mono text-xs text-ink-soft">
            Order: {result.order_id || result.payment_reference}
            {result.order_id && result.order_id !== result.payment_reference
              ? ` · Ref: ${result.payment_reference}`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={isUrgent || remainingMs <= 0 ? 'danger' : 'warn'}>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Clock className="h-3 w-3" />
              {remainingMs <= 0
                ? expiring
                  ? 'Mengakhiri tagihan…'
                  : 'Waktu habis'
                : `Sisa waktu ${formatCountdown(remainingMs)}`}
            </span>
          </Badge>
          <Badge tone={result.mode === 'LIVE' && isProduction ? 'ok' : 'forest'}>
            {envBadgeLabel}
          </Badge>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-3.5 py-2.5">
        <div className="space-y-0.5">
          <p className="text-xs text-ink-mute">Total tagihan</p>
          <p className="font-mono text-lg font-bold tabular-nums text-ink">
            {formatIdr(result.amount)}
          </p>
          {Number(result.proration_credit ?? 0) > 0 && (
            <p className="text-[11px] font-medium text-forest-700">
              Harga paket {formatIdr(result.base_amount ?? result.amount)} · Potongan kredit prorata{' '}
              -{formatIdr(result.proration_credit ?? 0)}
            </p>
          )}
        </div>
        <div className="text-left text-xs text-ink-soft sm:text-right">
          <p>
            {result.plan_name ? `Paket ${result.plan_name}` : 'Langganan Pawsnora'}
            {result.billing_interval
              ? ` · ${result.billing_interval === 'YEARLY' ? 'Tahunan' : 'Bulanan'}`
              : ''}
          </p>
          <p className="mt-0.5">Batas bayar: {formatDateTime(result.expires_at)}</p>
        </div>
      </div>

      <div className="space-y-3">
        {isQrMethod && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-white p-4 text-center">
            {result.qr_image_url && !qrImgFailed ? (
              <img
                src={result.qr_image_url}
                alt="Kode QR Pembayaran Midtrans"
                className="h-52 w-52 rounded-xl border border-line bg-white object-contain p-2"
                onError={() => setQrImgFailed(true)}
              />
            ) : result.qr_string ? (
              <QrCodeImage value={result.qr_string} size={208} alt="Kode QR Pembayaran Midtrans" />
            ) : (
              <p className="text-xs text-ink-soft">
                Kode QR belum tersedia dari respons Midtrans. Coba terbitkan ulang tagihan.
              </p>
            )}
            <p className="max-w-md text-xs text-ink-soft">
              Pindai kode QR di atas menggunakan aplikasi mobile banking atau e-wallet Anda sebelum
              waktu berakhir.
            </p>
            {result.payment_url && (
              <a
                href={result.payment_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-forest-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-forest-800"
              >
                <span>Buka Aplikasi GoPay</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}

        {isShopeePay && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-white p-4 text-center">
            <p className="max-w-md text-xs text-ink-soft">
              Lanjutkan pembayaran langsung di aplikasi Shopee / ShopeePay Anda melalui tautan resmi
              Midtrans di bawah ini.
            </p>
            {result.payment_url ? (
              <a
                href={result.payment_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-forest-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-forest-800"
              >
                <span>Buka Aplikasi ShopeePay</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <p className="text-xs text-ink-mute">
                Tautan aplikasi ShopeePay belum dikembalikan oleh Midtrans.
              </p>
            )}
          </div>
        )}

        {!isQrMethod && !isRetailStore && !isShopeePay && result.va_number && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3.5">
            <div>
              <p className="text-xs font-medium text-ink-mute">
                Nomor Virtual Account {result.bank_code || formatEnumLabel(result.payment_method)}
              </p>
              <p className="mt-0.5 break-all font-mono text-base font-bold tracking-wider text-ink select-all sm:text-lg">
                {result.va_number}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={
                copiedKey === 'va' ? (
                  <Check className="h-3.5 w-3.5 text-forest-700" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
              onClick={() => void handleCopy('va', result.va_number!, 'Nomor Virtual Account')}
            >
              Salin Nomor VA
            </Button>
          </div>
        )}

        {isRetailStore && result.payment_code && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3.5">
            <div>
              <p className="text-xs font-medium text-ink-mute">
                Kode Pembayaran{' '}
                {result.payment_method === 'CSTORE_ALFAMART' ? 'Alfamart' : 'Indomaret'}
              </p>
              <p className="mt-0.5 break-all font-mono text-base font-bold tracking-wider text-ink select-all sm:text-lg">
                {result.payment_code}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={
                copiedKey === 'cstore' ? (
                  <Check className="h-3.5 w-3.5 text-forest-700" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
              onClick={() => void handleCopy('cstore', result.payment_code!, 'Kode Pembayaran')}
            >
              Salin Kode
            </Button>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <button
          type="button"
          aria-expanded={instructionsOpen}
          className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-semibold text-ink transition-colors hover:bg-paper/60"
          onClick={() => setInstructionsOpen((prev) => !prev)}
        >
          <span>Instruksi Pembayaran ({instructions.length} langkah)</span>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-ink-mute transition-transform duration-200',
              instructionsOpen && 'rotate-180',
            )}
          />
        </button>
        {instructionsOpen && (
          <ol className="space-y-2 border-t border-line bg-paper/35 px-4 py-3 text-xs leading-relaxed text-ink-soft">
            {instructions.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-forest-100 font-mono text-[11px] font-semibold text-forest-800">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-ink-mute">
        <span>
          Status diperbarui otomatis secara real-time saat Settlement, Expired, atau Deny.
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          loading={cancelling}
          disabled={expiring}
          iconLeft={<XCircle className="h-3.5 w-3.5" />}
          onClick={onCancel}
        >
          Batalkan Tagihan
        </Button>
      </div>
    </div>
  );
}
