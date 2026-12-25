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
import type { PublicDirectoryBranch } from './public.types';

export function PublicBranchCard({
  branch,
  highlightEmergency = false,
}: {
  branch: PublicDirectoryBranch;
  highlightEmergency?: boolean;
}) {
  const mapsUrl =
    branch.latitude && branch.longitude
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
          `${branch.latitude},${branch.longitude}`,
        )}`
      : null;

  return (
    <article
      className={cn(
        'card-interactive flex flex-col justify-between overflow-hidden rounded-xl border bg-white',
        highlightEmergency
          ? 'border-danger-500/35 hover:border-danger-500'
          : branch.is_featured
            ? 'border-warn-500/60 ring-1 ring-warn-500/20 hover:border-warn-500'
            : 'border-line hover:border-forest-600/60',
      )}
    >
      <div>
        <div className="p-5 pb-0">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-xs font-medium text-ink-mute">{branch.org_name}</p>
                {branch.is_featured && (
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
            {typeof branch.is_open_now === 'boolean' && (
              <Badge tone={branch.is_open_now ? 'ok' : 'neutral'}>
                <span
                  className={cn(
                    'mr-1.5 inline-block h-1.5 w-1.5 rounded-full',
                    branch.is_open_now ? 'bg-ok-600' : 'bg-ink-mute',
                  )}
                  aria-hidden="true"
                />
                {branch.open_status_label ?? (branch.is_open_now ? 'Sedang Buka' : 'Tutup')}
              </Badge>
            )}
            {branch.is_emergency_ready && (
              <Badge tone="danger">
                <Siren className="mr-1 h-3 w-3" aria-hidden="true" />
                IGD Siaga
              </Badge>
            )}
            {branch.is_24_hours && typeof branch.is_open_now !== 'boolean' && (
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
                    <strong
                      className="ml-1.5 font-mono text-forest-700"
                      title="Estimasi jarak garis lurus dari lokasi Anda"
                    >
                      (±{branch.distance_km.toFixed(1).replace('.', ',')} km)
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

      <div className="mt-5 flex flex-col gap-2.5 border-t border-line px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 sm:py-4">
        <div className="flex flex-wrap items-center gap-2">
          {branch.phone && (
            <a
              href={`tel:${branch.phone}`}
              className="touch-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3 text-xs font-medium text-ink transition-colors hover:bg-paper-deep sm:flex-none"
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
              className="touch-press inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-paper/50 px-3 text-xs font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink sm:flex-none"
            >
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              Rute
            </a>
          )}
        </div>
        <Link
          href={`/stores/${branch.org_slug}/${branch.branch_code}`}
          className="touch-press inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-forest-800 sm:w-auto"
        >
          <span>Buka Toko &amp; Booking</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
