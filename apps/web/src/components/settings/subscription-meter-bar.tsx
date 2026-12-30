'use client';

import { AlertTriangle, Infinity as InfinityIcon } from 'lucide-react';
import { Badge } from '@/components/ui/panel';
import { cn } from '@/lib/cn';

export function SubscriptionMeterBar({
  used,
  limit,
  label,
}: {
  used: number;
  limit: number | null;
  label: string;
}) {
  const isUnlimited = limit === null;
  const isOverQuota = !isUnlimited && used > limit;
  const pct = !isUnlimited && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  return (
    <div
      className={cn(
        'flex flex-col justify-between rounded-lg border bg-white p-5',
        isOverQuota ? 'border-danger-500/60 bg-danger-50/25' : 'border-line',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-[0.06em] text-ink-mute">
          {label}
        </span>
        {isUnlimited ? (
          <Badge tone="forest">
            <InfinityIcon className="mr-1 h-3 w-3" aria-hidden="true" />
            Tanpa Batas
          </Badge>
        ) : isOverQuota ? (
          <Badge tone="danger">
            <AlertTriangle className="mr-1 h-3 w-3" aria-hidden="true" />
            Melebihi Kuota
          </Badge>
        ) : (
          <span className="font-mono text-sm font-medium tabular-nums text-ink">
            {used} / {limit}
          </span>
        )}
      </div>

      {isUnlimited ? (
        <div className="mt-3 flex items-baseline justify-between text-xs text-ink-soft">
          <span>Digunakan saat ini</span>
          <span className="font-mono text-sm font-semibold tabular-nums text-ink">{used}</span>
        </div>
      ) : (
        <div className="mt-3 space-y-1.5">
          {isOverQuota && (
            <p className="font-mono text-xs font-semibold tabular-nums text-danger-600">
              {used} / {limit} (+{used - limit} di atas batas paket)
            </p>
          )}
          <div className="h-2 w-full overflow-hidden rounded-full bg-paper-deep">
            <div
              className={cn(
                'h-full rounded-full transition-all',
                isOverQuota ? 'bg-danger-600' : pct >= 90 ? 'bg-clay-500' : 'bg-forest-700',
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
