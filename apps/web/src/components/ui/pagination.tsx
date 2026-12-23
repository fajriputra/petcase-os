'use client';

import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Combobox } from './combobox';
import { PAGE_SIZE_OPTIONS } from './pagination.constants';
import type { TablePaginationProps } from './pagination.types';
import { getPaginationRange } from './pagination.utils';

export function TablePagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  onPageChange,
  onPageSizeChange,
}: TablePaginationProps) {
  if (totalItems === 0) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);
  const tokens = getPaginationRange(currentPage, Math.max(totalPages, 1));

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-line bg-paper/30 px-4 py-3 sm:flex-row sm:px-5">
      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
        <span className="tabular-nums">
          Menampilkan <strong className="font-semibold text-ink">{startItem}</strong>–
          <strong className="font-semibold text-ink">{endItem}</strong> dari{' '}
          <strong className="font-semibold text-ink">{totalItems}</strong> data
        </span>

        <Combobox
          size="sm"
          searchable={false}
          placeholder="Jumlah baris"
          value={String(pageSize)}
          options={pageSizeOptions}
          aria-label="Jumlah baris per halaman"
          className="h-8 w-36 text-xs font-medium"
          onValueChange={(next) => onPageSizeChange(Number(next))}
        />
      </div>

      {totalPages > 1 && (
        <nav aria-label="Navigasi halaman" className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
            aria-label="Halaman sebelumnya"
            className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-ink transition-colors hover:bg-paper-deep disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sebelumnya</span>
          </button>

          {tokens.map((token) =>
            typeof token === 'number' ? (
              <button
                key={token}
                type="button"
                aria-current={token === currentPage ? 'page' : undefined}
                onClick={() => onPageChange(token)}
                className={cn(
                  'inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-medium tabular-nums transition-colors',
                  token === currentPage
                    ? 'bg-forest-700 text-white shadow-xs'
                    : 'border border-transparent text-ink-soft hover:border-line hover:bg-white hover:text-ink',
                )}
              >
                {token}
              </button>
            ) : (
              <span
                key={token}
                aria-hidden="true"
                className="inline-flex h-8 w-7 items-center justify-center text-ink-mute"
              >
                <MoreHorizontal className="h-4 w-4" />
              </span>
            ),
          )}

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
            aria-label="Halaman berikutnya"
            className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-ink transition-colors hover:bg-paper-deep disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </nav>
      )}
    </div>
  );
}
