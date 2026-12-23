import type { Metadata } from 'next';
import { AboutPetCareView } from '@/components/public/about-pet-care-view';

export const metadata: Metadata = {
  title: 'Tentang Pawsnora',
  description:
    'Mengenal misi Pawsnora dalam menghubungkan pemilik hewan dengan klinik hewan, petshop, grooming & pet hotel modern di seluruh Indonesia.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return <AboutPetCareView />;
}
