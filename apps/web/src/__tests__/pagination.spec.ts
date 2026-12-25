import { describe, expect, it } from 'vitest';
import { getPaginationRange, normalizePageSizeOptions } from '@/components/ui/pagination.utils';
import {
  resolveEffectiveServerPage,
  resolveServerPaginationMeta,
} from '@/hooks/use-server-pagination.utils';

describe('Paginasi Range Dots (getPaginationRange)', () => {
  it('mengembalikan seluruh nomor halaman ketika total halaman sedikit', () => {
    expect(getPaginationRange(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPaginationRange(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('menampilkan dots kanan di awal rentang halaman besar', () => {
    expect(getPaginationRange(1, 12)).toEqual([1, 2, 3, 4, 5, 'dots-right', 12]);
    expect(getPaginationRange(2, 12)).toEqual([1, 2, 3, 4, 5, 'dots-right', 12]);
  });

  it('menampilkan dots kiri & kanan saat berada di tengah rentang', () => {
    expect(getPaginationRange(6, 12)).toEqual([1, 'dots-left', 5, 6, 7, 'dots-right', 12]);
  });

  it('menampilkan dots kiri saat berada di akhir rentang', () => {
    expect(getPaginationRange(11, 12)).toEqual([1, 'dots-left', 8, 9, 10, 11, 12]);
    expect(getPaginationRange(12, 12)).toEqual([1, 'dots-left', 8, 9, 10, 11, 12]);
  });
});

describe('Normalisasi opsi ukuran halaman (normalizePageSizeOptions)', () => {
  it('mengubah angka menjadi SelectOption berlabel Bahasa Indonesia', () => {
    expect(normalizePageSizeOptions([6, 12, { value: '24', label: '24 item' }])).toEqual([
      { value: '6', label: '6 / halaman' },
      { value: '12', label: '12 / halaman' },
      { value: '24', label: '24 item' },
    ]);
  });
});

describe('Paginasi Server-Side (reset otomatis ke halaman 1 saat filter berubah)', () => {
  it('mempertahankan halaman aktif saat filterKey tidak berubah', () => {
    expect(resolveEffectiveServerPage(2, 'kucing|ACTIVE', 'kucing|ACTIVE')).toBe(2);
  });

  it('segera mengembalikan halaman 2 menjadi halaman 1 saat filter atau pencarian berubah', () => {
    expect(resolveEffectiveServerPage(2, 'kucing|ACTIVE', 'anjing|ACTIVE')).toBe(1);
    expect(resolveEffectiveServerPage(5, '|ALL', 'vaksin|PAID')).toBe(1);
  });

  it('mengutamakan metadata pagination flat dari API dan memberi fallback aman bila belum tersedia', () => {
    expect(
      resolveServerPaginationMeta(
        {
          request_id: '34ce781e-d011-4b4e-85eb-10d9b36010ac',
          page: 2,
          page_size: 10,
          total: 24,
          total_pages: 3,
        },
        2,
        10,
        10,
      ),
    ).toEqual({
      currentPage: 2,
      totalPages: 3,
      totalItems: 24,
      pageSize: 10,
    });
    expect(resolveServerPaginationMeta({ request_id: 'req-only' }, 1, 8, 12)).toEqual({
      currentPage: 1,
      totalPages: 2,
      totalItems: 12,
      pageSize: 8,
    });
    expect(resolveServerPaginationMeta(undefined, 1, 8, 12)).toEqual({
      currentPage: 1,
      totalPages: 2,
      totalItems: 12,
      pageSize: 8,
    });
  });
});
