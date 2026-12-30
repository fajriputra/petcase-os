import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import type { CanonicalReengagementSegment } from './integrations.constants';

const DISALLOWED_SOAP_BRACE_PATTERN =
  /\{\{\s*(subjective|objective|assessment|plan|diagnosis)\s*\}\}/i;

const E164_OR_ID_PHONE_PATTERN = /^\+?[0-9]{9,15}$/;

export function assertPrivacySafeTemplate(channel: string, bodyTemplate: string): void {
  if (channel === 'IN_APP') return;
  const match = DISALLOWED_SOAP_BRACE_PATTERN.exec(bodyTemplate);
  if (match) {
    const tokenName = match[1]?.toLowerCase() ?? 'soap';
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'CLINICAL_CONTENT_REDACTED',
      message: `Template eksternal tidak boleh menyertakan token klinis '{{${tokenName}}}' (ADR-0013).`,
    });
  }
}

export function normalizeAndValidateWhatsappPhone(raw: string, fieldLabel = 'Nomor WhatsApp'): string {
  const trimmed = raw.trim();
  const compact = trimmed.replace(/[\s().-]/g, '');
  if (!E164_OR_ID_PHONE_PATTERN.test(compact)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: `${fieldLabel} tidak valid. Gunakan format Indonesia (08xxx) atau internasional E.164 (+628xxx, 9–15 digit).`,
    });
  }
  const digits = compact.startsWith('+') ? compact.slice(1) : compact;
  if (/^0+$/.test(digits)) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: `${fieldLabel} tidak valid.`,
    });
  }
  if (digits.startsWith('0') && !digits.startsWith('08') && digits.length < 10) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: `${fieldLabel} format Indonesia wajib dimulai dengan 08 atau +628.`,
    });
  }
  return trimmed;
}

export function isReachableWhatsappPhone(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const compact = raw.trim().replace(/[\s().-]/g, '');
  if (!E164_OR_ID_PHONE_PATTERN.test(compact)) return false;
  const digits = compact.startsWith('+') ? compact.slice(1) : compact;
  if (/^0+$/.test(digits)) return false;
  return true;
}

export function assertNonEmptyCredentialConfig(config: Record<string, unknown>): void {
  const entries = Object.entries(config).filter(([, val]) => {
    if (val === null || val === undefined) return false;
    if (typeof val === 'string') return val.trim().length > 0;
    return true;
  });
  if (entries.length === 0) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: 'Konfigurasi kredensial tidak boleh kosong. Isi minimal satu nilai rahasia atau parameter.',
    });
  }
}

export function assertTrimmedMinLength(raw: string, fieldLabel: string, minLen = 2): string {
  const trimmed = raw.trim();
  if (trimmed.length < minLen) {
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'VALIDATION_ERROR',
      message: `${fieldLabel} minimal ${minLen} karakter dan tidak boleh hanya spasi.`,
    });
  }
  return trimmed;
}

export function normalizeReengagementSegment(
  raw: string | undefined,
  defaultSegment: CanonicalReengagementSegment = 'ALL',
): CanonicalReengagementSegment {
  if (!raw || raw.trim() === '') return defaultSegment;
  const upper = raw.trim().toUpperCase();
  if (upper === 'INACTIVE' || upper === 'INACTIVE_30D') return 'INACTIVE';
  if (upper === 'VACCINE_DUE' || upper === 'VACCINE_DUE_7D' || upper === 'VACCINATION_DUE') {
    return 'VACCINE_DUE';
  }
  if (upper === 'ALL') return 'ALL';
  throw new DomainException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'VALIDATION_ERROR',
    message: `Segmen re-engagement '${raw}' tidak dikenali. Gunakan INACTIVE, VACCINE_DUE, atau ALL.`,
  });
}
