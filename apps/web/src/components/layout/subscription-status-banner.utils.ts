export function computeRemainingDays(isoDate: string | null): number | null {
  if (!isoDate) return null;
  const targetMs = Date.parse(isoDate);
  if (!Number.isFinite(targetMs)) return null;
  return Math.max(0, Math.ceil((targetMs - Date.now()) / 86_400_000));
}
