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

export function decodeTimeCursor(cursor?: string): DecodedTimeCursor | null {
  if (!cursor) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      v?: string;
      id?: string;
    };
    if (decoded.v && decoded.id) {
      return { v: decoded.v, id: decoded.id };
    }
  } catch {
    // Abaikan cursor tidak valid dan kembalikan halaman pertama
  }
  return null;
}

export function encodeTimeCursor(timestampIso: string, id: string): string {
  return Buffer.from(JSON.stringify({ v: timestampIso, id })).toString('base64url');
}
