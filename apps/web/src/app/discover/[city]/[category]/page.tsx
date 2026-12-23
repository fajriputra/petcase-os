import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { DiscoverDirectoryView } from '@/components/public/discover-directory-view';
import { JsonLd } from '@/components/seo/json-ld';
import { fetchPublicDiscoverServer } from '@/lib/public-server-api';
import {
  buildBreadcrumbJsonLd,
  buildCityDirectoryJsonLd,
  findSeoCategory,
  humanizeCitySlug,
  SITE_NAME,
  slugifyCity,
} from '@/lib/seo';

interface CityCategoryDiscoverPageProps {
  params: Promise<{ city: string; category: string }>;
}

export async function generateMetadata({
  params,
}: CityCategoryDiscoverPageProps): Promise<Metadata> {
  const { city, category } = await params;
  const cat = findSeoCategory(category);
  if (!cat) {
    return { title: 'Kategori Tidak Ditemukan' };
  }
  const cityName = humanizeCitySlug(city);
  const canonicalCity = slugifyCity(cityName);
  const title = `${cat.label} Terbaik di ${cityName}`;
  const description = `${cat.description} Bandingkan lokasi terdekat, jam operasional, promo aktif & ulasan terverifikasi di ${cityName} melalui ${SITE_NAME}.`;
  const canonical = `/discover/${canonicalCity}/${cat.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${title} · ${SITE_NAME}`,
      description,
      url: canonical,
      type: 'website',
    },
  };
}

export default async function CityCategoryDiscoverPage({ params }: CityCategoryDiscoverPageProps) {
  const { city, category } = await params;
  const cat = findSeoCategory(category);
  if (!cat) {
    notFound();
  }

  const cityName = humanizeCitySlug(city);
  const canonicalCity = slugifyCity(cityName);
  const canonicalPath = `/discover/${canonicalCity}/${cat.slug}`;

  const branches = await fetchPublicDiscoverServer({
    city: cityName,
    business_type: cat.businessType,
    q: cat.keyword,
    emergency_only: cat.emergencyOnly ? 'true' : undefined,
    open_24h: cat.open24h ? 'true' : undefined,
    ecommerce_only: cat.ecommerceOnly ? 'true' : undefined,
  });

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd([
            { name: 'Beranda', path: '/' },
            { name: 'Direktori', path: '/discover' },
            { name: cityName, path: `/discover/${canonicalCity}` },
            { name: cat.label, path: canonicalPath },
          ]),
          buildCityDirectoryJsonLd(cityName, cat.label, branches, canonicalPath),
        ]}
      />
      <Suspense fallback={null}>
        <DiscoverDirectoryView
          initialCity={cityName}
          initialBusinessType={cat.businessType}
          initialKeyword={cat.keyword}
          initialEmergencyOnly={cat.emergencyOnly}
          initialOpen24h={cat.open24h}
          initialEcommerceOnly={cat.ecommerceOnly}
          initialBranches={branches}
          activeCitySlug={canonicalCity}
          activeCategorySlug={cat.slug}
          seoEyebrow={`${cat.shortLabel} · ${cityName}`}
          seoHeading={`${cat.label} di ${cityName}`}
          seoDescription={`${cat.description} Urutkan berdasarkan GPS terdekat atau langsung buka halaman cabang untuk booking 24/7 dan belanja online.`}
        />
      </Suspense>
    </>
  );
}
