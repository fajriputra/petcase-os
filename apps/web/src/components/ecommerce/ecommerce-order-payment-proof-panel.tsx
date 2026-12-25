'use client';

import { CheckCircle2, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import type { EcommerceOrderPaymentProofPanelProps } from './ecommerce.types';

export function EcommerceOrderPaymentProofPanel({
  orderNumber,
  proofUrl,
  uploadedAt,
  note,
  canVerifyPaid,
  verifying,
  onConfirmPaid,
}: EcommerceOrderPaymentProofPanelProps) {
  const fullUrl = resolveApiMediaUrl(proofUrl) ?? proofUrl;

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-forest-200 bg-forest-50/55 p-3">
      <div className="flex items-center gap-3">
        <a href={fullUrl} target="_blank" rel="noopener noreferrer" className="shrink-0">
          <img
            src={fullUrl}
            alt={`Bukti bayar ${orderNumber}`}
            className="h-14 w-14 rounded-md border border-line bg-white object-cover"
          />
        </a>
        <div className="text-xs">
          <p className="font-semibold text-forest-900">Bukti Pembayaran QRIS Statis Diunggah</p>
          {note && <p className="mt-0.5 text-ink-soft">Catatan pembeli: {note}</p>}
          {uploadedAt && (
            <p className="text-[11px] text-ink-mute">Diunggah {formatDateTime(uploadedAt)}</p>
          )}
          <a
            href={fullUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-forest-700 hover:underline"
          >
            <span>Perbesar bukti bayar</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      {canVerifyPaid && (
        <Button
          size="sm"
          loading={verifying}
          iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
          onClick={onConfirmPaid}
        >
          Konfirmasi Lunas
        </Button>
      )}
    </div>
  );
}
