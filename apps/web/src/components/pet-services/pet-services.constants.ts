export const PET_SERVICES_TABS = [
  {
    id: 'grooming',
    label: 'Antrean Grooming',
    permission: 'grooming.manage',
    entitlement: 'module.grooming',
  },
  {
    id: 'boarding',
    label: 'Boarding & Kamar',
    permission: 'boarding.manage',
    entitlement: 'module.boarding',
  },
] as const;

export type PetServicesTabId = (typeof PET_SERVICES_TABS)[number]['id'];

export const GROOMING_STATUS_META: Record<
  string,
  { label: string; tone: 'neutral' | 'ok' | 'warn' | 'danger' | 'forest' | 'ochre' }
> = {
  BOOKED: { label: 'Terjadwal', tone: 'neutral' },
  CHECKED_IN: { label: 'Check-In', tone: 'ochre' },
  IN_PROGRESS: { label: 'Diproses', tone: 'forest' },
  COMPLETED: { label: 'Selesai', tone: 'ok' },
  CANCELLED: { label: 'Dibatalkan', tone: 'danger' },
  NO_SHOW: { label: 'Tidak Hadir', tone: 'warn' },
};

export const GROOMING_TERMINAL_STATUSES = new Set<string>(['COMPLETED', 'CANCELLED', 'NO_SHOW']);

export const GROOMING_PHASE_LABELS: Readonly<Record<string, string>> = {
  INTAKE: 'Penerimaan',
  CHECKED_IN: 'Check-In',
  IN_PROGRESS: 'Mulai Grooming',
  DRYING: 'Pengeringan',
  READY_FOR_PICKUP: 'Siap Diambil',
  COMPLETED: 'Selesai',
  COMPLETION: 'Penyelesaian',
  CANCELLED: 'Dibatalkan',
  NO_SHOW: 'Tidak Hadir',
};

export const BOARDING_STATUS_META: Record<
  string,
  { label: string; tone: 'neutral' | 'ok' | 'warn' | 'danger' | 'forest' | 'ochre' }
> = {
  BOOKED: { label: 'Terjadwal', tone: 'neutral' },
  CONFIRMED: { label: 'Dikonfirmasi', tone: 'ochre' },
  CHECKED_IN: { label: 'Menginap', tone: 'forest' },
  CHECKED_OUT: { label: 'Check-Out', tone: 'ok' },
  CANCELLED: { label: 'Dibatalkan', tone: 'danger' },
  NO_SHOW: { label: 'Tidak Hadir', tone: 'warn' },
};

export const BOARDING_ROOM_TIERS = [
  { value: 'STANDARD', label: 'Standar' },
  { value: 'VIP', label: 'VIP Suite' },
  { value: 'CAT_CONDO', label: 'Cat Condo' },
  { value: 'LARGE_DOG', label: 'Anjing Besar' },
] as const;

export const BOARDING_PAYMENT_METHOD_OPTIONS = [
  { value: 'CASH', label: 'Tunai' },
  { value: 'QRIS', label: 'QRIS Statis / Cabang' },
  { value: 'BANK_TRANSFER', label: 'Transfer Bank' },
  { value: 'CARD', label: 'Kartu Debit / Kredit EDC' },
  { value: 'EWALLET', label: 'E-Wallet' },
] as const;
