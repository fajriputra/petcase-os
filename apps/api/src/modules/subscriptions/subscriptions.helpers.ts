export function defaultPlanCodeForBusinessType(businessType: string): string {
  switch (businessType) {
    case 'PETSHOP':
      return 'PETSHOP_STARTER';
    case 'ANIMAL_HOSPITAL':
    case 'MIXED':
      return 'HOSPITAL_ENTERPRISE';
    default:
      return 'CLINIC_PRO';
  }
}

export interface UnusedActivePeriodCreditParams {
  status: string;
  periodStart: Date;
  periodEnd: Date;
  /** Harga tarif paket saat ini di katalog `plans.price_amount` (fallback jika belum ada transaksi checkout lunas). */
  currentMonthlyPrice: number;
  /** Nominal basis siklus yang benar-benar dibayar tenant pada transaksi checkout lunas terakhir (`base_amount` / `amount`). */
  settledCyclePrice?: number | null;
  billingInterval?: string | null;
  planBillingInterval?: string | null;
  nowMs?: number;
}

/**
 * Menghitung nilai kredit prorata dari sisa masa aktif paket berbayar (`ACTIVE`) saat ini.
 * Mengutamakan harga aktual yang benar-benar dibayar tenant pada transaksi terakhir (`settledCyclePrice`)
 * agar perubahan harga paket di CMS tidak menggelembungkan maupun menyusutkan kredit prorata tenant existing.
 * Tarif harian dihitung dari `cyclePrice / 30` (bulanan) atau `cyclePrice / 365` (tahunan)
 * dikalikan sisa hari tak terpakai agar perpanjangan dini bertumpuk (60/90+ hari) tidak hangus.
 */
export function computeUnusedActivePeriodCredit(
  params: UnusedActivePeriodCreditParams,
): { creditNumeric: number; remainingDays: number } {
  const hasSettledPrice =
    typeof params.settledCyclePrice === 'number' &&
    Number.isFinite(params.settledCyclePrice) &&
    params.settledCyclePrice > 0;

  if (params.status !== 'ACTIVE' || (!hasSettledPrice && params.currentMonthlyPrice <= 0)) {
    return { creditNumeric: 0, remainingDays: 0 };
  }

  const nowMs = params.nowMs ?? Date.now();
  const startMs = params.periodStart.getTime();
  const endMs = params.periodEnd.getTime();
  const rawRemainingMs = Math.max(0, endMs - nowMs);
  if (rawRemainingMs <= 0) {
    return { creditNumeric: 0, remainingDays: 0 };
  }

  const totalMs = Math.max(86_400_000, endMs - startMs);
  const effectiveRemainingMs = Math.min(rawRemainingMs, totalMs);
  const totalDays = totalMs / 86_400_000;
  const remainingExactDays = Math.max(0, effectiveRemainingMs / 86_400_000);

  const normalizedInterval = (params.billingInterval ?? '').trim().toUpperCase();
  const isYearly =
    params.planBillingInterval === 'ANNUAL' ||
    normalizedInterval === 'YEARLY' ||
    normalizedInterval === 'ANNUAL' ||
    (!normalizedInterval && Math.round(totalDays) >= 300);

  let dailyRate: number;
  if (hasSettledPrice) {
    // `settledCyclePrice` (metadata.base_amount / amount) sudah merepresentasikan harga 1 siklus penuh (bulanan atau tahunan)
    dailyRate = isYearly ? params.settledCyclePrice! / 365 : params.settledCyclePrice! / 30;
  } else {
    const yearlyPrice =
      params.planBillingInterval === 'ANNUAL'
        ? params.currentMonthlyPrice
        : params.currentMonthlyPrice * 10;
    dailyRate = isYearly ? yearlyPrice / 365 : params.currentMonthlyPrice / 30;
  }

  // Batasi kredit prorata maksimum setara 3 tahun (1.095 hari) agar anomali tanggal tidak meluap
  const cappedDays = Math.min(remainingExactDays, 1095);
  const creditNumeric = Math.max(0, Math.round(dailyRate * cappedDays));
  const remainingDays = Math.max(1, Math.ceil(effectiveRemainingMs / 86_400_000));
  return { creditNumeric, remainingDays };
}

export function parsePositiveMoneyAmount(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
