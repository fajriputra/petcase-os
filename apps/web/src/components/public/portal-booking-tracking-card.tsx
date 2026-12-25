'use client';

import { Badge } from '@/components/ui/panel';
import { formatDateTime } from '@/lib/format';
import { PUBLIC_BOOKING_STATUS_LABELS } from './public.constants';
import type { PortalBookingTrackingCardProps } from './public.types';

export function PortalBookingTrackingCard({ booking }: PortalBookingTrackingCardProps) {
  return (
    <div className="mt-5 space-y-3 rounded-xl border border-line bg-paper/40 p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono font-semibold text-ink">{booking.booking_code}</span>
        <Badge
          tone={
            booking.status === 'CONFIRMED'
              ? 'ok'
              : booking.status === 'REJECTED'
                ? 'danger'
                : 'warn'
          }
        >
          {PUBLIC_BOOKING_STATUS_LABELS[booking.status]}
        </Badge>
      </div>
      <dl className="grid gap-1.5 text-xs text-ink-soft">
        <div>
          <dt className="inline text-ink-mute">Layanan: </dt>
          <dd className="inline font-medium text-ink">{booking.service_name_snapshot}</dd>
        </div>
        <div>
          <dt className="inline text-ink-mute">Hewan: </dt>
          <dd className="inline font-medium text-ink">
            {booking.pet_name} ({booking.species_label})
          </dd>
        </div>
        <div>
          <dt className="inline text-ink-mute">Jadwal diminta: </dt>
          <dd className="inline font-mono text-ink">
            {formatDateTime(booking.requested_start_at)}
          </dd>
        </div>
        {booking.rejection_reason && (
          <div className="text-danger-600">
            <dt className="inline font-medium">Alasan penolakan: </dt>
            <dd className="inline">{booking.rejection_reason}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
