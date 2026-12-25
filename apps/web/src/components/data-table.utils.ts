import type { Cell } from '@tanstack/react-table';

const STATUS_COLUMN_PATTERNS = [
  'status',
  'state',
  'outcome',
  'is_active',
  'severity',
  'tier',
  'aktif',
];
const ACTION_COLUMN_PATTERNS = ['actions', 'action', 'aksi'];

export interface ClassifiedMobileCells<TData> {
  primaryCell: Cell<TData, unknown> | null;
  statusCell: Cell<TData, unknown> | null;
  coreCells: Cell<TData, unknown>[];
  overflowCells: Cell<TData, unknown>[];
  actionCells: Cell<TData, unknown>[];
}

export function resolveMobileCellLabel<TData>(cell: Cell<TData, unknown>): string {
  const header = cell.column.columnDef.header;
  if (typeof header === 'string' && header.trim()) return header.trim();
  const cleaned = cell.column.id.replace(/_/g, ' ').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : cleaned;
}

/**
 * Mengelompokkan sel kolom tabel ke dalam anatomi Kartu Mobile 3-Lapis:
 * 1) Header (Judul utama + Badge status)
 * 2) Body (Maksimal 4 atribut terpenting, sisanya bisa dibentangkan)
 * 3) Footer (Tombol aksi)
 */
export function classifyMobileRowCells<TData>(
  cells: Cell<TData, unknown>[],
  maxCoreFields = 4,
): ClassifiedMobileCells<TData> {
  const actionCells: Cell<TData, unknown>[] = [];
  const dataCells: Cell<TData, unknown>[] = [];

  for (const cell of cells) {
    const idLower = cell.column.id.toLowerCase();
    const headerLower = resolveMobileCellLabel(cell).toLowerCase();
    if (ACTION_COLUMN_PATTERNS.some((p) => idLower === p || headerLower === p)) {
      actionCells.push(cell);
    } else {
      dataCells.push(cell);
    }
  }

  const primaryCell = dataCells[0] ?? null;
  const remainingAfterPrimary = dataCells.slice(1);

  const statusIdx = remainingAfterPrimary.findIndex((cell) => {
    const idLower = cell.column.id.toLowerCase();
    const headerLower = resolveMobileCellLabel(cell).toLowerCase();
    return STATUS_COLUMN_PATTERNS.some((p) => idLower.includes(p) || headerLower.includes(p));
  });

  const statusCell = statusIdx >= 0 ? (remainingAfterPrimary[statusIdx] ?? null) : null;
  const bodyCandidates = remainingAfterPrimary.filter((_, i) => i !== statusIdx);

  return {
    primaryCell,
    statusCell,
    coreCells: bodyCandidates.slice(0, maxCoreFields),
    overflowCells: bodyCandidates.slice(maxCoreFields),
    actionCells,
  };
}
