'use client';

import { Truck } from 'lucide-react';
import { Badge } from '@/components/ui/panel';
import { formatDateTime, formatMoney } from '@/lib/format';
import {
  formatCourierProviderLabel,
  STOREFRONT_ORDER_STATUS_LABELS,
} from './public.constants';
import type { PortalOrderTrackingCardProps } from './public.types';
import { StorefrontPaymentProofUploader } from './storefront-payment-proof-uploader';

export function PortalOrderTrackingCard({ order, onOrderUpdated }: PortalOrderTrackingCardProps) {
  const showProofUploader =
    order.status === 'PENDING_PAYMENT' &&
    order.payment_instruction?.payment_method === 'QRIS_STATIC';

  return (
    <div className="mt-5 space-y-4 rounded-xl border border-line bg-paper/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-sm font-semibold text-ink">{order.order_number}</p>
          <p className="text-xs text-ink-soft">
            {order.customer_name} · {formatCourierProviderLabel(order.courier_provider)}
          </p>
        </div>
        <Badge
          tone={
            order.status === 'CANCELLED'
              ? 'danger'
              : order.status === 'PENDING_PAYMENT'
                ? 'warn'
                : order.status === 'COMPLETED' || order.status === 'PAID'
                  ? 'forest'
                  : 'neutral'
          }
        >
          {STOREFRONT_ORDER_STATUS_LABELS[order.status]}
        </Badge>
      </div>

      <div className="flex flex-wrap justify-between gap-2 border-y border-line py-2.5 text-xs">
        <span className="text-ink-mute">
          No. Resi:{' '}
          <strong className="font-mono text-ink">
            {order.tracking_number ?? 'Belum diterbitkan'}
          </strong>
        </span>
        <span className="font-mono font-semibold text-ink">
          Total {formatMoney(order.total_amount)}
        </span>
      </div>

      {showProofUploader && (
        <StorefrontPaymentProofUploader
          orderNumber={order.order_number}
          customerPhone={order.customer_phone}
          existingProofUrl={order.payment_instruction?.payment_proof_url}
          existingProofUploadedAt={order.payment_instruction?.payment_proof_uploaded_at}
          existingProofNote={order.payment_instruction?.payment_proof_note}
          onUploaded={onOrderUpdated}
        />
      )}

      <div>
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink">
          <Truck className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
          Riwayat Pengiriman
        </p>
        <ol className="space-y-2 border-l-2 border-forest-200 pl-3 text-xs">
          {order.tracking_events.map((ev) => (
            <li key={ev.id}>
              <p className="font-medium text-ink">{ev.description}</p>
              <p className="text-ink-mute">
                {formatDateTime(ev.occurred_at)}
                {ev.location_note ? ` · ${ev.location_note}` : ''}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
