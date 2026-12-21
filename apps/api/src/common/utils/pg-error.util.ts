export interface PgErrorInfo {
  code?: string;
  constraint?: string;
}

export function getPgErrorInfo(err: unknown): PgErrorInfo {
  if (err && typeof err === 'object') {
    const rec = err as { code?: unknown; constraint?: unknown };
    return {
      code: typeof rec.code === 'string' ? rec.code : undefined,
      constraint: typeof rec.constraint === 'string' ? rec.constraint : undefined,
    };
  }
  return {};
}

export function isPgUniqueViolation(err: unknown, constraintName?: string): boolean {
  const info = getPgErrorInfo(err);
  if (info.code !== '23505') return false;
  return constraintName ? info.constraint === constraintName : true;
}

export function isPgExclusionViolation(err: unknown, constraintName?: string): boolean {
  const info = getPgErrorInfo(err);
  if (info.code !== '23P01') return false;
  return constraintName ? info.constraint === constraintName : true;
}
