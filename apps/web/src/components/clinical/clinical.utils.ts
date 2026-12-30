import { ApiClientError, describeApiError } from '@/lib/api-client';

/**
 * Memetakan galat validasi field dari respons backend (`details: [{ field, code, message }]`)
 * ke error inline `useZodForm`, dan mengembalikan pesan ringkas untuk toast.
 */
export function applyApiError<K extends string>(
  err: unknown,
  setFieldError: (field: K, message: string) => void,
  allowedFields: readonly K[],
  fallbackMessage: string,
): string {
  if (err instanceof ApiClientError && err.details.length > 0) {
    let mappedCount = 0;
    for (const detail of err.details) {
      if (detail.field && detail.message && allowedFields.includes(detail.field as K)) {
        setFieldError(detail.field as K, detail.message);
        mappedCount += 1;
      }
    }
    if (mappedCount > 0) {
      return err.message || 'Periksa kembali isian formulir yang ditandai merah.';
    }
  }
  return describeApiError(err, fallbackMessage);
}

/** Tanggal lokal WIB (`YYYY-MM-DD`) untuk default input tanggal klinis. */
export function getClinicalLocalIsoDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(date);
  } catch {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

export function formatDateOnlyId(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const clean = isoDate.slice(0, 10);
  const d = new Date(`${clean}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(d);
}

export function getBoosterDueMeta(nextDueDate: string | null | undefined): {
  status: 'NONE' | 'OVERDUE' | 'UPCOMING' | 'SCHEDULED';
  label: string;
  tone: 'neutral' | 'danger' | 'warn' | 'forest';
} {
  if (!nextDueDate) {
    return { status: 'NONE', label: 'Tanpa jadwal booster', tone: 'neutral' };
  }
  const todayStr = getClinicalLocalIsoDate();
  const dueStr = nextDueDate.slice(0, 10);
  const todayMs = new Date(`${todayStr}T00:00:00+07:00`).getTime();
  const dueMs = new Date(`${dueStr}T00:00:00+07:00`).getTime();
  const diffDays = Math.round((dueMs - todayMs) / 86_400_000);

  if (diffDays < 0) {
    return {
      status: 'OVERDUE',
      label: `Terlambat ${Math.abs(diffDays)} hari`,
      tone: 'danger',
    };
  }
  if (diffDays === 0) {
    return { status: 'UPCOMING', label: 'Jatuh tempo hari ini', tone: 'warn' };
  }
  if (diffDays <= 30) {
    return { status: 'UPCOMING', label: `Segera (${diffDays} hari lagi)`, tone: 'warn' };
  }
  return { status: 'SCHEDULED', label: 'Terjadwal', tone: 'forest' };
}

/**
 * Menghapus nol desimal yang tidak perlu pada nilai numerik observasi dari PostgreSQL
 * (mis. `38.500000` → `38.5`, `120.000000` → `120`).
 */
export function formatObservationNumericValue(value: string | null | undefined): string {
  if (value == null) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^-?\d+\.\d+$/.test(trimmed)) {
    return trimmed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
  }
  return trimmed;
}

export function formatObservationDisplayValue(
  value: string | null | undefined,
  valueText?: string | null,
): string {
  const numeric = formatObservationNumericValue(value);
  if (numeric) return numeric;
  const text = valueText?.trim();
  return text || '—';
}
