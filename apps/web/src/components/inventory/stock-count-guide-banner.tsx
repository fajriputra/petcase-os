'use client';

import { EyeOff, Info } from 'lucide-react';

/**
 * Panduan alur Stock Opname & cara kerja Mode Blind agar petugas gudang dan penyetuju
 * memahami tiap tahapan hingga selisih diposting ke buku besar.
 */
export function StockCountGuideBanner() {
  return (
    <div className="mb-4 rounded-xl border border-forest-600/20 bg-forest-50/45 p-4">
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-ink">Panduan Alur Opname &amp; Mode Blind</p>
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2 py-0.5 text-[11px] font-medium text-ink-soft">
              <EyeOff className="h-3 w-3 text-forest-700" aria-hidden="true" />
              Mode Blind menyembunyikan stok sistem di server
            </span>
          </div>
          <ol className="grid gap-2 text-xs text-ink-soft sm:grid-cols-2 lg:grid-cols-4">
            <li className="rounded-lg border border-line/80 bg-white/90 px-3 py-2">
              <strong className="text-ink">1. Mulai Sesi</strong> — Sistem mengambil snapshot saldo
              saat ini pada gudang terpilih.
            </li>
            <li className="rounded-lg border border-line/80 bg-white/90 px-3 py-2">
              <strong className="text-ink">2. Input Hitungan Fisik</strong> — Petugas menghitung
              barang di rak. Pada Mode Blind, kolom stok sistem &amp; selisih disembunyikan agar
              hasil objektif.
            </li>
            <li className="rounded-lg border border-line/80 bg-white/90 px-3 py-2">
              <strong className="text-ink">3. Ajukan &amp; Tinjau Selisih</strong> — Setelah
              diajukan, perbandingan Stok Sistem vs Fisik terbuka bagi penyetuju.
            </li>
            <li className="rounded-lg border border-line/80 bg-white/90 px-3 py-2">
              <strong className="text-ink">4. Setujui &amp; Posting</strong> — Selisih otomatis
              dicatat ke buku besar mutasi stok.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
