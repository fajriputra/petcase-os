import ExcelJS from 'exceljs';

const SPREADSHEET_FORMULA_PREFIX_REGEX = /^[\t\r\n]|^\s*[=+\-@]/;

export function sanitizeSpreadsheetText(value: string): string {
  return SPREADSHEET_FORMULA_PREFIX_REGEX.test(value) ? `'${value}` : value;
}

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const str = typeof value === 'number' ? raw : sanitizeSpreadsheetText(raw);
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

export interface ExcelWorkbookOptions {
  creator?: string;
}

function sanitizeExcelCell(cell: unknown): unknown {
  return typeof cell === 'string' ? sanitizeSpreadsheetText(cell) : cell;
}

/**
 * Menghasilkan berkas Excel biner (.xlsx) multi-sheet berformat rapi menggunakan ExcelJS.
 */
export async function buildMultiSheetExcelWorkbook(
  sheets: readonly ExcelSheetDefinition[],
  options?: ExcelWorkbookOptions,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = options?.creator?.trim() || 'Report Export';
  workbook.created = new Date();

  for (const sheetDef of sheets) {
    const ws = workbook.addWorksheet(sheetDef.name.slice(0, 31), {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    const headerRow = ws.addRow(sheetDef.headers.map((h) => sanitizeSpreadsheetText(h)));
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1F5E43' },
    };

    for (const row of sheetDef.rows) {
      ws.addRow(row.map(sanitizeExcelCell));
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
