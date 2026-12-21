import { describe, expect, it } from 'vitest';
import { getPaginationRange } from '@/components/ui/pagination.utils';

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
