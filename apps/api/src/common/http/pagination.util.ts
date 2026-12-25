import type { PaginationMeta } from '@petcare/types';
import type { EnvelopedPayload } from './response-envelope.interceptor';

export type { EnvelopedPayload };

export interface ParsedPagination {
  readonly requested: boolean;
  readonly page: number;
  readonly pageSize: number;
  readonly offset: number;
}

export interface ParsePaginationOptions {
  readonly defaultPageSize?: number;
  readonly maxPageSize?: number;
}

/**
 * Mengurai parameter query `page` dan `page_size` (atau `limit`) secara aman.
 * `requested` bernilai true bila klien mengirim parameter pagination secara eksplisit.
 */
export function parsePaginationQuery(
  pageRaw: string | number | undefined,
  pageSizeRaw: string | number | undefined,
  options: ParsePaginationOptions = {},
): ParsedPagination {
  const defaultPageSize = options.defaultPageSize ?? 20;
  const maxPageSize = options.maxPageSize ?? 100;
  const requested =
    (pageRaw !== undefined && String(pageRaw).trim() !== '') ||
    (pageSizeRaw !== undefined && String(pageSizeRaw).trim() !== '');

  const parsedPage = Number(pageRaw);
  const parsedSize = Number(pageSizeRaw);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;
  const pageSize =
    Number.isFinite(parsedSize) && parsedSize >= 1
      ? Math.min(Math.floor(parsedSize), maxPageSize)
      : defaultPageSize;

  return {
    requested,
    page,
    pageSize,
    offset: (page - 1) * pageSize,
  };
}

export function buildPaginationMeta(page: number, pageSize: number, total: number): PaginationMeta {
  const safeTotal = Math.max(0, Math.floor(total));
  const totalPages = Math.max(1, Math.ceil(safeTotal / Math.max(1, pageSize)));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    page: safePage,
    page_size: pageSize,
    total: safeTotal,
    total_pages: totalPages,
  };
}

export function paginateArray<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): { slice: T[]; pagination: PaginationMeta } {
  const pagination = buildPaginationMeta(page, pageSize, items.length);
  const start = (pagination.page - 1) * pagination.page_size;
  return {
    slice: items.slice(start, start + pagination.page_size),
    pagination,
  };
}

export function envelopedPaginated<T>(
  data: T,
  page: number,
  pageSize: number,
  total: number,
): EnvelopedPayload<T> {
  return {
    data,
    meta: {
      ...buildPaginationMeta(page, pageSize, total),
    },
  };
}

export interface SqlQueryable {
  query: <T = Record<string, unknown>>(text: string, values?: unknown[]) => Promise<{ rows: T[] }>;
}

/**
 * Menjalankan query SQL SELECT secara terpaginasi penuh di PostgreSQL (`COUNT(*)` + `LIMIT/OFFSET`).
 * - Menghapus batas `LIMIT N` bawaan jika ada agar total & halaman penuh akurat melampaui 100/200 baris.
 * - Jika klien tidak mengirim `page`/`page_size`, tetap mempertahankan `legacyLimit` tanpa mengubah struktur respons.
 */
export async function queryPaginatedRows<TRow>(
  client: SqlQueryable,
  sql: string,
  params: unknown[],
  pageRaw: string | number | undefined,
  pageSizeRaw: string | number | undefined,
  options: ParsePaginationOptions & { legacyLimit?: number } = {},
): Promise<{ rows: TRow[]; meta: PaginationMeta | null }> {
  const pag = parsePaginationQuery(pageRaw, pageSizeRaw, options);
  const strippedSql = sql
    .trim()
    .replace(/;+\s*$/, '')
    .replace(/\s+LIMIT\s+\d+\s*$/i, '');

  if (!pag.requested) {
    const legacyCap = options.legacyLimit ?? 100;
    const res = await client.query<TRow>(`${strippedSql} LIMIT ${legacyCap}`, params);
    return { rows: res.rows, meta: null };
  }

  const countRes = await client.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM (${strippedSql}) AS _pg_cnt`,
    params,
  );
  const total = Number(countRes.rows[0]?.total ?? 0);
  const meta = buildPaginationMeta(pag.page, pag.pageSize, total);
  const offset = (meta.page - 1) * meta.page_size;

  const res = await client.query<TRow>(
    `${strippedSql} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, meta.page_size, offset],
  );
  return { rows: res.rows, meta };
}

/**
 * Mengembalikan payload data mentah bila tidak dipaginasi, atau envelope flat
 * `{ data, meta: { page, page_size, total, total_pages } }` bila dipaginasi.
 */
export function wrapOptionalPagination<T>(
  data: T,
  meta: PaginationMeta | null,
): T | EnvelopedPayload<T> {
  if (!meta) return data;
  return { data, meta: { ...meta } };
}
