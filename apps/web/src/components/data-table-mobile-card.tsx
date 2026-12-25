'use client';

import { flexRender } from '@tanstack/react-table';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import type { DataTableMobileCardProps } from './data-table-mobile-card.types';
import { classifyMobileRowCells, resolveMobileCellLabel } from './data-table.utils';

/**
 * Kartu item responsif 3-Lapis untuk tampilan tabel di perangkat mobile (< md):
 * - Header: Judul utama + Badge status
 * - Body: Maksimal 4 atribut inti dalam grid 2 kolom lega (tanpa pemotongan teks sempit)
 * - Expandable Overflow: Sisa kolom (jika >4) disembunyikan rapi di balik tombol "Lihat detail lainnya"
 * - Footer: Tombol aksi tanpa wrap
 */
export function DataTableMobileCard<TData>({ row }: DataTableMobileCardProps<TData>) {
  const [expanded, setExpanded] = useState(false);
  const cells = row.getVisibleCells();
  const { primaryCell, statusCell, coreCells, overflowCells, actionCells } = classifyMobileRowCells(
    cells,
    4,
  );

  return (
    <li className="rounded-xl border border-line bg-white p-3.5 text-sm shadow-2xs transition-colors">
      {/* Lapis 1: Header (Identitas Utama + Status) */}
      {(primaryCell || statusCell) && (
        <div className="flex items-start justify-between gap-2.5">
          {primaryCell && (
            <div className="min-w-0 flex-1 break-words font-medium text-ink">
              {flexRender(primaryCell.column.columnDef.cell, primaryCell.getContext())}
            </div>
          )}
          {statusCell && (
            <div className="shrink-0">
              {flexRender(statusCell.column.columnDef.cell, statusCell.getContext())}
            </div>
          )}
        </div>
      )}

      {/* Lapis 2: Body (Atribut Kunci 2 Kolom) */}
      {coreCells.length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-line/70 pt-2.5 text-xs">
          {coreCells.map((cell) => (
            <div key={cell.id} className="min-w-0 space-y-0.5">
              <dt className="text-[10px] font-medium uppercase tracking-wide text-ink-mute">
                {resolveMobileCellLabel(cell)}
              </dt>
              <dd className="min-w-0 break-words text-ink">
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {/* Overflow Details (jika tabel memiliki > 6 kolom) */}
      {overflowCells.length > 0 && (
        <div className="mt-2.5">
          {expanded && (
            <dl className="mb-2 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-dashed border-line pt-2.5 text-xs">
              {overflowCells.map((cell) => (
                <div key={cell.id} className="min-w-0 space-y-0.5">
                  <dt className="text-[10px] font-medium uppercase tracking-wide text-ink-mute">
                    {resolveMobileCellLabel(cell)}
                  </dt>
                  <dd className="min-w-0 break-words text-ink">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-forest-700 hover:underline"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sembunyikan detail tambahan</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lihat {overflowCells.length} info lainnya</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Lapis 3: Footer Aksi */}
      {actionCells.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-2.5">
          {actionCells.map((cell) => (
            <div key={cell.id} className="flex flex-wrap items-center gap-2">
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </div>
          ))}
        </div>
      )}
    </li>
  );
}
