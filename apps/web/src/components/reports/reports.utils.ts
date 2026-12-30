import type { ReportExportDataset, ReportsDatePresetId } from './reports.types';

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatLocalDateIso(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getReportsDatePresetRange(
  preset: Exclude<ReportsDatePresetId, 'custom'>,
  now: Date = new Date(),
): { from: string; to: string } {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const today = new Date(year, month, day);

  switch (preset) {
    case '7d': {
      const start = new Date(year, month, day - 6);
      return { from: formatLocalDateIso(start), to: formatLocalDateIso(today) };
    }
    case '30d': {
      const start = new Date(year, month, day - 29);
      return { from: formatLocalDateIso(start), to: formatLocalDateIso(today) };
    }
    case 'this-month': {
      const start = new Date(year, month, 1);
      return { from: formatLocalDateIso(start), to: formatLocalDateIso(today) };
    }
    case '90d': {
      const start = new Date(year, month, day - 89);
      return { from: formatLocalDateIso(start), to: formatLocalDateIso(today) };
    }
  }
}

export function toFiniteNumber(raw: string | number | null | undefined): number {
  const parsed = Number(raw ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatFixedQuantity(
  raw: string | number | null | undefined,
  decimals = 2,
): string {
  return toFiniteNumber(raw).toFixed(decimals);
}

export function formatQuantity(
  raw: string | number | null | undefined,
  maxDecimals = 2,
): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(toFiniteNumber(raw));
}

export function formatVariantDisplayName(
  productName: string | null | undefined,
  variantName: string | null | undefined,
): string {
  const cleanProduct = productName?.trim() || '—';
  const cleanVariant = variantName?.trim() || '';
  if (!cleanVariant || cleanVariant.toLowerCase() === cleanProduct.toLowerCase()) {
    return cleanProduct;
  }
  return `${cleanProduct} — ${cleanVariant}`;
}

export function buildReportsFilterQueryString(params: {
  from?: string;
  to?: string;
  branchId?: string;
  dataset?: ReportExportDataset;
}): string {
  const qs = new URLSearchParams();
  if (params.dataset) qs.set('dataset', params.dataset);
  if (params.from?.trim()) qs.set('from', params.from.trim());
  if (params.to?.trim()) qs.set('to', params.to.trim());
  if (params.branchId?.trim()) qs.set('branch_id', params.branchId.trim());
  return qs.toString();
}

export function extractDownloadFilename(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const utf8Match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(disposition);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ''));
    } catch {
      // Lanjutkan ke pola filename standar
    }
  }
  const stdMatch = /filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\s]+)/i.exec(disposition);
  const resolved = (stdMatch?.[1] ?? stdMatch?.[2])?.trim();
  return resolved || fallback;
}
