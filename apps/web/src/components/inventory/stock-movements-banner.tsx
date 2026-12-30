'use client';

import { Info, ShieldCheck } from 'lucide-react';

/**
 * Banner informasi sifat buku besar Kartu Mutasi Stok (read-only / append-only)
 * untuk menjaga integritas jejak audit dan valuasi FIFO/WAC.
 */
export function StockMovementsBanner() {
  return (
    <div className="mb-4 rounded-xl border border-forest-600/20 bg-forest-50/45 p-3.5 sm:p-4">
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold text-ink sm:text-sm">
              Buku Besar Mutasi Bersifat Hanya-Baca (Append-Only)
            </p>
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2 py-0.5 text-[11px] font-medium text-ink-soft">
              <ShieldCheck className="h-3 w-3 text-forest-700" aria-hidden="true" />
              Integritas Audit &amp; Valuasi FIFO/WAC
            </span>
          </div>
          <p className="text-xs leading-relaxed text-ink-soft">
            Kartu Mutasi Stok bersifat <strong>read-only / append-only</strong> (tidak pernah
            menghapus riwayat) untuk menjaga integritas audit &amp; valuasi <strong>FIFO/WAC</strong>
            . Mutasi otomatis dari transaksi operasional (POS, PO/GRN, Farmasi, Pemakaian Klinis,
            Transfer, Stock Opname) bersifat hanya-baca, sedangkan mutasi manual (Saldo Awal,
            Penyesuaian, Retur, Rusak/Susut) dapat dikoreksi atau dibatalkan via{' '}
            <strong>jurnal pembalik otomatis</strong>.
          </p>
        </div>
      </div>
    </div>
  );
}
