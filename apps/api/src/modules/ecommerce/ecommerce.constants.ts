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
  GRABEXPRESS: 18000,
  GRAB: 18000,
  JNE: 12000,
  JNT: 12000,
  SICEPAT: 12000,
  PAXEL: 16000,
  ANTERAJA: 12000,
};

export const DEFAULT_SUPPORTED_COURIERS: readonly CourierProvider[] = [
  'SELF_PICKUP',
  'BRANCH_DRIVER',
  'GOJEK',
  'GRAB',
  'JNE',
  'JNT',
  'SICEPAT',
];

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
