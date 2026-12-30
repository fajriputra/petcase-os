'use client';

import { BookOpenCheck, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { useState } from 'react';

export function JournalGuideBanner() {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-xl border border-forest-700/15 bg-forest-50/60 px-4 py-3 text-sm text-ink">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-forest-700/10 text-forest-800">
            <Info className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="font-semibold text-forest-900">Panduan Singkat Jurnal Umum</p>
            <p className="text-xs text-ink-soft">
              Pahami alur pencatatan double-entry, Auto-Post Faktur &amp; Biaya, Posting permanen,
              dan Balik Jurnal.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-forest-700/20 bg-white px-2.5 py-1.5 text-xs font-medium text-forest-800 transition-colors hover:bg-forest-50"
        >
          {expanded ? 'Sembunyikan' : 'Lihat Panduan'}
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {expanded && (
        <div className="mt-3 grid gap-2.5 border-t border-forest-700/15 pt-3 text-xs leading-relaxed text-ink-soft sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-forest-700/10 bg-white/90 p-3">
            <p className="mb-1 flex items-center gap-1.5 font-semibold text-forest-900">
              <BookOpenCheck className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              1. Kegunaan Jurnal Umum
            </p>
            <p>
              Catat transaksi non-otomatis seperti setoran modal, transfer kas-bank, penyesuaian,
              atau penyusutan dengan prinsip <strong>Total Debit = Total Kredit</strong>.
            </p>
          </div>
          <div className="rounded-lg border border-forest-700/10 bg-white/90 p-3">
            <p className="mb-1 font-semibold text-forest-900">2. Auto-Post Faktur &amp; Biaya</p>
            <p>
              Tarik otomatis seluruh faktur penjualan (terbit/lunas) dan catatan beban operasional
              yang belum masuk buku besar — termasuk biaya yang jurnal sebelumnya telah dibalik.
            </p>
          </div>
          <div className="rounded-lg border border-forest-700/10 bg-white/90 p-3">
            <p className="mb-1 font-semibold text-forest-900">
              3. Posting (Draf &rarr; Diposting)
            </p>
            <p>
              Jurnal <strong>Draf</strong> masih dapat diubah atau dihapus. Setelah{' '}
              <strong>Diposting</strong>, jurnal terkunci (<em>immutable</em>) dan langsung masuk ke
              Laba Rugi, Neraca, dan Neraca Saldo.
            </p>
          </div>
          <div className="rounded-lg border border-forest-700/10 bg-white/90 p-3">
            <p className="mb-1 font-semibold text-forest-900">4. Balik Jurnal (Reverse)</p>
            <p>
              Jika ada kekeliruan pada jurnal terposting, gunakan <strong>Balik Jurnal</strong>.
              Sistem menerbitkan jurnal pembalik (Debit &harr; Kredit tertukar) agar jejak audit
              tetap utuh.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
