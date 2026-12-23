import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DiscoverDirectoryView } from '@/components/public/discover-directory-view';
import { SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Direktori Klinik Hewan, Petshop & Grooming Terdekat',
  description: `Cari klinik dokter hewan, rumah sakit hewan, petshop, salon grooming & pet hotel terdekat di seluruh Indonesia lengkap dengan peta GPS, jam buka, dan ulasan terverifikasi di ${SITE_NAME}.`,
  alternates: { canonical: '/discover' },
};

export default function DiscoverPage() {
  return (
    <Suspense fallback={null}>
      <DiscoverDirectoryView />
    </Suspense>
  );
}
