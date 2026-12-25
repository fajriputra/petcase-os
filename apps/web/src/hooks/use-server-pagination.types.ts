import type { PaginationMeta, ResponseMeta } from '@petcare/types';

export type PaginationMetaInput = Partial<PaginationMeta> | ResponseMeta | undefined;

export interface ResolvedPaginationMeta {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
}

export interface ServerPaginationState {
  /** Nomor halaman yang diminta ke API (selalu kembali ke 1 saat filter berubah). */
  page: number;
  pageSize: number;
  setPage: (nextPage: number) => void;
  setPageSize: (nextSize: number) => void;
  /** Menggabungkan metadata pagination flat dari API (`meta.page`, `meta.page_size`, `meta.total`, `meta.total_pages`) dengan fallback aman saat data sedang dimuat. */
  resolveMeta: (meta: PaginationMetaInput, fallbackCount: number) => ResolvedPaginationMeta;
}
