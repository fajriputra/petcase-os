'use client';

import { CheckCircle2, QrCode } from 'lucide-react';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/panel';
import { QrCodeImage } from '@/components/ui/qr-code-image';
import { formatMoney } from '@/lib/format';
import type { StorefrontOrderCreatedCardProps } from './public.types';
import { StorefrontPaymentProofUploader } from './storefront-payment-proof-uploader';

export function StorefrontOrderCreatedCard({
  order,
  liveStatus,
  liveInstruction,
}: StorefrontOrderCreatedCardProps) {
  return (
    <div className="space-y-3 rounded-2xl border border-forest-700/25 bg-white p-4 shadow-sm">
      <Alert tone="ok">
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
      </Alert>
      {liveStatus === 'PAID' ? (
        <div className="flex items-center gap-2 rounded-xl bg-forest-50 p-3 text-sm font-medium text-forest-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Pembayaran QRIS terverifikasi lunas! Pesanan segera diproses cabang.
        </div>
      ) : liveInstruction && liveInstruction.payment_method !== 'PAY_ON_DELIVERY' ? (
        <div className="space-y-3 rounded-xl border border-line bg-paper/45 p-4 text-center">
          <div className="flex items-center justify-center gap-2">
            <QrCode className="h-4 w-4 text-forest-700" />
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
            <Badge tone="warn">Menunggu Pembayaran (Cek Otomatis)</Badge>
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
