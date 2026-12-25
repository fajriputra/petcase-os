'use client';

import Link from 'next/link';
import { Wordmark } from '@/components/ui/logo';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';

export function HomeFooter() {
  const siteConfig = usePublicSiteConfig();
  const profile = siteConfig.data?.site_profile;

  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Wordmark />
            <p className="text-sm leading-relaxed text-ink-soft">
              {profile?.footer_summary ??
                'Ekosistem digital untuk pemilik hewan dan pelaku usaha pet care di Indonesia—mendukung zona waktu WIB/WITA/WIT, pembayaran lokal QRIS, serta perlindungan data pribadi sesuai UU PDP.'}
            </p>
            <div className="pt-1 text-xs text-ink-mute">
              <p>
                Dukungan Operasional: {profile?.support_hours ?? 'Senin–Sabtu, 08.00–20.00 WIB'}
              </p>
              <p className="mt-0.5 font-mono text-ink-soft">
                {profile?.support_email ?? 'hellopawsnora@gmail.com'}
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
              Lini Bisnis
            </p>
            <ul className="mt-3 space-y-2 text-sm text-ink-soft">
              <li>
                <Link href="/#module" className="hover:text-forest-700 hover:underline">
                  Salon Grooming & Spa
                </Link>
              </li>
              <li>
                <Link href="/#module" className="hover:text-forest-700 hover:underline">
                  Kasir POS, Stok & Toko Online
                </Link>
              </li>
              <li>
                <Link href="/#module" className="hover:text-forest-700 hover:underline">
                  Penitipan Pet Hotel
                </Link>
              </li>
              <li>
                <Link href="/#module" className="hover:text-forest-700 hover:underline">
                  Klinik & Rumah Sakit Hewan
                </Link>
              </li>
              <li>
                <Link href="/#pricing" className="hover:text-forest-700 hover:underline">
                  Paket & Harga Langganan
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
              Direktori & Pawrents
            </p>
            <ul className="mt-3 space-y-2 text-sm text-ink-soft">
              <li>
                <Link href="/app" className="hover:text-forest-700 hover:underline">
                  Aplikasi & Portal Anabul
                </Link>
              </li>
              <li>
                <Link href="/discover" className="hover:text-forest-700 hover:underline">
                  Cari Petshop & Klinik Terdekat
                </Link>
              </li>
              <li>
                <Link href="/discover/products" className="hover:text-forest-700 hover:underline">
                  Belanja Produk Petshop
                </Link>
              </li>
              <li>
                <Link href="/emergency" className="hover:text-forest-700 hover:underline">
                  Klinik Darurat 24 Jam
                </Link>
              </li>
              <li>
                <Link href="/guides" className="hover:text-forest-700 hover:underline">
                  Panduan Kesehatan Anabul
                </Link>
              </li>
              <li>
                <Link href="/portal" className="hover:text-forest-700 hover:underline">
                  Lacak Pesanan & Booking
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
              Bantuan & Legal
            </p>
            <ul className="mt-3 space-y-2 text-sm text-ink-soft">
              <li>
                <Link href="/help" className="hover:text-forest-700 hover:underline">
                  Pusat Bantuan & Kontak
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-forest-700 hover:underline">
                  Tentang Pawsnora
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-forest-700 hover:underline">
                  Syarat & Ketentuan
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-forest-700 hover:underline">
                  Kebijakan Privasi (UU PDP)
                </Link>
              </li>
              <li>
                <Link href="/account-deletion" className="hover:text-forest-700 hover:underline">
                  Penghapusan Akun & Data
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-5 text-xs text-ink-mute">
          <span>© {new Date().getFullYear()} Pawsnora. Seluruh hak cipta dilindungi.</span>
          <span>Dirancang untuk petshop, grooming, boarding, klinik & RS hewan Indonesia.</span>
        </div>
      </div>
    </footer>
  );
}
