import type { Metadata } from 'next';
import { PetParentAppLandingView } from '@/components/public/pet-parent-app-landing-view';

export const metadata: Metadata = {
  title: 'Portal & Aplikasi Pemilik Hewan (Pet Parent)',
  description:
    'Gratis 100% untuk pemilik anabul: buku vaksin digital, resep dokter, foto harian pet hotel, booking 24/7, lacak pesanan, dan chat langsung dengan cabang.',
  alternates: { canonical: '/app' },
};

export default function PetParentAppPage() {
  return <PetParentAppLandingView />;
}
