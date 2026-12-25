'use client';

import { ChevronDown, Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { MobileInfiniteFooterProps } from './mobile-infinite-footer.types';

/**
 * Footer Infinite Scroll hibrida khusus mobile (< md):
 * - Memuat otomatis via IntersectionObserver pada 2 halaman pertama agar terasa seperti aplikasi native.
 * - Setelah ambang batas, beralih ke tombol sentuh "Muat data lagi" agar pengguna tidak mengalami "footer chasing".
 */
export function MobileInfiniteFooter({
  loadedCount,
  totalItems,
  currentPage,
  totalPages,
  pageSize,
  isLoadingMore = false,
  maxAutoLoadPages = 2,
  onLoadMore,
}: MobileInfiniteFooterProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const lastTriggeredPageRef = useRef<number>(0);
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;

  const hasMore = currentPage < totalPages && loadedCount < totalItems;
  const remaining = Math.max(0, totalItems - loadedCount);
  const nextBatch = Math.min(pageSize, remaining);
  const allowAutoLoad = hasMore && currentPage <= maxAutoLoadPages;

  // Reset guard saat filter kembali ke halaman 1 atau halaman berhasil maju
  useEffect(() => {
    if (currentPage < lastTriggeredPageRef.current) {
      lastTriggeredPageRef.current = 0;
    }
  }, [currentPage]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !allowAutoLoad || isLoadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          if (lastTriggeredPageRef.current === currentPage) return;
          lastTriggeredPageRef.current = currentPage;
          onLoadMoreRef.current();
        }
      },
      { rootMargin: '140px', threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [allowAutoLoad, isLoadingMore, currentPage]);

  if (totalItems === 0) return null;

  return (
    <div className="flex flex-col items-center gap-2.5 border-t border-line bg-paper/30 px-4 py-3.5 text-center md:hidden">
      <p className="text-xs tabular-nums text-ink-soft">
        Menampilkan <strong className="font-semibold text-ink">{loadedCount}</strong> dari{' '}
        <strong className="font-semibold text-ink">{totalItems}</strong> data
      </p>

      {hasMore ? (
        <div ref={sentinelRef} className="w-full">
          <button
            type="button"
            disabled={isLoadingMore}
            onClick={onLoadMore}
            className="touch-press inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-line-strong bg-white px-4 text-xs font-semibold text-forest-800 shadow-2xs transition-colors hover:bg-forest-50/70 disabled:opacity-60"
          >
            {isLoadingMore ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Memuat data berikutnya…</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Muat {nextBatch} data lagi ({remaining} tersisa)
                </span>
              </>
            )}
          </button>
        </div>
      ) : (
        <p className="text-[11px] text-ink-mute">Seluruh data telah ditampilkan</p>
      )}
    </div>
  );
}
