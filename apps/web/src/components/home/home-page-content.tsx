'use client';

import { RevealOnScroll } from '@/components/motion/reveal-on-scroll';
import { PublicNavbar } from '@/components/public/public-navbar';
import { useAutoGpsLocation } from '@/hooks/use-auto-gps';
import { HomeAdvantageGridSection } from './home-advantage-grid-section';
import { HomeAnnouncementBanner } from './home-announcement-banner';
import { HomeBottomCtaSection } from './home-bottom-cta-section';
import { HomeFaqSection } from './home-faq-section';
import { HomeFeaturedDirectory } from './home-featured-directory';
import { HomeFooter } from './home-footer';
import { HomeGuidesPreviewSection } from './home-guides-preview-section';
import { HomeHeroSection } from './home-hero-section';
import { HomeModuleShowcaseSection } from './home-module-showcase-section';
import { HomePetParentSection } from './home-pet-parent-section';
import { HomePricingSection } from './home-pricing-section';
import { HomePromosSection } from './home-promos-section';
import { HomeTrustSection } from './home-trust-section';

/**
 * Alur beranda orisinal Pawsnora:
 * Hero Bento Asimetris -> Mitra Terverifikasi Live -> Promo Publik -> Simulasi 6 Modul -> Portal Anabul ->
 * 12 Kapabilitas -> Arsitektur & Keamanan -> Paket Modular -> Panduan -> FAQ -> CTA & Footer.
 */
export function HomePageContent() {
  const {
    coords,
    locationLabel,
    locationSource,
    locationAccuracyM,
    locating,
    requestLocation,
    setManualLocation,
    clearGps,
  } = useAutoGpsLocation();

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <HomeAnnouncementBanner />
      <main className="flex-1">
        <HomeHeroSection
          gpsActive={Boolean(coords)}
          locating={locating}
          onRequestGps={() =>
            requestLocation({
              successMessage: 'Lokasi terdeteksi! Mitra terdekat ditampilkan di bawah.',
              onDetected: () => {
                document.getElementById('mitra-terdekat')?.scrollIntoView({ behavior: 'smooth' });
              },
            })
          }
        />
        <RevealOnScroll>
          <HomeFeaturedDirectory
            coords={coords}
            locationLabel={locationLabel}
            locationSource={locationSource}
            locationAccuracyM={locationAccuracyM}
            locating={locating}
            onRequestGps={() =>
              requestLocation({
                successMessage: 'Daftar mitra diurutkan berdasarkan jarak terdekat.',
              })
            }
            onSelectManual={setManualLocation}
            onClearGps={clearGps}
          />
        </RevealOnScroll>
        <RevealOnScroll>
          <HomePromosSection coords={coords} />
        </RevealOnScroll>
        <RevealOnScroll>
          <HomeModuleShowcaseSection />
        </RevealOnScroll>
        <RevealOnScroll>
          <HomePetParentSection />
        </RevealOnScroll>
        <RevealOnScroll>
          <HomeAdvantageGridSection />
        </RevealOnScroll>
        <RevealOnScroll>
          <HomeTrustSection />
        </RevealOnScroll>
        <RevealOnScroll>
          <HomePricingSection />
        </RevealOnScroll>
        <RevealOnScroll>
          <HomeGuidesPreviewSection />
        </RevealOnScroll>
        <RevealOnScroll>
          <HomeFaqSection />
        </RevealOnScroll>
        <RevealOnScroll variant="scale">
          <HomeBottomCtaSection />
        </RevealOnScroll>
      </main>
      <HomeFooter />
    </div>
  );
}
