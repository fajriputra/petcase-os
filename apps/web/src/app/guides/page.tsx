import type { Metadata } from 'next';
import { GuidesIndexView } from '@/components/public/guides-index-view';
import { JsonLd } from '@/components/seo/json-ld';
import { buildBreadcrumbJsonLd, SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Panduan Perawatan, Vaksinasi & Kesehatan Kucing Anjing',
  description: `Kumpulan artikel panduan terkurasi untuk pemilik kucing dan anjing di Indonesia: jadwal vaksinasi, tanda darurat IGD 24 jam, tips grooming, pet hotel & nutrisi bersama mitra ${SITE_NAME}.`,
  alternates: { canonical: '/guides' },
};

export default function GuidesIndexPage() {
  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: 'Beranda', path: '/' },
          { name: 'Panduan', path: '/guides' },
        ])}
      />
      <GuidesIndexView />
    </>
  );
}
