import type { DecodedTimeCursor } from './audit.types';

const SENSITIVE_META_KEYS = new Set([
  'password',
  'password_hash',
  'secret',
  'token',
  'access_token',
  'refresh_token',
  'subjective',
  'objective',
  'assessment',
  'plan',
  'encrypted_secret',
]);

export function sanitizeAuditMetadata(
  input?: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!input) {
    return null;
  }
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    clean[k] = SENSITIVE_META_KEYS.has(k.toLowerCase()) ? '[REDACTED]' : v;
  }
  return clean;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_TIMESTAMP_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/i;

export function decodeTimeCursor(cursor?: string): DecodedTimeCursor | null {
  if (!cursor) {
    return null;
  }
  try {
    const raw: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return null;
    }
    const decoded = raw as { v?: unknown; id?: unknown };
    if (typeof decoded.id !== 'string' || !UUID_REGEX.test(decoded.id)) {
      return null;
    }
    if (typeof decoded.v !== 'string') {
      return null;
    }
    const match = ISO_TIMESTAMP_REGEX.exec(decoded.v);
    if (!match) {
      return null;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (
      year < 1 ||
      probe.getUTCFullYear() !== year ||
      probe.getUTCMonth() + 1 !== month ||
      probe.getUTCDate() !== day
    ) {
      return null;
    }
    const parsedMs = Date.parse(decoded.v);
    if (Number.isNaN(parsedMs)) {
      return null;
    }
    return { v: new Date(parsedMs).toISOString(), id: decoded.id };
  } catch {
    // Abaikan cursor tidak valid dan kembalikan halaman pertama
  }
  return null;
}

export function encodeTimeCursor(timestampIso: string, id: string): string {
  return Buffer.from(JSON.stringify({ v: timestampIso, id })).toString('base64url');
}
