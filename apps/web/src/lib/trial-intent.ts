export type TrialPlanCode = 'PETSHOP_STARTER' | 'CLINIC_PRO' | 'HOSPITAL_ENTERPRISE';
export type TrialBillingInterval = 'MONTHLY' | 'YEARLY';

export interface PendingTrialIntent {
  planCode?: TrialPlanCode;
  billingInterval?: TrialBillingInterval;
}

const TRIAL_INTENT_KEY = 'pawsnora:pending_trial_intent';

const VALID_PLAN_CODES = new Set<string>(['PETSHOP_STARTER', 'CLINIC_PRO', 'HOSPITAL_ENTERPRISE']);

export const TRIAL_PLAN_LABELS: Record<
  TrialPlanCode,
  { name: string; monthlyPriceLabel: string; summary: string }
> = {
  PETSHOP_STARTER: {
    name: 'Petshop & Grooming Starter',
    monthlyPriceLabel: 'Rp 299 rb/bln',
    summary: '1 cabang · hingga 5 staf · POS, grooming, pet hotel & toko online',
  },
  CLINIC_PRO: {
    name: 'Klinik Hewan Pro',
    monthlyPriceLabel: 'Rp 799 rb/bln',
    summary: 'Hingga 3 cabang · 25 staf · Rekam medis SOAP, farmasi FEFO & lab',
  },
  HOSPITAL_ENTERPRISE: {
    name: 'Rumah Sakit & Jaringan',
    monthlyPriceLabel: 'Rp 1,99 jt/bln',
    summary: 'Hingga 25 cabang · 200 staf · Rawat inap, IGD 24 jam, ICU & bedah',
  },
};

export function normalizeTrialPlanCode(raw: string | null | undefined): TrialPlanCode | undefined {
  const upper = (raw ?? '').trim().toUpperCase();
  return VALID_PLAN_CODES.has(upper) ? (upper as TrialPlanCode) : undefined;
}

export function normalizeTrialBillingInterval(
  raw: string | null | undefined,
): TrialBillingInterval | undefined {
  const upper = (raw ?? '').trim().toUpperCase();
  if (upper === 'YEARLY' || upper === 'ANNUAL') return 'YEARLY';
  if (upper === 'MONTHLY') return 'MONTHLY';
  return undefined;
}

export function saveTrialIntent(intent: PendingTrialIntent): void {
  if (typeof window === 'undefined') return;
  try {
    if (!intent.planCode && !intent.billingInterval) return;
    window.sessionStorage.setItem(TRIAL_INTENT_KEY, JSON.stringify(intent));
  } catch {
    // abaikan jika sessionStorage tidak tersedia
  }
}

export function loadTrialIntent(): PendingTrialIntent {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(TRIAL_INTENT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { planCode?: string; billingInterval?: string };
    return {
      planCode: normalizeTrialPlanCode(parsed.planCode),
      billingInterval: normalizeTrialBillingInterval(parsed.billingInterval),
    };
  } catch {
    return {};
  }
}

export function clearTrialIntent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(TRIAL_INTENT_KEY);
  } catch {
    // abaikan
  }
}

export function buildTrialQueryString(intent: PendingTrialIntent): string {
  const params = new URLSearchParams();
  if (intent.planCode) params.set('plan', intent.planCode);
  if (intent.billingInterval) params.set('billing', intent.billingInterval);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}
