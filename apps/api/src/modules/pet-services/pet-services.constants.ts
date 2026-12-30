export const GROOMING_STATUSES = [
  'BOOKED',
  'CHECKED_IN',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;

export const GROOMING_STATUS_SET = new Set<string>(GROOMING_STATUSES);

export const GROOMING_STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  BOOKED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CHECKED_IN: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export const GROOMING_TERMINAL_STATUSES = new Set<string>(['COMPLETED', 'CANCELLED', 'NO_SHOW']);

export const GROOMING_CHECKLIST_PHASES = [
  'INTAKE',
  'CHECKED_IN',
  'IN_PROGRESS',
  'DRYING',
  'READY_FOR_PICKUP',
  'COMPLETED',
  'COMPLETION',
] as const;

export const DEFAULT_GROOMING_PACKAGES = [
  {
    code: 'GRM-BASIC-BATH',
    name: 'Grooming Mandi Bersih (Basic Bath)',
    duration_minutes: 60,
    default_price: '75000.0000',
  },
  {
    code: 'GRM-ANTI-FLEA',
    name: 'Grooming Anti-Kutu & Jamur',
    duration_minutes: 75,
    default_price: '115000.0000',
  },
  {
    code: 'GRM-FULL-STYLING',
    name: 'Full Grooming & Potong Bulu (Styling)',
    duration_minutes: 90,
    default_price: '150000.0000',
  },
  {
    code: 'GRM-MEDICATED',
    name: 'Medicated Bath (Kulit Sensitif / Terapi)',
    duration_minutes: 75,
    default_price: '135000.0000',
  },
  {
    code: 'GRM-SPA-DETANGLE',
    name: 'Spa & Detangling Bulu Gimbal',
    duration_minutes: 90,
    default_price: '165000.0000',
  },
] as const;

export const BOARDING_ROOM_TIERS = ['STANDARD', 'VIP', 'CAT_CONDO', 'LARGE_DOG'] as const;

export const BOARDING_RESERVATION_STATUSES = [
  'BOOKED',
  'CONFIRMED',
  'CHECKED_IN',
  'CHECKED_OUT',
  'CANCELLED',
  'NO_SHOW',
] as const;

export const BOARDING_RESERVATION_STATUS_SET = new Set<string>(BOARDING_RESERVATION_STATUSES);

export const BOARDING_RESERVATION_TRANSITIONS: Record<string, readonly string[]> = {
  BOOKED: ['CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CONFIRMED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CHECKED_IN: ['CHECKED_OUT'],
  CHECKED_OUT: [],
  CANCELLED: [],
  NO_SHOW: [],
};
