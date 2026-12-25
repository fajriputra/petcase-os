'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  MobileAccumulatedState,
  UseMobileAccumulatedRowsOptions,
} from './use-mobile-accumulated-rows.types';
import { flattenAccumulatedPages, mergeAccumulatedPage } from './use-mobile-accumulated-rows.utils';

/**
 * Mengubah halaman server-paginated menjadi akumulasi Infinite Scroll di layar mobile (< md),
 * sambil tetap mempertahankan paginasi per-halaman standar pada desktop (md+).
 */
export function useMobileAccumulatedRows<TItem>(
  rows: TItem[],
  options: UseMobileAccumulatedRowsOptions<TItem>,
): TItem[] {
  const { page, filterKey, isMobile, isPlaceholderData = false, getKey } = options;
  const getKeyRef = useRef(getKey);
  getKeyRef.current = getKey;

  const [state, setState] = useState<MobileAccumulatedState<TItem>>({
    filterKey,
    pages: {},
  });

  useEffect(() => {
    if (!isMobile || isPlaceholderData) return;
    setState((prev) => {
      // Jika halaman 1 dimuat ulang (mis. setelah mutasi/filter baru), bersihkan cache halaman lama agar data terhapus tidak tersisa
      if (page === 1) {
        return { filterKey, pages: { 1: rows } };
      }
      return mergeAccumulatedPage(prev, filterKey, page, rows);
    });
  }, [isMobile, isPlaceholderData, filterKey, page, rows]);

  return useMemo(() => {
    if (!isMobile) return rows;
    if (state.filterKey !== filterKey) {
      return isPlaceholderData ? [] : rows;
    }
    const merged = flattenAccumulatedPages(state, page, (item) => getKeyRef.current(item));
    return merged.length > 0 ? merged : rows;
  }, [isMobile, rows, state, filterKey, page, isPlaceholderData]);
}
