import type { Metadata } from 'next';
import { EmergencyDirectoryView } from '@/components/public/emergency-directory-view';
import { SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'IGD Hewan Darurat 24 Jam Terdekat',
  description: `Temukan klinik dan rumah sakit hewan siaga IGD darurat 24 jam terdekat berdasarkan GPS lengkap dengan tombol telepon cepat dan rute Google Maps di ${SITE_NAME}.`,
  alternates: { canonical: '/emergency' },
};

export default function EmergencyDirectoryPage() {
  return <EmergencyDirectoryView />;
}
