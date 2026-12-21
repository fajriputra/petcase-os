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
