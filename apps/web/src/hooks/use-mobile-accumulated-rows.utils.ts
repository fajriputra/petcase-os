import type { MobileAccumulatedState } from './use-mobile-accumulated-rows.types';

/**
 * Menggabungkan halaman 1..currentPage secara berurutan tanpa duplikasi kunci,
 * dan otomatis mereset ketika `filterKey` berubah.
 */
export function mergeAccumulatedPage<TItem>(
  prev: MobileAccumulatedState<TItem>,
  filterKey: string,
  page: number,
  rows: TItem[],
): MobileAccumulatedState<TItem> {
  if (prev.filterKey !== filterKey) {
    return {
      filterKey,
      pages: { [page]: rows },
    };
  }
  const nextPages: Record<number, TItem[]> = {};
  for (const [k, v] of Object.entries(prev.pages)) {
    const num = Number(k);
    if (num <= page) {
      nextPages[num] = v;
    }
  }
  nextPages[page] = rows;
  return {
    filterKey,
    pages: nextPages,
  };
}

export function flattenAccumulatedPages<TItem>(
  state: MobileAccumulatedState<TItem>,
  maxPage: number,
  getKey: (item: TItem) => string,
): TItem[] {
  const seen = new Set<string>();
  const out: TItem[] = [];
  const pageNumbers = Object.keys(state.pages)
    .map(Number)
    .filter((n) => n >= 1 && n <= maxPage)
    .sort((a, b) => a - b);

  for (const p of pageNumbers) {
    const slice = state.pages[p] ?? [];
    for (const item of slice) {
      const key = getKey(item);
      if (!seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
  }
  return out;
}
