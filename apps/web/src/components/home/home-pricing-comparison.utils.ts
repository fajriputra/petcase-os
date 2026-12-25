import type { HomePricingComparisonRow } from './home.types';

export function resolvePricingUnlockHint(row: HomePricingComparisonRow): string | null {
  if (row.professional === true) return 'Mulai Klinik Pro';
  if (row.enterprise === true) return 'Khusus RS & Jaringan';
  return null;
}
