import type { Metadata } from 'next';
import { StatusPageShell } from '@/components/shared/status-page-shell';

export const metadata: Metadata = {
  title: 'Halaman Tidak Ditemukan (404)',
  description: 'Halaman yang Anda cari di Pawsnora tidak ditemukan atau sudah dipindahkan.',
  robots: { index: false, follow: false },
};

export default function NotFoundPage() {
  return <StatusPageShell variant="404" />;
}
