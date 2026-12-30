'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { PageTransition } from '@/components/motion/page-transition';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { TabBar, type TabItem } from '@/components/ui/tab-bar';
import { apiRequest } from '@/lib/api-client';
import { slugifyCity } from '@/lib/seo';
import { toast } from '@/stores/toast.store';
import { BranchMediaGalleryDrawer } from './branch-media-gallery-drawer';
import { BranchStorefrontBookingTab } from './branch-storefront-booking-tab';
import { BranchStorefrontReviewsTab } from './branch-storefront-reviews-tab';
import { BranchStorefrontShopTab } from './branch-storefront-shop-tab';
import type { StorefrontTabId } from './public.constants';
import type { PublicBranchDetail } from './public.types';
import { PublicNavbar } from './public-navbar';
import { StorefrontHeroBanner } from './storefront-hero-banner';
import { StorefrontPromoStrip } from './storefront-promo-strip';
import { StorefrontPromosModal } from './storefront-promos-modal';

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

  function jumpToReviewsTab() {
    setActiveTab('reviews');
    window.setTimeout(() => {
      document
        .getElementById('storefront-tabs-anchor')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  const detail = query.data;
  const profile = detail?.profile;
  const galleryPhotos = profile?.gallery_photos ?? [];
  const hasMediaGallery = galleryPhotos.length > 0 || Boolean(profile?.video_url);

  const storefrontTabs = useMemo<readonly TabItem<StorefrontTabId>[]>(() => {
    const productCount = detail?.products.length ?? 0;
    const reviewCount = Math.max(profile?.review_count ?? 0, detail?.reviews.length ?? 0);
    return [
      {
        id: 'shop',
        label: productCount > 0 ? `Belanja Toko Online (${productCount})` : 'Belanja Toko Online',
      },
      {
        id: 'booking',
        label: 'Booking Online 24/7',
      },
      {
        id: 'reviews',
        label: reviewCount > 0 ? `Ulasan Pelanggan (${reviewCount})` : 'Ulasan Pelanggan',
      },
    ];
  }, [detail?.products.length, detail?.reviews.length, profile?.review_count]);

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
            <Skeleton className="h-72 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-72 w-full rounded-2xl" />
          </div>
        ) : query.isError || !detail || !profile ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <>
            <StorefrontHeroBanner
              profile={profile}
              operatingHours={detail.operating_hours}
              onOpenGallery={() => setGalleryOpen(true)}
              onJumpToReviews={jumpToReviewsTab}
            />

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

            {/* Etalase Kupon Promo Aktif Cabang bergaya Tiket Diskon */}
            <StorefrontPromoStrip
              promos={detail.promos ?? []}
              selectedPromoCode={selectedPromoCode}
              onApplyPromo={applyPromoCode}
              onClearPromo={() => setSelectedPromoCode('')}
              onCopyPromo={copyPromoCode}
              onOpenAllPromos={() => setAllPromosOpen(true)}
            />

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

            <div
              id="storefront-tabs-anchor"
              className="sticky top-14 z-10 -mx-4 bg-paper/95 px-4 py-1.5 backdrop-blur-sm sm:static sm:mx-0 sm:bg-transparent sm:p-0"
            >
              <TabBar tabs={storefrontTabs} activeTab={activeTab} onChange={setActiveTab} />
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
