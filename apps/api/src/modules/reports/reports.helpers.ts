import ExcelJS from 'exceljs';

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Menghasilkan konten CSV ber-UTF-8 BOM agar langsung terbuka rapi dengan kolom terpisah di Microsoft Excel.
 */
export function buildExcelFriendlyCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export interface ExcelSheetDefinition {
  name: string;
  headers: readonly string[];
  rows: ReadonlyArray<ReadonlyArray<unknown>>;
}

/**
 * Menghasilkan berkas Excel biner (.xlsx) multi-sheet berformat rapi menggunakan ExcelJS.
 */
export async function buildMultiSheetExcelWorkbook(
  sheets: readonly ExcelSheetDefinition[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PetCare OS';
  workbook.created = new Date();

  for (const sheetDef of sheets) {
    const ws = workbook.addWorksheet(sheetDef.name.slice(0, 31), {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    const headerRow = ws.addRow([...sheetDef.headers]);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1F5E43' },
    };

    for (const row of sheetDef.rows) {
      ws.addRow([...row]);
    }

    ws.columns.forEach((col, index) => {
      const headerLen = sheetDef.headers[index]?.length ?? 12;
      let maxLen = headerLen;
      for (const r of sheetDef.rows.slice(0, 100)) {
        const len = String(r[index] ?? '').length;
        if (len > maxLen) maxLen = len;
      }
      col.width = Math.min(42, Math.max(12, maxLen + 3));
    });
  }

  const arrBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrBuf);
}
