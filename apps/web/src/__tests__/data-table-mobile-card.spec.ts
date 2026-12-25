import type { Cell } from '@tanstack/react-table';
import { describe, expect, it } from 'vitest';
import { classifyMobileRowCells } from '@/components/data-table.utils';

function fakeCell(id: string, header: string): Cell<unknown, unknown> {
  return {
    id,
    column: {
      id,
      columnDef: { header },
    },
  } as unknown as Cell<unknown, unknown>;
}

describe('data-table.utils (classifyMobileRowCells)', () => {
  it('mengelompokkan kolom ke Header (judul + status), Body (maks 4), Overflow, dan Footer Aksi', () => {
    const cells = [
      fakeCell('name', 'Nama'),
      fakeCell('code', 'Kode'),
      fakeCell('phone', 'Telepon'),
      fakeCell('email', 'Email'),
      fakeCell('city', 'Kota'),
      fakeCell('status', 'Status'),
      fakeCell('notes', 'Catatan'),
      fakeCell('created_at', 'Dibuat'),
      fakeCell('actions', 'Aksi'),
    ];

    const res = classifyMobileRowCells(cells, 4);
    expect(res.primaryCell?.column.id).toBe('name');
    expect(res.statusCell?.column.id).toBe('status');
    expect(res.coreCells.map((c) => c.column.id)).toEqual(['code', 'phone', 'email', 'city']);
    expect(res.overflowCells.map((c) => c.column.id)).toEqual(['notes', 'created_at']);
    expect(res.actionCells.map((c) => c.column.id)).toEqual(['actions']);
  });
});
