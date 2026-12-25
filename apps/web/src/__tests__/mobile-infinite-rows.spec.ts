import { describe, expect, it } from 'vitest';
import {
  flattenAccumulatedPages,
  mergeAccumulatedPage,
} from '@/hooks/use-mobile-accumulated-rows.utils';

interface SampleItem {
  id: string;
  name: string;
}

describe('use-mobile-accumulated-rows.utils', () => {
  it('mengakumulasi halaman 1 dan 2 tanpa duplikasi', () => {
    let state = mergeAccumulatedPage<SampleItem>({ filterKey: 'all', pages: {} }, 'all', 1, [
      { id: '1', name: 'Satu' },
      { id: '2', name: 'Dua' },
    ]);
    state = mergeAccumulatedPage(state, 'all', 2, [
      { id: '2', name: 'Dua Diperbarui' },
      { id: '3', name: 'Tiga' },
    ]);

    const flat = flattenAccumulatedPages(state, 2, (i) => i.id);
    expect(flat.map((i) => i.id)).toEqual(['1', '2', '3']);
  });

  it('mereset tumpukan halaman saat filterKey berubah', () => {
    const prev = mergeAccumulatedPage<SampleItem>(
      { filterKey: 'jakarta', pages: {} },
      'jakarta',
      2,
      [{ id: '9', name: 'Lama' }],
    );
    const next = mergeAccumulatedPage(prev, 'bandung', 1, [{ id: '10', name: 'Baru' }]);

    const flat = flattenAccumulatedPages(next, 1, (i) => i.id);
    expect(next.filterKey).toBe('bandung');
    expect(flat).toEqual([{ id: '10', name: 'Baru' }]);
  });
});
