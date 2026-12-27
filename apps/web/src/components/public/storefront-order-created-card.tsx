'use client';

import { AlertTriangle, CheckCircle2, QrCode } from 'lucide-react';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/panel';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import { formatMoney } from '@/lib/format';
import type { StorefrontOrderCreatedCardProps } from './public.types';
import { StorefrontPaymentProofUploader } from './storefront-payment-proof-uploader';

const PAID_OR_PROGRESS_STATUSES = new Set([
  'PAID',
  'PACKING',
  'READY_FOR_PICKUP',
  'SHIPPED',
  'COMPLETED',
]);

export function StorefrontOrderCreatedCard({
  order,
  liveStatus,
  liveInstruction,
}: StorefrontOrderCreatedCardProps) {
  const isPaidOrProgress = liveStatus !== null && PAID_OR_PROGRESS_STATUSES.has(liveStatus);
  const isCancelled = liveStatus === 'CANCELLED';

  return (
    <div className="space-y-3 rounded-2xl border border-forest-700/25 bg-white p-4 shadow-sm">
      <Alert tone={isCancelled ? 'danger' : 'ok'}>
        {isCancelled ? (
          <>
            Pesanan <strong>{order.order_number}</strong> telah dibatalkan atau melewati batas waktu
            pembayaran. Silakan buat pesanan baru jika masih membutuhkan produk ini.
          </>
        ) : (
          <>
            Pesanan <strong>{order.order_number}</strong> berhasil dibuat! Total{' '}
            <strong>{formatMoney(order.total_amount)}</strong>
            {order.voucher_code && Number(order.discount_amount ?? 0) > 0 && (
              <>
                {' '}
                (hemat <strong>{formatMoney(order.discount_amount ?? '0')}</strong> dengan promo{' '}
                <strong className="font-mono">{order.voucher_code}</strong>)
              </>
            )}
            .
          </>
        )}
      </Alert>

      {isCancelled ? (
        <div className="flex items-center gap-2 rounded-xl border border-danger-200 bg-danger-50 p-3 text-sm font-medium text-danger-700">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          Kode pembayaran QRIS sudah tidak berlaku karena pesanan dibatalkan/kedaluwarsa.
        </div>
      ) : isPaidOrProgress ? (
        <div className="flex items-center gap-2 rounded-xl bg-forest-50 p-3 text-sm font-medium text-forest-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          Pembayaran QRIS terverifikasi lunas! Pesanan segera diproses cabang.
        </div>
      ) : liveInstruction && liveInstruction.payment_method !== 'PAY_ON_DELIVERY' ? (
        <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-4 text-center">
          <div className="flex items-center justify-center gap-2">
            <QrCode className="h-4 w-4 text-forest-700" aria-hidden="true" />
            <p className="text-sm font-semibold text-ink">
              {liveInstruction.payment_method === 'QRIS_DYNAMIC'
                ? 'Scan QRIS Dinamis untuk Membayar'
                : 'Scan QRIS Statis Cabang'}
            </p>
          </div>
          {liveInstruction.qr_string ? (
            <div className="flex justify-center">
              <QrCodeImage
                value={liveInstruction.qr_string}
                size={184}
                alt={`QRIS Pesanan ${order.order_number}`}
              />
            </div>
          ) : liveInstruction.static_qris_url ? (
            <div className="flex justify-center">
              <img
                src={liveInstruction.static_qris_url}
                alt="QRIS Statis Cabang"
                className="max-h-56 rounded-lg border border-line bg-white p-2"
              />
            </div>
          ) : (
            <p className="text-xs text-ink-soft">
              Hubungi kasir cabang untuk menyelesaikan konfirmasi pembayaran.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            <Badge tone="forest">Total {formatMoney(liveInstruction.amount)}</Badge>
            <Badge tone="warn">Menunggu Pembayaran (Realtime)</Badge>
          </div>
          {liveInstruction.payment_reference && (
            <p className="font-mono text-[11px] text-ink-mute">
              Ref: {liveInstruction.payment_reference}
            </p>
          )}
          {liveInstruction.payment_method === 'QRIS_STATIC' && (
            <StorefrontPaymentProofUploader
              orderNumber={order.order_number}
              existingProofUrl={liveInstruction.payment_proof_url}
              existingProofUploadedAt={liveInstruction.payment_proof_uploaded_at}
              existingProofNote={liveInstruction.payment_proof_note}
            />
          )}
        </div>
      ) : (
        <p className="text-xs text-ink-soft">
          Simpan nomor pesanan <strong>{order.order_number}</strong> untuk melacak pengiriman di
          Portal Pelanggan. Pembayaran dilakukan saat ambil di lokasi atau saat kurir tiba.
        </p>
      )}
    </div>
  );
}
