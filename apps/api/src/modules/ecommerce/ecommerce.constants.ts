import type { CourierProvider, DeliveryMethod } from './ecommerce.types';

export const COURIER_FEE_SURCHARGE_IDR: Readonly<Record<CourierProvider, number>> = {
  SELF_PICKUP: 0,
  BRANCH_DRIVER: 0,
  GOSEND: 18000,
  GRABEXPRESS: 18000,
  JNE: 12000,
  JNT: 12000,
  SICEPAT: 12000,
};

export const DEFAULT_SUPPORTED_COURIERS: readonly CourierProvider[] = [
  'SELF_PICKUP',
  'BRANCH_DRIVER',
  'GOSEND',
  'GRABEXPRESS',
  'JNE',
  'JNT',
  'SICEPAT',
];

export const VALID_COURIER_FOR_METHOD: Readonly<
  Record<DeliveryMethod, readonly CourierProvider[]>
> = {
  PICKUP: ['SELF_PICKUP'],
  BRANCH_COURIER: ['BRANCH_DRIVER'],
  THIRD_PARTY_COURIER: ['GOSEND', 'GRABEXPRESS', 'JNE', 'JNT', 'SICEPAT'],
};
