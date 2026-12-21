'use client';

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
  const pct = limit && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div className="rounded-lg border border-line bg-white p-5">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-medium uppercase tracking-[0.06em] text-ink-mute">
          {label}
        </span>
        <span className="font-mono text-sm font-medium tabular-nums text-ink">
          {used} / {limit ?? '∞'}
        </span>
      </div>
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-paper-deep">
        <div
          className={cn('h-full rounded-full', pct >= 90 ? 'bg-clay-500' : 'bg-forest-700')}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
