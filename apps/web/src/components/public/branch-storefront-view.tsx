'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Images,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Siren,
  Star,
  Tag,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PageTransition } from '@/components/motion/page-transition';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { Badge, Panel } from '@/components/ui/panel';
import { TabBar } from '@/components/ui/tab-bar';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { businessTypeLabel, formatMoney } from '@/lib/format';
import { slugifyCity } from '@/lib/seo';
import { toast } from '@/stores/toast.store';
import { BranchMediaGalleryDrawer } from './branch-media-gallery-drawer';
import { BranchStorefrontBookingTab } from './branch-storefront-booking-tab';
import { BranchStorefrontReviewsTab } from './branch-storefront-reviews-tab';
import { BranchStorefrontShopTab } from './branch-storefront-shop-tab';
import { StorefrontPromosModal } from './storefront-promos-modal';
import {
  buildGoogleMapsRouteUrl,
  normalizeExternalHttpUrl,
  normalizeSocialUrl,
} from './branch-storefront.utils';
import {
  DAY_NAMES_ID,
  STOREFRONT_TABS,
  STOREFRONT_TRUST_BADGE_LABELS,
  type StorefrontTabId,
} from './public.constants';
import type { PublicBranchDetail } from './public.types';
import { PublicNavbar } from './public-navbar';

