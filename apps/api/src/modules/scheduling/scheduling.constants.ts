export const APPOINTMENT_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'CHECKED_IN',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;

export const DEPOSIT_STATUSES = [
  'NOT_REQUIRED',
  'PENDING',
  'PAID',
  'FORFEITED',
  'REFUNDED',
] as const;

export const QUEUE_STATUSES = [
  'WAITING',
  'CALLED',
  'IN_SERVICE',
  'COMPLETED',
  'CANCELLED',
  'SKIPPED',
] as const;

export const QUEUE_SERVICE_TYPES = ['CLINICAL', 'GROOMING', 'PHARMACY', 'WALK_IN'] as const;

export const QUEUE_PREFIX_MAP: Record<string, string> = {
  CLINICAL: 'KLN',
  GROOMING: 'GRM',
  PHARMACY: 'FRM',
  WALK_IN: 'WLK',
};
