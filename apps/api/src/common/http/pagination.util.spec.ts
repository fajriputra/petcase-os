import {
  buildPaginationMeta,
  envelopedPaginated,
  paginateArray,
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
  type SqlQueryable,
} from './pagination.util';

describe('pagination.util (Server-Side Pagination)', () => {
  it('menandai requested=false saat page dan page_size tidak dikirim', () => {
    const parsed = parsePaginationQuery(undefined, undefined, {
      defaultPageSize: 12,
      maxPageSize: 50,
    });
    expect(parsed).toEqual({
      requested: false,
      page: 1,
      pageSize: 12,
      offset: 0,
    });
  });

  it('mem-parsing page & page_size secara aman dan membatasi maxPageSize', () => {
    const parsed = parsePaginationQuery('3', '999', { defaultPageSize: 10, maxPageSize: 50 });
    expect(parsed).toEqual({
      requested: true,
      page: 3,
      pageSize: 50,
      offset: 100,
    });
  });

  it('mengembalikan ke halaman valid saat halaman melebihi total hasil setelah filter', () => {
    const meta = buildPaginationMeta(4, 10, 8);
    expect(meta).toEqual({
      page: 1,
      page_size: 10,
      total: 8,
      total_pages: 1,
    });
  });

  it('memotong array sesuai halaman dan menjepit ke halaman terakhir yang valid', () => {
    const rows = [1, 2, 3, 4, 5, 6, 7];
    const page2 = paginateArray(rows, 2, 3);
    expect(page2.slice).toEqual([4, 5, 6]);
    expect(page2.pagination).toEqual({ page: 2, page_size: 3, total: 7, total_pages: 3 });

    const outOfBounds = paginateArray(rows, 9, 3);
    expect(outOfBounds.slice).toEqual([7]);
    expect(outOfBounds.pagination.page).toBe(3);
  });

  it('membungkus payload menjadi envelope dengan field pagination flat di meta', () => {
    const payload = envelopedPaginated(['a', 'b'], 1, 2, 5);
    expect(payload).toEqual({
      data: ['a', 'b'],
      meta: {
        page: 1,
        page_size: 2,
        total: 5,
        total_pages: 3,
      },
    });
  });

  it('queryPaginatedRows menjaga legacyLimit dan meta=null bila page/page_size kosong', async () => {
    const calls: Array<{ text: string; values?: unknown[] }> = [];
    const mockClient: SqlQueryable = {
      query: async <T>(text: string, values?: unknown[]) => {
        calls.push({ text, values });
        return { rows: [{ id: '1' }] as T[] };
      },
    };

    const result = await queryPaginatedRows<{ id: string }>(
      mockClient,
      'SELECT id FROM items WHERE org_id = $1 ORDER BY created_at DESC LIMIT 200',
      ['org-1'],
      undefined,
      undefined,
      { legacyLimit: 100 },
    );

    expect(result.meta).toBeNull();
    expect(result.rows).toEqual([{ id: '1' }]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.text).toBe(
      'SELECT id FROM items WHERE org_id = $1 ORDER BY created_at DESC LIMIT 100',
    );
  });

  it('queryPaginatedRows menghapus LIMIT bawaan, menghitung total, dan menjepit halaman keluar batas', async () => {
    const calls: Array<{ text: string; values?: unknown[] }> = [];
    const mockClient: SqlQueryable = {
      query: async <T>(text: string, values?: unknown[]) => {
        calls.push({ text, values });
        if (text.includes('COUNT(*)')) {
          return { rows: [{ total: 12 }] as T[] };
        }
        return { rows: [{ id: 'row-11' }, { id: 'row-12' }] as T[] };
      },
    };

    const result = await queryPaginatedRows<{ id: string }>(
      mockClient,
      'SELECT id FROM items WHERE org_id = $1 ORDER BY created_at DESC LIMIT 200;',
      ['org-1'],
      '5',
      '5',
    );

    expect(calls).toHaveLength(2);
    expect(calls[0]?.text).toBe(
      'SELECT COUNT(*)::int AS total FROM (SELECT id FROM items WHERE org_id = $1 ORDER BY created_at DESC) AS _pg_cnt',
    );
    expect(calls[1]?.text).toBe(
      'SELECT id FROM items WHERE org_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3',
    );
    // total=12, page_size=5 -> total_pages=3 -> clamped page=3 -> offset=10
    expect(calls[1]?.values).toEqual(['org-1', 5, 10]);
    expect(result.meta).toEqual({ page: 3, page_size: 5, total: 12, total_pages: 3 });

    expect(wrapOptionalPagination(result.rows, result.meta)).toEqual({
      data: [{ id: 'row-11' }, { id: 'row-12' }],
      meta: { page: 3, page_size: 5, total: 12, total_pages: 3 },
    });
    expect(wrapOptionalPagination(result.rows, null)).toEqual([{ id: 'row-11' }, { id: 'row-12' }]);
  });
});
