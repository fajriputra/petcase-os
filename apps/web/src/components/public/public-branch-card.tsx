'use client';

import { ArrowRight, Clock, MapPin, Phone, ShoppingBag, Siren, Star } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { businessTypeLabel } from '@/lib/format';
import type { PublicDirectoryBranch } from './public.types';

export function PublicBranchCard({
  branch,
  highlightEmergency = false,
}: {
  branch: PublicDirectoryBranch;
  highlightEmergency?: boolean;
}) {
  return (
    <article
      className={cn(
        'flex flex-col justify-between rounded-xl border bg-white p-5 transition-all hover:shadow-sm',
        highlightEmergency
          ? 'border-danger-500/35 hover:border-danger-500'
          : 'border-line hover:border-forest-600/60',
      )}
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink-mute">{branch.org_name}</p>
            <h2 className="mt-0.5 font-display text-xl font-medium leading-snug text-ink">
              {branch.branch_name}
            </h2>
          </div>
          <div className="flex items-center gap-1 rounded-full bg-paper-deep px-2.5 py-1 text-xs font-medium text-ink">
            <Star className="h-3.5 w-3.5 fill-warn-500 text-warn-500" aria-hidden="true" />
            <span>{Number(branch.average_rating).toFixed(1)}</span>
            <span className="text-ink-mute">({branch.review_count})</span>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <Badge tone="neutral">{businessTypeLabel(branch.business_type)}</Badge>
          {branch.is_emergency_ready && (
            <Badge tone="danger">
              <Siren className="mr-1 h-3 w-3" aria-hidden="true" />
              IGD Siaga
            </Badge>
          )}
          {branch.is_24_hours && (
            <Badge tone="forest">
              <Clock className="mr-1 h-3 w-3" aria-hidden="true" />
              24 Jam
            </Badge>
          )}
          {branch.accepts_ecommerce && (
            <Badge tone="ok">
              <ShoppingBag className="mr-1 h-3 w-3" aria-hidden="true" />
              Toko Online
            </Badge>
          )}
        </div>

        {branch.headline && <p className="mt-3 text-sm font-medium text-ink">{branch.headline}</p>}
        {branch.description && (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-soft">
            {branch.description}
          </p>
        )}

        <dl className="mt-3.5 space-y-1.5 text-xs text-ink-soft">
          {(branch.address || branch.city) && (
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-mute" aria-hidden="true" />
              <span>
                {[branch.address, branch.city, branch.province].filter(Boolean).join(', ')}
                {branch.distance_km !== null && (
                  <strong className="ml-1.5 font-mono text-forest-700">
                    ({branch.distance_km.toFixed(1)} km)
                  </strong>
                )}
              </span>
            </div>
          )}
          {branch.phone && (
            <div className="flex items-center gap-2">
              <Phone className="h-3.5 w-3.5 shrink-0 text-ink-mute" aria-hidden="true" />
              <span className="font-mono">{branch.phone}</span>
            </div>
          )}
        </dl>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        {branch.phone ? (
          <a
            href={`tel:${branch.phone}`}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
          >
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            Hubungi
          </a>
        ) : (
          <span />
        )}
        <Link
          href={`/stores/${branch.org_slug}/${branch.branch_code}`}
          className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-forest-800"
        >
          <span>Buka Toko & Booking</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
