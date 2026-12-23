import type { Metadata } from 'next';
import { HelpCenterView } from '@/components/public/help-center-view';

export const metadata: Metadata = {
  title: 'Pusat Bantuan & Dukungan',
  description:
    'Panduan cepat penggunaan Pawsnora untuk pemilik anabul, kasir petshop, groomer, dan klinik hewan serta kontak dukungan operasional.',
  alternates: { canonical: '/help' },
};

export default function HelpPage() {
  return <HelpCenterView />;
}