export function BranchStorefrontView({
  orgSlug,
  branchCode,
  initialDetail,
}: {
  orgSlug: string;
  branchCode: string;
  initialDetail?: PublicBranchDetail | null;
}) {
  const searchParams = useSearchParams();
  const resolveTabFromParam = (raw: string | null): StorefrontTabId => {
    if (raw === 'booking' || raw === 'reviews' || raw === 'shop') return raw;
    return 'shop';
  };
  const [activeTab, setActiveTab] = useState<StorefrontTabId>(() =>
    resolveTabFromParam(searchParams.get('tab')),
  );
  // Pertahankan exact case dari URL ?promo= untuk validasi strict case-sensitive di BE
  const [selectedPromoCode, setSelectedPromoCode] = useState<string>(() =>
    (searchParams.get('promo') ?? '').trim(),
  );
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [allPromosOpen, setAllPromosOpen] = useState(false);
  const promoStripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab === 'booking' || paramTab === 'reviews' || paramTab === 'shop') {
      setActiveTab(paramTab);
    }
    const paramPromo = (searchParams.get('promo') ?? '').trim();
    if (paramPromo) {
      setSelectedPromoCode(paramPromo);
    }
  }, [searchParams]);

  const query = useQuery({
    queryKey: ['public', 'branch', orgSlug, branchCode],
    initialData: initialDetail ?? undefined,
    initialDataUpdatedAt: 0,
    staleTime: 0,
    queryFn: async () =>
      (await apiRequest<PublicBranchDetail>(`/public/branches/${orgSlug}/${branchCode}`)).data,
  });

  function copyPromoCode(code: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
      toast.success(`Kode promo ${code} disalin (bisa juga ditunjukkan di kasir).`);
    }
  }

  function applyPromoCode(code: string) {
    const exact = code.trim();
    setSelectedPromoCode(exact);
    if (activeTab === 'reviews') {
      setActiveTab(profile?.accepts_ecommerce ? 'shop' : 'booking');
    }
    toast.info(`Memeriksa kode promo ${exact} pada formulir pesanan…`);
    window.setTimeout(() => {
      document
        .getElementById('storefront-checkout-panel')
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 120);
  }

  function scrollPromoStrip(dir: -1 | 1) {
    promoStripRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  }

  const detail = query.data;
  const profile = detail?.profile;
  const mapsUrl = profile ? buildGoogleMapsRouteUrl(profile) : null;
  const igUrl = profile
    ? normalizeSocialUrl(profile.instagram_handle, 'https://instagram.com/')
    : null;
  const tiktokUrl = profile
    ? normalizeSocialUrl(profile.tiktok_handle, 'https://tiktok.com/@')
    : null;
  const websiteUrl = normalizeExternalHttpUrl(profile?.website_url);
  const galleryPhotos = profile?.gallery_photos ?? [];
  const hasMediaGallery = galleryPhotos.length > 0 || Boolean(profile?.video_url);
  const mediaSummaryLabel = [
    galleryPhotos.length > 0 ? `${galleryPhotos.length} Foto` : null,
    profile?.video_url ? 'Video' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-ink-soft"
          >
            <Link href="/" className="hover:text-forest-700 hover:underline">
              Beranda
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
            <Link href="/discover" className="hover:text-forest-700 hover:underline">
              Direktori
            </Link>
            {profile?.city && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                <Link
                  href={`/discover/${slugifyCity(profile.city)}`}
                  className="hover:text-forest-700 hover:underline"
                >
                  {profile.city}
                </Link>
              </>
            )}
            <ChevronRight className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
            <span className="font-medium text-ink">
              {profile ? `${profile.org_name} — ${profile.branch_name}` : 'Detail Cabang'}
            </span>
          </nav>

          <Link
            href="/discover"
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-soft hover:bg-paper-deep hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke direktori</span>
          </Link>
        </div>

        {query.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        ) : query.isError || !detail || !profile ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <>
            <Panel>
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-medium text-ink-mute">{profile.org_name}</p>
                    {profile.is_featured && (
                      <Badge tone="warn">
                        <Award className="mr-1 h-3 w-3" aria-hidden="true" />
                        Mitra Unggulan
                      </Badge>
                    )}
                  </div>

                  <h1 className="font-display text-3xl tracking-tight text-ink">
                    {profile.branch_name}
                  </h1>

                  {profile.is_featured && profile.featured_tagline && (
                    <p className="inline-flex items-center gap-1.5 rounded-lg border border-warn-500/35 bg-warn-50 px-3 py-1.5 text-xs font-medium text-warn-800">
                      <Award className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{profile.featured_tagline}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="neutral">{businessTypeLabel(profile.business_type)}</Badge>
                    {typeof profile.is_open_now === 'boolean' && (
                      <Badge tone={profile.is_open_now ? 'ok' : 'neutral'}>
                        <span
                          className={cn(
                            'mr-1.5 inline-block h-1.5 w-1.5 rounded-full',
                            profile.is_open_now ? 'bg-ok-600' : 'bg-ink-mute',
                          )}
                          aria-hidden="true"
                        />
                        {profile.open_status_label ??
                          (profile.is_open_now ? 'Sedang Buka' : 'Tutup')}
                      </Badge>
                    )}
                    {profile.is_emergency_ready && (
                      <Badge tone="danger">
                        <Siren className="mr-1 h-3 w-3" aria-hidden="true" />
                        IGD Siaga
                      </Badge>
                    )}
                    {profile.is_24_hours && typeof profile.is_open_now !== 'boolean' && (
                      <Badge tone="forest">
                        <Clock className="mr-1 h-3 w-3" aria-hidden="true" />
                        24 Jam
                      </Badge>
                    )}
                    <Badge tone="warn">
                      <Star className="mr-1 h-3 w-3 fill-current" aria-hidden="true" />
                      {Number(profile.average_rating).toFixed(1)} ({profile.review_count} ulasan)
                    </Badge>
                    {(profile.trust_badges ?? [])
                      .filter((tb) => Boolean(STOREFRONT_TRUST_BADGE_LABELS[tb]))
                      .map((tb) => (
                        <Badge key={tb} tone="ok">
                          <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
                          {STOREFRONT_TRUST_BADGE_LABELS[tb]}
                        </Badge>
                      ))}
                  </div>

                  {profile.description && (
                    <p className="max-w-2xl text-sm leading-relaxed text-ink-soft">
                      {profile.description}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-x-5 gap-y-1.5 pt-1 text-xs text-ink-soft">
                    {(profile.address || profile.city) && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                        {[profile.address, profile.city, profile.province]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    )}
                    {profile.phone && (
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <Phone className="h-3.5 w-3.5 text-ink-mute" aria-hidden="true" />
                        {profile.phone}
                      </span>
                    )}
                  </div>

                  {/* Aksi Cepat: Rute Google Maps, Galeri & Video, Telepon, & Media Sosial */}
                  <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pt-1 sm:flex-wrap">
                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-forest-800"
                      >
                        <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Rute Google Maps</span>
                      </a>
                    )}
                    {hasMediaGallery && (
                      <button
                        type="button"
                        onClick={() => setGalleryOpen(true)}
                        className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-forest-700/35 bg-forest-50 px-3.5 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-100"
                      >
                        <Images className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Lihat Galeri &amp; Video</span>
                        {mediaSummaryLabel && (
                          <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-forest-800">
                            {mediaSummaryLabel}
                          </span>
                        )}
                      </button>
                    )}
                    {profile.phone && (
                      <a
                        href={`tel:${profile.phone}`}
                        className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-3.5 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Telepon</span>
                      </a>
                    )}
                    {igUrl && (
                      <a
                        href={igUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-paper/60 px-3 text-xs font-medium text-ink-soft hover:border-forest-600 hover:text-ink"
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
                        className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-paper/60 px-3 text-xs font-medium text-ink-soft hover:border-forest-600 hover:text-ink"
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
                        className="touch-press inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-paper/60 px-3 text-xs font-medium text-ink-soft hover:border-forest-600 hover:text-ink"
                      >
                        <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Website</span>
                      </a>
                    )}
                  </div>
                </div>

                {detail.operating_hours.length > 0 && (
                  <div className="w-full rounded-xl border border-line bg-paper/45 p-4 lg:w-72">
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                      Jam Operasional
                    </p>
                    <dl className="mt-2 space-y-1 text-xs">
                      {detail.operating_hours.map((h) => (
                        <div key={h.day_of_week} className="flex justify-between gap-2">
                          <dt className="text-ink-soft">
                            {DAY_NAMES_ID[h.day_of_week] ?? h.day_of_week}
                          </dt>
                          <dd className="font-mono text-ink">
                            {h.is_closed
                              ? 'Tutup'
                              : `${h.open_time ?? '08:00'}–${h.close_time ?? '17:00'}`}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            </Panel>

            {/* Floating Drawer Full-Y Galeri Foto & Video Profil Cabang */}
            {hasMediaGallery && (
              <BranchMediaGalleryDrawer
                open={galleryOpen}
                branchName={profile.branch_name}
                photos={galleryPhotos}
                videoUrl={profile.video_url}
                onClose={() => setGalleryOpen(false)}
              />
            )}

            {/* Etalase Promo & Voucher Aktif Cabang — 1 Baris Horizontal Carousel + Modal Search/Infinite Scroll */}
            {(detail.promos ?? []).length > 0 && (
              <section className="rounded-2xl border border-forest-200 bg-forest-50/60 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-forest-900">
                    <Tag className="h-4 w-4 text-forest-700" aria-hidden="true" />
                    <h2>
                      Promo &amp; Voucher Aktif di Cabang Ini ({(detail.promos ?? []).length})
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    {(detail.promos ?? []).length > 3 && (
                      <div className="hidden items-center gap-1 sm:flex">
                        <button
                          type="button"
                          onClick={() => scrollPromoStrip(-1)}
                          aria-label="Geser promo ke kiri"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-forest-200 bg-white text-ink-soft hover:bg-paper-deep hover:text-ink"
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => scrollPromoStrip(1)}
                          aria-label="Geser promo ke kanan"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-forest-200 bg-white text-ink-soft hover:bg-paper-deep hover:text-ink"
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setAllPromosOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-forest-700/30 bg-white px-2.5 py-1 text-xs font-semibold text-forest-800 hover:bg-forest-50"
                    >
                      <span>Lihat Semua</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div
                  ref={promoStripRef}
                  className="mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1.5 [scrollbar-width:thin]"
                >
                  {(detail.promos ?? []).slice(0, 12).map((promo) => {
                    const isApplied = selectedPromoCode === promo.code;
                    return (
                      <div
                        key={promo.id}
                        className={cn(
                          'flex w-[285px] shrink-0 snap-start items-center justify-between gap-3 rounded-xl border bg-white p-3.5 transition-colors sm:w-[310px]',
                          isApplied
                            ? 'border-forest-700 ring-1 ring-forest-600/25'
                            : 'border-forest-200',
                        )}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{promo.name}</p>
                          <p className="mt-0.5 text-xs font-medium text-forest-700">
                            {promo.discount_type === 'PERCENTAGE' ||
                            promo.discount_type === 'PERCENT'
                              ? `Diskon ${Number(promo.discount_value)}%`
                              : `Potongan ${formatMoney(promo.discount_value)}`}
                            {Number(promo.min_order_amount ?? 0) > 0 &&
                              ` · Min. ${formatMoney(promo.min_order_amount ?? '0')}`}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-ink-mute">{promo.code}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              isApplied ? setSelectedPromoCode('') : applyPromoCode(promo.code)
                            }
                            className={cn(
                              'touch-press inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors',
                              isApplied
                                ? 'bg-forest-700 text-white hover:bg-forest-800'
                                : 'border border-forest-700 bg-forest-50 text-forest-800 hover:bg-forest-100',
                            )}
                          >
                            {isApplied && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                            <span>{isApplied ? 'Dipakai' : 'Pakai'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => copyPromoCode(promo.code)}
                            title={`Salin kode ${promo.code}`}
                            aria-label={`Salin kode ${promo.code}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-paper/50 text-ink-mute hover:bg-paper-deep hover:text-ink"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <StorefrontPromosModal
              open={allPromosOpen}
              onClose={() => setAllPromosOpen(false)}
              title={`Promo Aktif · ${profile.branch_name}`}
              subtitle="Cari kode atau nama promo — gulir ke bawah untuk memuat promo lainnya."
              orgSlug={orgSlug}
              branchCode={branchCode}
              selectedPromoCode={selectedPromoCode}
              onApplyPromo={applyPromoCode}
            />

            <div className="sticky top-14 z-10 -mx-4 bg-paper/95 px-4 py-1.5 backdrop-blur-sm sm:static sm:mx-0 sm:bg-transparent sm:p-0">
              <TabBar tabs={STOREFRONT_TABS} activeTab={activeTab} onChange={setActiveTab} />
            </div>

            <PageTransition>
              <div key={activeTab} className="animate-fade-up">
                {activeTab === 'shop' && (
                  <BranchStorefrontShopTab
                    profile={profile}
                    products={detail.products}
                    promos={detail.promos ?? []}
                    selectedPromoCode={selectedPromoCode}
                    onSelectPromoCode={setSelectedPromoCode}
                    checkoutOptions={detail.checkout_options}
                  />
                )}
                {activeTab === 'booking' && (
                  <BranchStorefrontBookingTab
                    profile={profile}
                    services={detail.services}
                    promos={detail.promos ?? []}
                    selectedPromoCode={selectedPromoCode}
                    onSelectPromoCode={setSelectedPromoCode}
                  />
                )}
                {activeTab === 'reviews' && (
                  <BranchStorefrontReviewsTab profile={profile} reviews={detail.reviews} />
                )}
              </div>
            </PageTransition>
          </>
        )}
      </main>
    </div>
  );
}
