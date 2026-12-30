'use client';

import { Info } from 'lucide-react';
import { WAREHOUSE_TYPE_GUIDES } from './inventory.constants';

/**
 * Panduan ringkas kegunaan 4 tipe gudang penyimpanan agar staf memilih tipe yang tepat
 * sebelum membuat gudang baru atau memindahkan stok.
 */
export function WarehouseGuideCard() {
  return (
    <div className="mb-4 rounded-xl border border-forest-600/20 bg-forest-50/45 p-4">
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-2.5">
          <div>
            <p className="text-sm font-semibold text-ink">Panduan Kegunaan Gudang</p>
            <p className="text-xs text-ink-soft">
              Pilih tipe gudang sesuai fungsi operasionalnya. Kode gudang akan dibuat otomatis bila
              kolom kode dikosongkan.
            </p>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {WAREHOUSE_TYPE_GUIDES.map((item) => (
              <div
                key={item.type}
                className="rounded-lg border border-line/80 bg-white/90 px-3 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">{item.title}</span>
                  <span className="font-mono text-[10px] text-forest-800">{item.codePrefix}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-soft">{item.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
