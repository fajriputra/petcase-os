import type { CreateQueueTicketValues } from './scheduling.schemas';

export const APPOINTMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Menunggu konfirmasi',
  CONFIRMED: 'Terkonfirmasi',
  CHECKED_IN: 'Sudah check-in',
  IN_PROGRESS: 'Sedang dilayani',
  COMPLETED: 'Selesai',
  CANCELLED: 'Dibatalkan',
  NO_SHOW: 'Tidak hadir',
};

export const APPOINTMENT_STATUS_TONES: Record<string, 'neutral' | 'forest' | 'ochre' | 'clay'> = {
  PENDING: 'ochre',
  CONFIRMED: 'forest',
  CHECKED_IN: 'forest',
  IN_PROGRESS: 'forest',
  COMPLETED: 'neutral',
  CANCELLED: 'clay',
  NO_SHOW: 'clay',
};

export const QUEUE_SERVICE_OPTIONS = [
  { value: 'CLINICAL', label: 'Klinis / Dokter Hewan' },
  { value: 'GROOMING', label: 'Grooming' },
  { value: 'PHARMACY', label: 'Farmasi' },
  { value: 'WALK_IN', label: 'Walk-in Umum' },
] as const;

export const QUEUE_STATUS_LABELS: Record<string, string> = {
  WAITING: 'Menunggu',
  CALLED: 'Dipanggil',
  IN_SERVICE: 'Sedang dilayani',
  COMPLETED: 'Selesai',
  SKIPPED: 'Dilewati',
  CANCELLED: 'Dibatalkan',
};

export const QUEUE_TICKET_CREATE_INITIAL: CreateQueueTicketValues = {
  pet_id: '',
  service_type: 'CLINICAL',
  priority: 0,
};
