'use client';

import {
  Award,
  Clock,
  ExternalLink,
  Globe,
  Images,
  MapPin,
  MessageCircle,
  Navigation,
  PawPrint,
  Phone,
  Play,
  ShieldCheck,
  Siren,
  Star,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { businessTypeLabel, formatHmToAmPm } from '@/lib/format';
import { resolveApiMediaUrl } from '@/lib/media-url';
import {
  buildGoogleMapsRouteUrl,
  normalizeExternalHttpUrl,
  normalizeSocialUrl,
} from './branch-storefront.utils';
import { DAY_NAMES_ID, STOREFRONT_TRUST_BADGE_LABELS } from './public.constants';
import type {
  BranchGalleryPhoto,
  PublicBranchDetail,
  PublicDirectoryBranch,
} from './public.types';

export interface StorefrontHeroBannerProps {
  profile: PublicDirectoryBranch;
  operatingHours: PublicBranchDetail['operating_hours'];
  onOpenGallery: () => void;
  onJumpToReviews: () => void;
}

export function StorefrontHeroBanner({
  profile,
  operatingHours,
  onOpenGallery,
  onJumpToReviews,
}: StorefrontHeroBannerProps) {
  const [todayDayIndex, setTodayDayIndex] = useState<number | null>(null);

  useEffect(() => {
    setTodayDayIndex(new Date().getDay());
  }, []);

  const coverPhotoUrl = resolveApiMediaUrl(profile.cover_image_url);
  const resolvedGalleryPhotos = (profile.gallery_photos ?? [])
    .map((photo) => ({
      ...photo,
      resolvedUrl: resolveApiMediaUrl(photo.url),
    }))
    .filter((p): p is BranchGalleryPhoto & { resolvedUrl: string } => Boolean(p.resolvedUrl));

  const visibleThumbnails = resolvedGalleryPhotos.slice(0, 4);
  const remainingPhotosCount = Math.max(0, resolvedGalleryPhotos.length - visibleThumbnails.length);
  const hasMediaGallery = resolvedGalleryPhotos.length > 0 || Boolean(profile.video_url);
  const mediaSummaryLabel = [
    resolvedGalleryPhotos.length > 0 ? `${resolvedGalleryPhotos.length} Foto` : null,
    profile.video_url ? 'Video' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const mapsUrl = buildGoogleMapsRouteUrl(profile);
  const igUrl = normalizeSocialUrl(profile.instagram_handle, 'https://instagram.com/');
  const tiktokUrl = normalizeSocialUrl(profile.tiktok_handle, 'https://tiktok.com/@');
  const websiteUrl = normalizeExternalHttpUrl(profile.website_url);

  const isOpen =
    typeof profile.is_open_now === 'boolean' ? profile.is_open_now : Boolean(profile.is_24_hours);
  const liveStatusLabel = profile.is_24_hours
    ? 'Buka 24 Jam'
    : (profile.open_status_label ?? (isOpen ? 'Sedang Buka' : 'Tutup'));
  const showOpenBadge = typeof profile.is_open_now === 'boolean' || profile.is_24_hours;

  const trustBadges = (profile.trust_badges ?? []).filter((tb) =>
    Boolean(STOREFRONT_TRUST_BADGE_LABELS[tb]),
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
      {/* Visual Cover Banner / Illustrated Warm Forest Hero */}
      <div className="relative h-56 w-full overflow-hidden sm:h-64 lg:h-72">
        {coverPhotoUrl ? (
          <>
            <img
              src={coverPhotoUrl}
              alt={`${profile.branch_name} — ${profile.org_name}`}
              className="h-full w-full object-cover"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-forest-950/85 via-forest-950/25 to-forest-950/45"
              aria-hidden="true"
            />
          </>
        ) : (
          <div className="relative h-full w-full bg-gradient-to-br from-forest-900 via-forest-800 to-forest-950 bg-ruled">
            {/* Soft warm ambient highlights */}
            <div
              className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-amber-300/15 blur-3xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-16 left-1/4 h-56 w-56 rounded-full bg-emerald-400/15 blur-3xl"
              aria-hidden="true"
            />
            {/* Decorative warm clinical paw motif */}
            <svg
              aria-hidden="true"
              viewBox="0 0 240 240"
              className="pointer-events-none absolute -bottom-8 right-6 h-52 w-52 text-white/[0.07] sm:right-12 sm:h-64 sm:w-64"
              fill="currentColor"
            >
              <circle cx="72" cy="84" r="22" />
              <circle cx="120" cy="64" r="24" />
              <circle cx="168" cy="84" r="22" />
              <circle cx="192" cy="128" r="18" />
              <path d="M120 112c-34 0-58 26-58 54 0 20 14 34 34 34 11 0 18-4 24-4s13 4 24 4c20 0 34-14 34-34 0-28-24-54-58-54z" />
            </svg>
            <div className="absolute inset-0 flex items-center px-5 sm:px-7">
              <div className="max-w-md space-y-2 pt-4">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-forest-100 backdrop-blur-sm">
                  <PawPrint className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>{businessTypeLabel(profile.business_type)}</span>
                </span>
                <p className="font-display text-xl font-medium leading-snug text-white/95 sm:text-2xl">
                  {profile.headline || `Perawatan & kebutuhan anabul terpercaya di ${profile.city || 'cabang kami'}`}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Overlay Baris Atas: Live Open Badge, IGD Siaga 24 Jam, Mitra Unggulan & Golden Rating Pill */}
        <div className="absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3.5 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            {showOpenBadge && (
              <span
                className={cn(
                  'inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold shadow-md backdrop-blur-md',
                  isOpen
                    ? 'bg-emerald-950/75 text-emerald-100 ring-1 ring-emerald-400/40'
                    : 'bg-ink/75 text-white/85 ring-1 ring-white/15',
                )}
              >
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  {isOpen && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span
                    className={cn(
                      'relative inline-flex h-2 w-2 rounded-full',
                      isOpen ? 'bg-emerald-400' : 'bg-white/50',
                    )}
                  />
                </span>
                <span>{liveStatusLabel}</span>
              </span>
            )}

            {profile.is_emergency_ready && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white shadow-md ring-1 ring-rose-300/40">
                <Siren className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                <span>IGD Siaga 24 Jam</span>
              </span>
            )}

            {profile.is_featured && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-xs font-semibold text-ink shadow-md">
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mitra Unggulan</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onJumpToReviews}
            className="touch-press inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-ink/75 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md backdrop-blur-md transition-colors hover:bg-ink/90"
          >
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
            <span className="font-mono">{Number(profile.average_rating).toFixed(1)}</span>
            <span className="text-white/60" aria-hidden="true">
              ·
            </span>
            <span className="text-white/90">{profile.review_count} ulasan</span>
          </button>
        </div>

        {/* Overlay Baris Bawah: Identitas Singkat & Strip Mini Thumbnail Galeri */}
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-3.5 sm:p-5">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white/95 backdrop-blur-md">
              <span className="truncate">{profile.org_name}</span>
              {profile.city && (
                <>
                  <span className="text-white/50">·</span>
                  <span className="shrink-0 text-amber-200">{profile.city}</span>
                </>
              )}
            </span>
          </div>

          {hasMediaGallery && (
            <div className="flex items-center gap-2">
              {visibleThumbnails.length > 0 && (
                <div className="flex items-center gap-1.5 rounded-2xl border border-white/20 bg-black/45 p-1.5 backdrop-blur-md">
                  {visibleThumbnails.map((photo, idx) => {
                    const showMoreOverlay = idx === visibleThumbnails.length - 1 && remainingPhotosCount > 0;
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={onOpenGallery}
                        aria-label={
                          showMoreOverlay
                            ? `Lihat ${remainingPhotosCount} foto lainnya di galeri`
                            : `Buka galeri foto ${profile.branch_name}`
                        }
                        className="group relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-white/70 bg-forest-900 shadow-sm transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-amber-300 sm:h-14 sm:w-14"
                      >
                        <img
                          src={photo.resolvedUrl}
                          alt={photo.caption || `Foto ${profile.branch_name}`}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        {showMoreOverlay && (
                          <span className="absolute inset-0 flex items-center justify-center bg-ink/70 text-[11px] font-bold text-white backdrop-blur-[1px]">
                            +{remainingPhotosCount} foto
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {profile.video_url && (
                <button
                  type="button"
                  onClick={onOpenGallery}
                  className="touch-press inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/25 bg-black/55 px-3 text-xs font-semibold text-white shadow-md backdrop-blur-md transition-colors hover:bg-black/75"
                >
                  <Play className="h-3.5 w-3.5 fill-current text-amber-300" aria-hidden="true" />
                  <span>Video</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Konten Utama Profil Cabang & Jam Operasional */}
      <div className="p-5 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_288px] lg:items-start">
          <div className="space-y-3.5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="neutral">{businessTypeLabel(profile.business_type)}</Badge>
                {trustBadges.map((tb) => (
                  <Badge key={tb} tone="ok">
                    <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
                    {STOREFRONT_TRUST_BADGE_LABELS[tb]}
                  </Badge>
                ))}
              </div>

              <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                {profile.branch_name}
              </h1>
            </div>

            {profile.is_featured && profile.featured_tagline && (
              <p className="inline-flex items-center gap-2 rounded-xl border border-amber-300/60 bg-amber-50/90 px-3.5 py-2 text-xs font-medium text-amber-900">
                <Award className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <span>{profile.featured_tagline}</span>
              </p>
            )}

            {profile.description && (
              <p className="max-w-2xl text-sm leading-relaxed text-ink-soft">
                {profile.description}
              </p>
            )}

            <div className="flex flex-wrap gap-x-5 gap-y-2 pt-0.5 text-xs text-ink-soft">
              {(profile.address || profile.city) && (
                <span className="inline-flex items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                  <span>
                    {[profile.address, profile.city, profile.province].filter(Boolean).join(', ')}
                  </span>
                </span>
              )}
              {profile.phone && (
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                  {profile.phone}
                </span>
              )}
              {profile.today_hours_label && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                  <span>Hari ini: {profile.today_hours_label}</span>
                </span>
              )}
            </div>

            {/* Aksi Cepat: Rute Google Maps, Telepon, Chat Cabang, Galeri, & Media Sosial */}
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pt-1 sm:flex-wrap">
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-forest-700 px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-forest-800"
                >
                  <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Rute Google Maps</span>
                </a>
              )}
              {profile.phone && (
                <a
                  href={`tel:${profile.phone}`}
                  className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-line-strong bg-white px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-paper-deep"
                >
                  <Phone className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  <span>Telepon</span>
                </a>
              )}
              <Link
                href="/portal?tab=chat"
                className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-forest-600/35 bg-forest-50 px-3.5 text-xs font-semibold text-forest-800 transition-colors hover:bg-forest-100"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Chat Cabang</span>
              </Link>
              {hasMediaGallery && (
                <button
                  type="button"
                  onClick={onOpenGallery}
                  className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-line bg-paper/70 px-3.5 text-xs font-semibold text-ink transition-colors hover:border-forest-600/40 hover:bg-paper-deep"
                >
                  <Images className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  <span>Galeri</span>
                  {mediaSummaryLabel && (
                    <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-forest-800 ring-1 ring-line">
                      {mediaSummaryLabel}
                    </span>
                  )}
                </button>
              )}
              {igUrl && (
                <a
                  href={igUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-line bg-paper/55 px-3 text-xs font-medium text-ink-soft transition-colors hover:border-forest-600 hover:text-ink"
                >
                  <span>Instagram</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
              {tiktokUrl && (
                <a
                  href={tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-line bg-paper/55 px-3 text-xs font-medium text-ink-soft transition-colors hover:border-forest-600 hover:text-ink"
                >
                  <span>TikTok</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
              {websiteUrl && (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-line bg-paper/55 px-3 text-xs font-medium text-ink-soft transition-colors hover:border-forest-600 hover:text-ink"
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Website</span>
                </a>
              )}
            </div>
          </div>

          {operatingHours.length > 0 && (
            <div className="w-full rounded-xl border border-line bg-paper/55 p-4">
              <div className="flex items-center justify-between gap-2 border-b border-line/70 pb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-mute">
                  <Clock className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
                  <span>Jam Operasional</span>
                </div>
                {profile.is_24_hours && (
                  <span className="rounded-full bg-forest-100 px-2 py-0.5 text-[10px] font-semibold text-forest-800">
                    24 Jam
                  </span>
                )}
              </div>
              <dl className="mt-2.5 space-y-1.5 text-xs">
                {operatingHours.map((h) => {
                  const isToday = todayDayIndex !== null && h.day_of_week === todayDayIndex;
                  return (
                    <div
                      key={h.day_of_week}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-lg px-2 py-1',
                        isToday && 'bg-forest-50 font-semibold text-forest-900 ring-1 ring-forest-200',
                      )}
                    >
                      <dt className="flex items-center gap-1.5">
                        {isToday && (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-forest-600"
                            aria-hidden="true"
                          />
                        )}
                        <span className={isToday ? 'text-forest-900' : 'text-ink-soft'}>
                          {DAY_NAMES_ID[h.day_of_week] ?? h.day_of_week}
                        </span>
                      </dt>
                      <dd
                        className={cn(
                          'whitespace-nowrap font-mono',
                          h.is_closed
                            ? 'text-rose-600'
                            : isToday
                              ? 'text-forest-800'
                              : 'text-ink',
                        )}
                      >
                        {h.is_closed
                          ? 'Tutup'
                          : `${formatHmToAmPm(h.open_time ?? '08:00')} – ${formatHmToAmPm(h.close_time ?? '17:00')}`}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
