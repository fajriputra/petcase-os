import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';

export const ALLOWED_ORG_CURRENCIES = new Set(['IDR', 'USD', 'SGD', 'MYR']);
export const ALLOWED_ORG_LOCALES = new Set(['id-ID', 'en-US', 'en-SG', 'ms-MY']);
export const ALLOWED_ORG_LOGO_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function isValidIanaTimezone(timezone: string): boolean {
  const trimmed = timezone.trim();
  if (!trimmed || trimmed.length > 64) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function assertValidIanaTimezone(timezone: string, field = 'timezone'): string {
  const trimmed = timezone.trim();
  if (!isValidIanaTimezone(trimmed)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: `Zona waktu '${timezone}' tidak valid menurut standar IANA.`,
      details: [
        {
          code: 'INVALID_TIMEZONE',
          field,
          message: 'Pilih zona waktu IANA yang valid (mis. Asia/Jakarta).',
        },
      ],
    });
  }
  return trimmed;
}

export function assertValidCurrencyCodeWithCatalog(
  currencyCode: string,
  activeDbCodes?: ReadonlySet<string>,
): string {
  const normalized = currencyCode.trim().toUpperCase();
  const allowed =
    activeDbCodes && activeDbCodes.size > 0 ? activeDbCodes : ALLOWED_ORG_CURRENCIES;
  if (!/^[A-Z]{3}$/.test(normalized) || !allowed.has(normalized)) {
    const sample = Array.from(allowed).slice(0, 8).join(', ');
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: `Mata uang '${currencyCode}' tidak didukung. Gunakan mata uang aktif (${sample}).`,
      details: [
        {
          code: 'INVALID_CURRENCY',
          field: 'currency_code',
          message: `Mata uang harus merupakan kode mata uang aktif (${sample}).`,
        },
      ],
    });
  }
  return normalized;
}

export function assertValidCurrencyCode(currencyCode: string): string {
  return assertValidCurrencyCodeWithCatalog(currencyCode);
}

export function assertValidLocale(locale: string): string {
  const trimmed = locale.trim();
  if (!ALLOWED_ORG_LOCALES.has(trimmed)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: `Locale '${locale}' tidak didukung. Gunakan id-ID, en-US, en-SG, atau ms-MY.`,
      details: [
        {
          code: 'INVALID_LOCALE',
          field: 'locale',
          message: 'Locale harus salah satu dari id-ID, en-US, en-SG, atau ms-MY.',
        },
      ],
    });
  }
  return trimmed;
}

export function assertValidTrimmedName(raw: string, label: string, field = 'name'): string {
  const trimmed = raw.trim();
  if (trimmed.length < 2) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: `${label} minimal 2 karakter (tidak boleh hanya spasi).`,
      details: [
        {
          code: 'INVALID_NAME',
          field,
          message: `${label} minimal 2 karakter.`,
        },
      ],
    });
  }
  return trimmed;
}

export function assertValidNpwp(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim();
  const stripped = trimmed.replace(/[\s.\-/]/g, '');
  if (!trimmed || !/^\d{15,16}$/.test(stripped)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Nomor NPWP / NIK wajib diisi 15 atau 16 digit angka saat status PKP aktif.',
      details: [
        {
          code: 'INVALID_NPWP',
          field: 'tax_registration_no',
          message: 'Masukkan 15 atau 16 digit angka NPWP / NIK yang valid.',
        },
      ],
    });
  }
  return trimmed;
}

export function assertValidPhoneNumber(raw: string, field: string, label: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/[\s\-+().]/g, '');
  if (!/^\d{6,20}$/.test(digits)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: `${label} harus terdiri dari 6–20 digit angka.`,
      details: [
        {
          code: 'INVALID_PHONE',
          field,
          message: `${label} harus terdiri dari 6–20 digit angka.`,
        },
      ],
    });
  }
  return trimmed;
}

export function assertValidCoordinates(latitude?: string | null, longitude?: string | null): void {
  if (latitude !== undefined && latitude !== null && latitude.trim() !== '') {
    const lat = Number(latitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Nilai latitude harus berada di rentang -90 hingga 90.',
        details: [
          {
            code: 'INVALID_COORDINATES',
            field: 'latitude',
            message: 'Latitude harus berada di antara -90 dan 90.',
          },
        ],
      });
    }
  }
  if (longitude !== undefined && longitude !== null && longitude.trim() !== '') {
    const lng = Number(longitude);
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Nilai longitude harus berada di rentang -180 hingga 180.',
        details: [
          {
            code: 'INVALID_COORDINATES',
            field: 'longitude',
            message: 'Longitude harus berada di antara -180 dan 180.',
          },
        ],
      });
    }
  }
}

export function assertValidIsoCalendarDate(dateStr: string, field = 'holiday_date'): string {
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'Tanggal hari libur harus berformat YYYY-MM-DD yang valid.',
      details: [{ code: 'INVALID_CALENDAR_DATE', field, message: 'Format tanggal tidak valid.' }],
    });
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      message: `Tanggal '${trimmed}' bukan tanggal kalender yang valid.`,
      details: [
        {
          code: 'INVALID_CALENDAR_DATE',
          field,
          message: 'Tanggal tidak ada di kalender (mis. 31 Februari tidak valid).',
        },
      ],
    });
  }
  return trimmed;
}
