'use client';

import { Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import type { InfiniteScrollSentinelProps } from './infinite-scroll-sentinel.types';

/**
 * Sentinel IntersectionObserver reusable untuk area scrollable Infinite Scroll.
 * Otomatis memuat halaman berikutnya saat mendekati dasar daftar, disertai tombol fallback manual.
 */
export function InfiniteScrollSentinel({
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  totalLoaded,
  totalItems,
  endLabel = 'Seluruh data telah ditampilkan',
}: InfiniteScrollSentinelProps) {
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: '120px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, onLoadMore]);

  if (totalLoaded === 0) return null;

  return (
    <div ref={sentinelRef} className="flex items-center justify-center py-3 text-xs text-ink-mute">
      {isFetchingNextPage ? (
        <span className="inline-flex items-center gap-1.5">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-forest-700" aria-hidden="true" />
          Memuat data berikutnya…
        </span>
      ) : hasNextPage ? (
        <Button type="button" size="sm" variant="ghost" onClick={onLoadMore}>
          Muat lebih banyak
          {typeof totalItems === 'number' && totalItems > totalLoaded
            ? ` (${totalLoaded}/${totalItems})`
            : ''}
        </Button>
      ) : (
        <span>
          {endLabel}
          {typeof totalItems === 'number' ? ` (${totalItems})` : ''}
        </span>
      )}
    </div>
  );
}
