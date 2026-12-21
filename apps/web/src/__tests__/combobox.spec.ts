import { createElement, Fragment } from 'react';
import { describe, expect, it } from 'vitest';
import { extractOptionsFromChildren, hasSelectableOptions } from '@/components/ui/combobox.utils';

describe('Utilitas Combobox (extractOptionsFromChildren & hasSelectableOptions)', () => {
  it('mengonversi elemen <option> standar termasuk nilai kosong dan disabled', () => {
    const nodes = [
      createElement('option', { key: 'empty', value: '' }, 'Pilih cabang…'),
      createElement('option', { key: 'a', value: 'kemang' }, 'Cabang Kemang Utama'),
      createElement('option', { key: 'b', value: 'bintaro', disabled: true }, 'Cabang Bintaro'),
    ];

    expect(extractOptionsFromChildren(nodes)).toEqual([
      { value: '', label: 'Pilih cabang…', disabled: false },
      { value: 'kemang', label: 'Cabang Kemang Utama', disabled: false },
      { value: 'bintaro', label: 'Cabang Bintaro', disabled: true },
    ]);
  });

  it('mengekstrak <option> di dalam Fragment dan menggabungkan label komposit', () => {
    const nodes = createElement(
      Fragment,
      null,
      createElement('option', { value: '10' }, ['10', ' baris']),
      createElement('option', { value: '25' }, '25 baris'),
    );

    expect(extractOptionsFromChildren(nodes)).toEqual([
      { value: '10', label: '10 baris', disabled: false },
      { value: '25', label: '25 baris', disabled: false },
    ]);
  });

  it('menggunakan teks label sebagai fallback ketika prop value tidak diberikan', () => {
    const nodes = createElement('option', null, 'Kucing');

    expect(extractOptionsFromChildren(nodes)).toEqual([
      { value: 'Kucing', label: 'Kucing', disabled: false },
    ]);
  });

  it('mendeteksi daftar pilihan kosong atau hanya berisi placeholder Pilih…', () => {
    expect(hasSelectableOptions([])).toBe(false);
    expect(hasSelectableOptions([{ value: '', label: 'Pilih pelanggan…' }])).toBe(false);
    expect(hasSelectableOptions([{ value: '', label: 'Semua status' }])).toBe(true);
    expect(
      hasSelectableOptions([
        { value: '', label: 'Pilih pelanggan…' },
        { value: 'c1', label: 'Budi Santoso' },
      ]),
    ).toBe(true);
  });
});
