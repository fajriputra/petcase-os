import type { Metadata } from 'next';
import { GlobalProductsDirectoryView } from '@/components/public/global-products-directory-view';
import { SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Belanja Produk Petshop & Pakan Hewan Terdekat',
  description: `Beli pakan kucing, pakan anjing, vitamin, pasir & perlengkapan hewan asli langsung dari stok cabang petshop mitra ${SITE_NAME} dengan pembayaran QRIS dan kurir instan/reguler.`,
  alternates: { canonical: '/discover/products' },
};

export default function DiscoverProductsPage() {
  return <GlobalProductsDirectoryView />;
}
