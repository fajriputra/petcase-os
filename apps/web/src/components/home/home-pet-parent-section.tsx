import {
  ArrowRight,
  CheckCircle2,
  HeartHandshake,
  MessagesSquare,
  ShoppingBag,
  Siren,
} from 'lucide-react';
import Link from 'next/link';
import { HOME_PET_PARENT_BENEFITS } from './home.constants';

export function HomePetParentSection() {
  return (
    <section id="pet-parent" className="scroll-mt-20 border-t border-line bg-paper">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="grid grid-cols-1 gap-6 rounded-2xl border border-forest-700/20 bg-forest-50/55 p-4 sm:gap-8 sm:p-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-center">
          <div className="min-w-0">
            <div className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-forest-800 ring-1 ring-forest-700/15">
              <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Aplikasi & Portal Pemilik Anabul · Gratis 100%</span>
            </div>
            <h2 className="mt-3 font-display text-2xl tracking-tight text-ink sm:text-3xl">
              Satu Tempat Andalan untuk Semua Kebutuhan Anabulmu
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Dari booking grooming, belanja pakan kurir instan, memantau foto harian pet hotel,
              membuka buku vaksin digital, berbagi momen di Komunitas Anabul, hingga mencari klinik
              darurat IGD 24 jam.
            </p>

            <ul className="mt-5 space-y-2.5 text-sm text-ink">
              {HOME_PET_PARENT_BENEFITS.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-forest-700"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
              <Link
                href="/discover"
                className="touch-press inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
              >
                <span>Booking Petshop</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/discover/products"
                className="touch-press inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink hover:bg-paper-deep"
              >
                <ShoppingBag className="h-4 w-4 text-forest-700" aria-hidden="true" />
                <span>Belanja Produk</span>
              </Link>
              <Link
                href="/community"
                className="touch-press inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-forest-700/25 bg-white px-4 text-sm font-medium text-forest-800 hover:bg-forest-50"
              >
                <MessagesSquare className="h-4 w-4 text-forest-700" aria-hidden="true" />
                <span>Komunitas Anabul</span>
              </Link>
              <Link
                href="/emergency"
                className="touch-press inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-danger-500/40 bg-danger-50 px-4 text-sm font-medium text-danger-600 hover:bg-danger-100"
              >
                <Siren className="h-4 w-4" aria-hidden="true" />
                <span>Klinik Darurat 24 Jam</span>
              </Link>
              <Link
                href="/app"
                className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg px-3 text-sm font-medium text-forest-800 underline-offset-4 hover:underline"
              >
                Lihat Fitur Pawrents
              </Link>
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-5">
            <p className="font-mono text-xs uppercase tracking-[0.1em] text-forest-700">
              Portal Anabul Web & HP
            </p>
            <h3 className="mt-1.5 text-lg font-semibold text-ink">
              Masuk atau Daftar Akun Pemilik Hewan
            </h3>
            <p className="mt-1.5 text-sm text-ink-soft">
              Tautkan nomor telepon Anda untuk langsung melihat buku vaksin, jadwal kunjungan, foto
              pet hotel harian, menulis panduan, serta berinteraksi di komunitas dan chat dua arah
              dengan cabang langganan.
            </p>
            <div className="mt-5 grid gap-2.5">
              <Link
                href="/auth/register?type=pet_parent"
                className="touch-press inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-forest-700 px-3.5 text-sm font-medium text-white hover:bg-forest-800"
              >
                <span>Daftar Pemilik Hewan</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                href="/portal"
                className="touch-press inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-line-strong bg-paper/50 px-3.5 text-sm font-medium text-ink hover:bg-paper-deep"
              >
                Buka Portal &amp; Lacak
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
