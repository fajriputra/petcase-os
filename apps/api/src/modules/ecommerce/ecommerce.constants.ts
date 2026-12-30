import type { CourierProvider, DeliveryMethod } from './ecommerce.types';

export const LOCAL_COURIER_PROVIDERS = {
  SELF_PICKUP: 'SELF_PICKUP',
  BRANCH_DRIVER: 'BRANCH_DRIVER',
} as const;

export const COURIER_FEE_SURCHARGE_IDR: Readonly<Record<string, number>> = {
  SELF_PICKUP: 0,
  BRANCH_DRIVER: 0,
  GOSEND: 18000,
  GOJEK: 18000,
  GOJEK__INSTANT: 18000,
  GOJEK__SAME_DAY: 12000,
  GRABEXPRESS: 18000,
  GRAB: 18000,
  GRAB__INSTANT: 18000,
  GRAB__SAME_DAY: 12000,
  GRAB__INSTANT_CAR: 35000,
  JNE: 12000,
  JNE__REG: 12000,
  JNE__YES: 22000,
  JNT: 12000,
  JNT__EZ: 12000,
  SICEPAT: 12000,
  SICEPAT__REG: 12000,
  SICEPAT__BEST: 20000,
  SICEPAT__GOKIL: 25000,
  SICEPAT__HALU: 9000,
  PAXEL: 16000,
  PAXEL__SAME_DAY: 16000,
  ANTERAJA: 12000,
  ANTERAJA__REG: 12000,
};

export function resolveCourierFallbackSurchargeIdr(provider: string): number {
  const upper = provider.trim().toUpperCase();
  if (upper in COURIER_FEE_SURCHARGE_IDR) {
    return COURIER_FEE_SURCHARGE_IDR[upper] ?? 12000;
  }
  const base = upper.split('__')[0] ?? upper;
  return COURIER_FEE_SURCHARGE_IDR[base] ?? 12000;
}

export const DEFAULT_SUPPORTED_COURIERS: readonly CourierProvider[] = [
  'SELF_PICKUP',
  'BRANCH_DRIVER',
  'GOJEK',
  'GRAB',
  'SICEPAT',
];

export const LEGACY_COURIER_ALIASES: Readonly<Record<string, string>> = {
  GOSEND: 'GOJEK',
  GRABEXPRESS: 'GRAB',
};

export function normalizeSupportedCouriers(
  couriers: ReadonlyArray<string> | null | undefined,
): CourierProvider[] {
  if (!Array.isArray(couriers)) return [];
  const seen = new Set<string>();
  const result: CourierProvider[] = [];
  for (const raw of couriers) {
    const clean = String(raw ?? '').trim().toUpperCase();
    if (!clean) continue;
    const canonical = LEGACY_COURIER_ALIASES[clean] ?? clean;
    if (!seen.has(canonical)) {
      seen.add(canonical);
      result.push(canonical);
    }
  }
  return result;
}

export function isCourierAllowedForDeliveryMethod(
  method: DeliveryMethod,
  courierProvider: string,
): boolean {
  const code = courierProvider.trim().toUpperCase();
  if (!code) return false;
  if (method === 'PICKUP') return code === LOCAL_COURIER_PROVIDERS.SELF_PICKUP;
  if (method === 'BRANCH_COURIER') return code === LOCAL_COURIER_PROVIDERS.BRANCH_DRIVER;
  // THIRD_PARTY_COURIER menerima seluruh kode kurir dari Biteship (non-lokal)
  return (
    code !== LOCAL_COURIER_PROVIDERS.SELF_PICKUP &&
    code !== LOCAL_COURIER_PROVIDERS.BRANCH_DRIVER &&
    /^[A-Z0-9_-]{2,40}$/.test(code)
  );
}
