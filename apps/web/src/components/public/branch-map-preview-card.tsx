'use client';

import { ArrowRight, Navigation, Star, X } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import type { BranchMapPreviewCardProps } from './branch-interactive-map.types';
import { formatApproxDistanceKm } from './branch-interactive-map.utils';

/**
 * Kartu pratinjau mengambang di atas peta saat pengguna mengetuk pin cabang.
 */
export function BranchMapPreviewCard({ branch, onClose }: BranchMapPreviewCardProps) {
  const lat = Number(branch.latitude);
  const lng = Number(branch.longitude);
  const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
  const approxDistance = formatApproxDistanceKm(branch.distance_km);

  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 right-3 z-[450] rounded-xl border border-line bg-white/95 p-3 shadow-lg backdrop-blur-sm sm:max-w-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium text-ink-mute">{branch.org_name}</p>
          <p className="truncate text-sm font-semibold text-ink">{branch.branch_name}</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau cabang"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-mute hover:bg-paper-deep hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="inline-flex items-center gap-0.5 font-semibold text-ink">
          <Star className="h-3 w-3 fill-warn-500 text-warn-500" aria-hidden="true" />
          {Number(branch.average_rating).toFixed(1)} ({branch.review_count})
        </span>
        {typeof branch.is_open_now === 'boolean' && (
          <Badge tone={branch.is_open_now ? 'ok' : 'neutral'}>
            <span
              className={cn(
                'mr-1 inline-block h-1.5 w-1.5 rounded-full',
                branch.is_open_now ? 'bg-ok-600' : 'bg-ink-mute',
              )}
              aria-hidden="true"
            />
            {branch.open_status_label ?? (branch.is_open_now ? 'Sedang Buka' : 'Tutup')}
          </Badge>
        )}
        {approxDistance && (
          <span className="font-mono font-semibold text-forest-700">{approxDistance}</span>
        )}
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <a
          href={gmapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="touch-press inline-flex h-8 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-line-strong bg-white px-2.5 text-xs font-medium text-ink hover:bg-paper-deep"
        >
          <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Rute</span>
        </a>
        <Link
          href={`/stores/${branch.org_slug}/${branch.branch_code}`}
          className="touch-press inline-flex h-8 flex-[1.4] items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-forest-700 px-3 text-xs font-medium text-white hover:bg-forest-800"
        >
          <span>Buka Toko</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
