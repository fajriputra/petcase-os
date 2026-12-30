import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import { ISO_DATE_REGEX, MAX_CATALOG_DECIMAL_PRICE } from './catalogs.constants';

export function assertValidTrimmedText(raw: string, fieldLabel: string, minLength = 2): string {
  const trimmed = raw.trim();
  if (trimmed.length < minLength) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: `${fieldLabel} minimal ${minLength} karakter dan tidak boleh hanya spasi.`,
    });
  }
  return trimmed;
}

export function assertValidCatalogPrice(raw: string, fieldLabel = 'Tarif standar'): string {
  const trimmed = raw.trim();
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > MAX_CATALOG_DECIMAL_PRICE) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: `${fieldLabel} harus berada di antara 0 hingga 999.999.999.999.`,
    });
  }
  return trimmed;
}

export function assertValidRatePercent(raw: string): string {
  const trimmed = raw.trim();
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: 'Persentase tarif pajak (rate_percent) harus antara 0 hingga 100.',
    });
  }
  return trimmed;
}

export function isValidRealCalendarDate(isoDate: string): boolean {
  if (!ISO_DATE_REGEX.test(isoDate)) return false;
  const parts = isoDate.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day
  );
}

export function assertValidRealCalendarDate(isoDate: string, fieldLabel: string): void {
  if (!isValidRealCalendarDate(isoDate)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      subCode: 'INVALID_TIME_RANGE',
      message: `${fieldLabel} ('${isoDate}') bukan tanggal kalender yang valid.`,
    });
  }
}

export function assertNonOverlappingAvailabilitySlots(
  slots: Array<{
    day_of_week?: number | null;
    specific_date?: string | null;
    start_time: string;
    end_time: string;
  }>,
): void {
  const grouped = new Map<string, Array<{ start_time: string; end_time: string }>>();
  for (const slot of slots) {
    const key =
      slot.day_of_week != null ? `day:${slot.day_of_week}` : `date:${slot.specific_date ?? ''}`;
    const bucket = grouped.get(key) ?? [];
    bucket.push({ start_time: slot.start_time, end_time: slot.end_time });
    grouped.set(key, bucket);
  }

  for (const [key, group] of grouped.entries()) {
    const sorted = [...group].sort((a, b) => a.start_time.localeCompare(b.start_time));
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1]!;
      const curr = sorted[i]!;
      if (prev.end_time > curr.start_time) {
        const label = key.startsWith('day:')
          ? `hari ke-${key.slice(4)}`
          : `tanggal ${key.slice(5)}`;
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_TIME_RANGE',
          message: `Jadwal ketersediaan bertumpuk pada ${label} (${prev.start_time}–${prev.end_time} dan ${curr.start_time}–${curr.end_time}).`,
        });
      }
    }
  }
}
