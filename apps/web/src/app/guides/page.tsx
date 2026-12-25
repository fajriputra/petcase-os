import type { Metadata } from 'next';
import { GuidesIndexView } from '@/components/public/guides-index-view';
import { PET_CARE_GUIDES } from '@/components/public/guides.constants';
import { mapCmsArticleToGuide } from '@/components/public/guides.types';
import { JsonLd } from '@/components/seo/json-ld';
import { fetchPublicCmsArticlesServer } from '@/lib/public-server-api';
import { buildBreadcrumbJsonLd, SITE_NAME } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Panduan Perawatan, Vaksinasi & Kesehatan Kucing Anjing',
  description: `Kumpulan artikel panduan terkurasi untuk pemilik kucing dan anjing di Indonesia: jadwal vaksinasi, tanda darurat IGD 24 jam, tips grooming, pet hotel & nutrisi bersama mitra ${SITE_NAME}.`,
  alternates: { canonical: '/guides' },
};

export default async function GuidesIndexPage() {
  const cmsArticles = await fetchPublicCmsArticlesServer();
  const initialGuides =
    cmsArticles.length > 0 ? cmsArticles.map(mapCmsArticleToGuide) : [...PET_CARE_GUIDES];

  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: 'Beranda', path: '/' },
          { name: 'Panduan', path: '/guides' },
        ])}
      />
      <GuidesIndexView initialGuides={initialGuides} />
    </>
  );
}
