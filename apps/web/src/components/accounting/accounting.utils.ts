import { refreshSession } from '@/lib/api-client';
import { getWebEnv } from '@/lib/env';
import type { DateRangePresetId } from './accounting.constants';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatLocalDateIso(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getCurrentMonthPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function getDateRangePreset(preset: DateRangePresetId): { from: string; to: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  switch (preset) {
    case 'this-month': {
      const start = new Date(year, month, 1);
      const end = new Date(year, month + 1, 0);
      return { from: formatLocalDateIso(start), to: formatLocalDateIso(end) };
    }
    case 'last-month': {
      const start = new Date(year, month - 1, 1);
      const end = new Date(year, month, 0);
      return { from: formatLocalDateIso(start), to: formatLocalDateIso(end) };
    }
    case 'this-quarter': {
      const qStartMonth = Math.floor(month / 3) * 3;
      const start = new Date(year, qStartMonth, 1);
      const end = new Date(year, qStartMonth + 3, 0);
      return { from: formatLocalDateIso(start), to: formatLocalDateIso(end) };
    }
    case 'this-year': {
      const start = new Date(year, 0, 1);
      const end = new Date(year, 11, 31);
      return { from: formatLocalDateIso(start), to: formatLocalDateIso(end) };
    }
  }
}

export function formatShortDateId(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Mengurai string nominal desimal (maks 4 digit desimal) menjadi BigInt berskala 10^4
 * untuk perhitungan total Debit/Kredit eksak tanpa galat floating-point.
 */
export function parseScaledMoney(raw: string | number | null | undefined): bigint | null {
  if (raw === null || raw === undefined) return 0n;
  const text = String(raw).trim();
  if (text === '') return 0n;
  if (!/^\d+(\.\d{1,4})?$/.test(text)) return null;
  const [intPart, fracPart = ''] = text.split('.');
  const paddedFrac = fracPart.padEnd(4, '0').slice(0, 4);
  return BigInt(intPart ?? '0') * 10_000n + BigInt(paddedFrac);
}

export function scaledMoneyToNumber(scaled: bigint): number {
  return Number(scaled) / 10_000;
}

export function normalizeMoneyInputString(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 1) return cleaned;
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 4)}`;
}

export function computePpnString(dppRaw: string, rate: number): string {
  const num = Number(dppRaw);
  if (!Number.isFinite(num) || num <= 0 || rate <= 0) return '0';
  return String(Math.round(num * rate));
}

export function stripDecimalTrailingZeros(raw: string | null | undefined): string {
  if (!raw) return '';
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  return String(Number(num.toFixed(4)));
}

export function formatNpwpDisplay(npwp: string | null | undefined): string {
  if (!npwp) return 'Tanpa NPWP';
  const digits = npwp.replace(/\D/g, '');
  if (digits.length === 15) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}.${digits.slice(8, 9)}-${digits.slice(9, 12)}.${digits.slice(12, 15)}`;
  }
  if (digits.length === 16) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)} ${digits.slice(12, 16)}`;
  }
  return npwp;
}

export function formatJournalSourceLabel(sourceType: string): string {
  switch (sourceType.toUpperCase()) {
    case 'MANUAL':
      return 'Manual';
    case 'INVOICE':
      return 'Faktur Penjualan';
    case 'EXPENSE':
      return 'Beban Operasional';
    case 'REVERSAL':
      return 'Jurnal Pembalik';
    default:
      return sourceType;
  }
}

export function formatJournalStatusLabel(status: string): string {
  switch (status.toUpperCase()) {
    case 'DRAFT':
      return 'Draf';
    case 'POSTED':
      return 'Diposting';
    case 'REVERSED':
      return 'Dibalik';
    default:
      return status;
  }
}

export function formatEfakturStatusLabel(status: string): string {
  switch (status.toUpperCase()) {
    case 'READY':
      return 'Siap Ekspor';
    case 'EXPORTED':
      return 'Sudah Diekspor';
    default:
      return status;
  }
}

export async function downloadAuthenticatedCsv(params: {
  path: string;
  organizationId: string;
  branchId?: string;
  fallbackFilename: string;
}): Promise<void> {
  const base = getWebEnv().NEXT_PUBLIC_API_BASE_URL;
  const normalizedPath = params.path.startsWith('/') ? params.path : `/${params.path}`;
  const headers: Record<string, string> = {
    'X-Organization-Id': params.organizationId,
  };
  if (params.branchId) {
    headers['X-Branch-Id'] = params.branchId;
  }

  const urlEndpoint = `${base.replace(/\/$/, '')}${normalizedPath}`;
  let res = await fetch(urlEndpoint, {
    credentials: 'include',
    headers,
  });

  if (res.status === 401 && (await refreshSession())) {
    res = await fetch(urlEndpoint, {
      credentials: 'include',
      headers,
    });
  }

  if (!res.ok) {
    let message = 'Gagal mengunduh file CSV.';
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) {
        message = errJson.error.message;
      }
    } catch {
      // Gunakan pesan fallback jika respons bukan JSON
    }
    throw new Error(message);
  }

  const disposition = res.headers.get('Content-Disposition') ?? '';
  const utf8Match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(disposition);
  const stdMatch = /filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\s]+)/i.exec(disposition);
  let filename = params.fallbackFilename;
  if (utf8Match?.[1]) {
    try {
      filename = decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ''));
    } catch {
      filename = (stdMatch?.[1] ?? stdMatch?.[2])?.trim() || params.fallbackFilename;
    }
  } else if (stdMatch?.[1] ?? stdMatch?.[2]) {
    filename = (stdMatch?.[1] ?? stdMatch?.[2])!.trim();
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
