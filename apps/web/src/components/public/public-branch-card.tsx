'use client';

import {
  ArrowRight,
  Award,
  Clock,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Siren,
  Star,
} from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { businessTypeLabel } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import type { PublicDirectoryBranch } from './public.types';

export function PublicBranchCard({
  branch,
  highlightEmergency = false,
}: {
  branch: PublicDirectoryBranch;
  highlightEmergency?: boolean;
}) {
  const coverUrl = resolveApiMediaUrl(branch.cover_image_url);
  const mapsUrl =
    branch.latitude && branch.longitude
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
          `${branch.latitude},${branch.longitude}`,
        )}`
      : null;

  return (
    <article
      className={cn(
        'flex flex-col justify-between overflow-hidden rounded-xl border bg-white transition-all hover:shadow-sm',
        highlightEmergency
          ? 'border-danger-500/35 hover:border-danger-500'
          : branch.is_featured
            ? 'border-warn-500/60 ring-1 ring-warn-500/20 hover:border-warn-500'
            : 'border-line hover:border-forest-600/60',
      )}
    >
      <div>
        {coverUrl && (
          <div className="relative h-40 w-full overflow-hidden border-b border-line bg-paper">
            <img
              src={coverUrl}
              alt={`${branch.branch_name} — ${branch.org_name}`}
              loading="lazy"
              className="h-full w-full object-cover"
            />
            {branch.is_featured && (
              <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-warn-500 px-2.5 py-1 text-[11px] font-bold text-ink shadow-xs">
                <Award className="h-3 w-3" aria-hidden="true" />
                Mitra Unggulan
              </span>
            )}
          </div>
        )}

        <div className="p-5 pb-0">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-xs font-medium text-ink-mute">{branch.org_name}</p>
                {branch.is_featured && !coverUrl && (
                  <Badge tone="warn">
                    <Award className="mr-1 h-3 w-3" aria-hidden="true" />
                    Mitra Unggulan
                  </Badge>
                )}
              </div>
              <h2 className="mt-0.5 font-display text-xl font-medium leading-snug text-ink">
                <Link
                  href={`/stores/${branch.org_slug}/${branch.branch_code}`}
                  className="hover:text-forest-700 hover:underline"
                >
                  {branch.branch_name}
                </Link>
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
            {(branch.trust_badges ?? [])
              .filter((tb) => tb === 'RATING_TERBAIK' || tb === 'BOOKING_24_7')
              .slice(0, 1)
              .map((tb) => (
                <Badge key={tb} tone="ok">
                  <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
                  {tb === 'RATING_TERBAIK' ? 'Rating Terbaik' : 'Booking 24/7'}
                </Badge>
              ))}
          </div>

          {branch.is_featured && branch.featured_tagline && (
            <p className="mt-2.5 rounded-lg border border-warn-500/30 bg-warn-50/70 px-2.5 py-1.5 text-xs font-medium text-warn-800">
              {branch.featured_tagline}
            </p>
          )}

          {branch.headline && (
            <p className="mt-3 text-sm font-medium text-ink">{branch.headline}</p>
          )}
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
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          {branch.phone && (
            <a
              href={`tel:${branch.phone}`}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              Hubungi
            </a>
          )}
          {mapsUrl && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-paper/50 px-3 text-xs font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
            >
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              Rute
            </a>
          )}
        </div>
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
