import { formatEnumLabel } from '@/lib/format';
import { SUBSCRIPTION_PLAN_LABEL_MAP } from './subscription-checkout.constants';

export function formatSubscriptionPlanDisplayName(rawPlanName: string): string {
  const key = rawPlanName.trim().toUpperCase();
  if (SUBSCRIPTION_PLAN_LABEL_MAP[key]) {
    return SUBSCRIPTION_PLAN_LABEL_MAP[key];
  }
  return rawPlanName.includes('_') ? formatEnumLabel(rawPlanName) : rawPlanName;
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
