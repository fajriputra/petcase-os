import { formatEnumLabel } from '@/lib/format';
import { SUBSCRIPTION_PLAN_LABEL_MAP } from './subscription-checkout.constants';

export function formatSubscriptionPlanDisplayName(
  rawPlanName: string,
  livePlans?: ReadonlyArray<{ code: string; name: string }> | ReadonlyMap<string, string>,
): string {
  const trimmed = rawPlanName.trim();
  const key = trimmed.toUpperCase();
  if (livePlans) {
    if (Array.isArray(livePlans)) {
      const matched = livePlans.find((p) => p.code.toUpperCase() === key);
      if (matched?.name) return matched.name;
    } else if ('get' in livePlans) {
      const mapped = livePlans.get(key);
      if (mapped) return mapped;
    }
  }
  if (SUBSCRIPTION_PLAN_LABEL_MAP[key]) {
    return SUBSCRIPTION_PLAN_LABEL_MAP[key];
  }
  return trimmed.includes('_') ? formatEnumLabel(trimmed) : trimmed;
}

export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}
