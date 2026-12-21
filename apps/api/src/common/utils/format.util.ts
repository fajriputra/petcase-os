export function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function formatDateOnly(value: Date | string): string;
export function formatDateOnly(value: Date | string | null | undefined): string | null;
export function formatDateOnly(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

export function parseSafeLimit(raw: string | number | undefined, fallback = 50, max = 100): number {
  const num = typeof raw === 'number' ? raw : raw ? Number(raw) : fallback;
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(Math.trunc(num), max);
}
