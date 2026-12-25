import type { PaginationMetaInput, ResolvedPaginationMeta } from './use-server-pagination.types';

/**
 * Mengembalikan halaman efektif yang harus dikirim ke API:
 * saat `filterKey` berubah (mis. pengguna sedang di halaman 2 lalu memfilter data),
 * halaman langsung kembali ke 1 pada render yang sama sehingga tidak sempat memicu request dengan halaman lama.
 */
export function resolveEffectiveServerPage(
  currentPage: number,
  previousFilterKey: string | undefined,
  nextFilterKey: string | undefined,
): number {
  if (previousFilterKey !== nextFilterKey) {
    return 1;
  }
  return Math.max(1, currentPage);
}

/**
 * Menggabungkan metadata pagination flat resmi dari API (`meta.page`, `meta.page_size`,
 * `meta.total`, `meta.total_pages`) dengan fallback aman saat data sedang dimuat.
 */
export function resolveServerPaginationMeta(
  meta: PaginationMetaInput,
  effectivePage: number,
  pageSize: number,
  fallbackCount: number,
): ResolvedPaginationMeta {
  if (
    meta &&
    typeof meta.page === 'number' &&
    typeof meta.page_size === 'number' &&
    typeof meta.total === 'number' &&
    typeof meta.total_pages === 'number'
  ) {
    return {
      currentPage: meta.page,
      totalPages: meta.total_pages,
      totalItems: meta.total,
      pageSize: meta.page_size,
    };
  }
  return {
    currentPage: Math.max(1, effectivePage),
    totalPages: Math.max(1, Math.ceil(fallbackCount / Math.max(1, pageSize))),
    totalItems: fallbackCount,
    pageSize,
  };
}
