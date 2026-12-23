import Link from 'next/link';
import { HomeFooter } from '@/components/home/home-footer';
import { PublicNavbar } from './public-navbar';

export function PrivacyContentView() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6">
        <article className="space-y-5 rounded-2xl border border-line bg-white p-7 sm:p-9">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
              Kepatuhan UU No. 27 Tahun 2022 (UU PDP)
            </p>
            <h1 className="mt-1.5 font-display text-3xl text-ink">Kebijakan Privasi</h1>
            <p className="mt-1 text-xs text-ink-mute">Diperbarui Desember 2026</p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-ink-soft">
            <h2 className="text-base font-semibold text-ink">1. Data yang Diproses</h2>
            <p>
              Kami memproses data identitas akun (nama, email, nomor telepon), profil cabang, data
              pelanggan & hewan peliharaan, transaksi operasional, serta kredensial integrasi yang
              disimpan terenkripsi.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-ink-soft">
            <h2 className="text-base font-semibold text-ink">2. Isolasi & Keamanan Data</h2>
            <p>
              Seluruh data bisnis dipisahkan per organisasi dengan kontrol akses berbasis peran per
              cabang, autentikasi sesi aman, MFA/Passkey, serta log audit akses medis.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-ink-soft">
            <h2 className="text-base font-semibold text-ink">
              3. Hak Subjek Data & Penghapusan Akun
            </h2>
            <p>
              Sesuai UU PDP, Anda berhak mengakses, memperbaiki, atau mengajukan penghapusan akun
              secara mandiri melalui{' '}
              <Link href="/account-deletion" className="font-medium text-forest-700 underline">
                halaman Penghapusan Akun Mandiri
              </Link>
              . Data transaksi keuangan dan rekam medis yang tunduk pada kewajiban retensi hukum
              akan dianonimkan atau dipertahankan sesuai ketentuan perundang-undangan.
            </p>
          </section>
        </article>
      </main>
      <HomeFooter />
    </div>
  );
}
