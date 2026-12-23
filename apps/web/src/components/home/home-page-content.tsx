'use client';

import { PublicNavbar } from '@/components/public/public-navbar';
import { useAutoGpsLocation } from '@/hooks/use-auto-gps';
import { HomeAdvantageGridSection } from './home-advantage-grid-section';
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
  const { coords, locating, requestLocation } = useAutoGpsLocation();

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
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
        <HomeFeaturedDirectory
          coords={coords}
          locating={locating}
          onRequestGps={() =>
            requestLocation({
              successMessage: 'Daftar mitra diurutkan berdasarkan jarak terdekat.',
            })
          }
        />
        <HomePromosSection coords={coords} />
        <HomeModuleShowcaseSection />
        <HomePetParentSection />
        <HomeAdvantageGridSection />
        <HomeTrustSection />
        <HomePricingSection />
        <HomeGuidesPreviewSection />
        <HomeFaqSection />
        <HomeBottomCtaSection />
      </main>
      <HomeFooter />
    </div>
  );
}
