import { HomeFooter } from '@/components/home/home-footer';
import { PublicNavbar } from './public-navbar';

export function TermsContentView() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6">
        <article className="space-y-5 rounded-2xl border border-line bg-white p-7 sm:p-9">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-forest-700">
              Dokumen Legal
            </p>
            <h1 className="mt-1.5 font-display text-3xl text-ink">Syarat & Ketentuan Layanan</h1>
            <p className="mt-1 text-xs text-ink-mute">
              Berlaku efektif untuk platform web PetCare OS
            </p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-ink-soft">
            <h2 className="text-base font-semibold text-ink">1. Ruang Lingkup Layanan</h2>
            <p>
              PetCare OS menyediakan perangkat lunak operasional SaaS bagi bisnis perawatan hewan
              (POS, inventaris, grooming, pet hotel, rekam medis veteriner, laboratorium, rawat
              inap, bedah, akuntansi) serta direktori publik, toko online cabang, dan Portal Anabul
              bagi pemilik hewan.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-ink-soft">
            <h2 className="text-base font-semibold text-ink">
              2. Tanggung Jawab Klinis & Transaksi
            </h2>
            <p>
              Keputusan medis, dosis obat, serta validitas diagnosis sepenuhnya berada pada tanggung
              jawab dokter hewan berizin di masing-masing cabang. Transaksi belanja toko online dan
              pengiriman kurir merupakan perikatan langsung antara pelanggan dan mitra cabang.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-ink-soft">
            <h2 className="text-base font-semibold text-ink">3. Isolasi Data & Integritas Rekam</h2>
            <p>
              Rekam medis yang telah difinalisasi dan jurnal transaksi yang telah diposting bersifat
              permanen dan hanya dapat dikoreksi melalui amandemen atau jurnal pembalik berjejak
              audit.
            </p>
          </section>
        </article>
      </main>
      <HomeFooter />
    </div>
  );
}
