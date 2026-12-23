import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DiscoverDirectoryView } from '@/components/public/discover-directory-view';
import { JsonLd } from '@/components/seo/json-ld';
import { fetchPublicDiscoverServer } from '@/lib/public-server-api';
import {
  buildBreadcrumbJsonLd,
  buildCityDirectoryJsonLd,
  humanizeCitySlug,
  SITE_NAME,
  slugifyCity,
} from '@/lib/seo';

interface CityDiscoverPageProps {
  params: Promise<{ city: string }>;
}

export async function generateMetadata({ params }: CityDiscoverPageProps): Promise<Metadata> {
  const { city } = await params;
  const cityName = humanizeCitySlug(city);
  const canonicalSlug = slugifyCity(cityName);
  const title = `Klinik Hewan, Petshop & Grooming di ${cityName}`;
  const description = `Temukan rekomendasi klinik dokter hewan, IGD 24 jam, petshop, salon grooming & pet hotel terpercaya di ${cityName}. Cek ulasan terverifikasi, jam buka & booking online 24/7 di ${SITE_NAME}.`;

  return {
    title,
    description,
    alternates: { canonical: `/discover/${canonicalSlug}` },
    openGraph: {
      title: `${title} · ${SITE_NAME}`,
      description,
      url: `/discover/${canonicalSlug}`,
      type: 'website',
    },
  };
}

export default async function CityDiscoverPage({ params }: CityDiscoverPageProps) {
  const { city } = await params;
  const cityName = humanizeCitySlug(city);
  const canonicalSlug = slugifyCity(cityName);
  const branches = await fetchPublicDiscoverServer({ city: cityName });

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbJsonLd([
            { name: 'Beranda', path: '/' },
            { name: 'Direktori', path: '/discover' },
            { name: cityName, path: `/discover/${canonicalSlug}` },
          ]),
          buildCityDirectoryJsonLd(cityName, null, branches, `/discover/${canonicalSlug}`),
        ]}
      />
      <Suspense fallback={null}>
        <DiscoverDirectoryView
          initialCity={cityName}
          initialBranches={branches}
          activeCitySlug={canonicalSlug}
          seoEyebrow={`Direktori Pet Care · ${cityName}`}
          seoHeading={`Klinik hewan, petshop & grooming di ${cityName}`}
          seoDescription={`Daftar mitra klinik dokter hewan, IGD 24 jam, salon grooming, pet hotel, dan toko pakan terverifikasi di area ${cityName} lengkap dengan rute peta, ulasan, dan booking online.`}
        />
      </Suspense>
    </>
  );
}
