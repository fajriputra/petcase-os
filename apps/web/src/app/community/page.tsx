import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CommunityFeedView } from '@/components/community/community-feed-view';
import { JsonLd } from '@/components/seo/json-ld';
import { buildBreadcrumbJsonLd, SITE_NAME } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Komunitas Pecinta Hewan, Tanya Dokter & Adopsi',
  description: `Media sosial hangat khusus pemilik kucing, anjing, dan pecinta hewan di Indonesia: bagikan momen lucu anabul, tanya dokter hewan terverifikasi, info hewan hilang & adopsi di ${SITE_NAME}.`,
  alternates: { canonical: '/community' },
  openGraph: {
    type: 'website',
    title: `Komunitas Pecinta Hewan · ${SITE_NAME}`,
    description:
      'Bagikan momen gemas anabul, diskusi bersama dokter hewan terverifikasi, info hewan hilang, dan adopsi penuh kasih.',
    url: '/community',
  },
};

export default function CommunityPage() {
  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: 'Beranda', path: '/' },
          { name: 'Komunitas', path: '/community' },
        ])}
      />
      <Suspense fallback={null}>
        <CommunityFeedView />
      </Suspense>
    </>
  );
}
