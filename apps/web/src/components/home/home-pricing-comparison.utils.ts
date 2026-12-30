import type { HomePricingComparisonRow } from './home.types';

export function resolvePricingUnlockHint(
  row: HomePricingComparisonRow,
  tierNames?: { professionalName?: string; enterpriseName?: string },
): string | null {
  if (row.professional === true) {
    return `Mulai ${tierNames?.professionalName?.trim() || 'Klinik Pro'}`;
  }
  if (row.enterprise === true) {
    return `Khusus ${tierNames?.enterpriseName?.trim() || 'RS & Jaringan'}`;
  }
  return null;
}
