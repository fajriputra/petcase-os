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

export const QUEUE_SERVICE_LABELS: Record<string, string> = {
  CLINICAL: 'Klinis / Dokter Hewan',
  GROOMING: 'Grooming',
  PHARMACY: 'Farmasi',
  WALK_IN: 'Walk-in Umum',
};

export const QUEUE_STATUS_LABELS: Record<string, string> = {
  WAITING: 'Menunggu',
  CALLED: 'Dipanggil',
  IN_SERVICE: 'Sedang dilayani',
  COMPLETED: 'Selesai',
  SKIPPED: 'Dilewati',
  CANCELLED: 'Dibatalkan',
};

export interface QueueTriageLevel {
  readonly key: 'CRITICAL' | 'URGENT' | 'REGULAR' | 'STANDARD';
  readonly priority: 10 | 7 | 3 | 0;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly badgeTone: 'danger' | 'warn' | 'forest' | 'neutral';
  readonly stripeClass: string;
  readonly cardActiveClass: string;
  readonly iconClass: string;
}

export const QUEUE_TRIAGE_LEVELS: readonly QueueTriageLevel[] = [
  {
    key: 'CRITICAL',
    priority: 10,
    label: 'Darurat / Kritis',
    shortLabel: 'Darurat',
    description: 'Gawat darurat (sesak napas, kejang, perdarahan) — langsung di urutan terdepan.',
    badgeTone: 'danger',
    stripeClass: 'bg-danger-600',
    cardActiveClass: 'border-danger-500 bg-danger-50/70 ring-2 ring-danger-500/20',
    iconClass: 'text-danger-600',
  },
  {
    key: 'URGENT',
    priority: 7,
    label: 'Prioritas Tinggi',
    shortLabel: 'Prioritas Tinggi',
    description: 'Kondisi mendesak (demam tinggi, muntah berat, nyeri akut) — didahulukan.',
    badgeTone: 'warn',
    stripeClass: 'bg-warn-500',
    cardActiveClass: 'border-warn-500 bg-warn-50/70 ring-2 ring-warn-500/20',
    iconClass: 'text-warn-600',
  },
  {
    key: 'REGULAR',
    priority: 3,
    label: 'Reguler',
    shortLabel: 'Reguler',
    description: 'Pemeriksaan klinis umum, vaksinasi, atau grooming sesuai urutan datang.',
    badgeTone: 'forest',
    stripeClass: 'bg-forest-600',
    cardActiveClass: 'border-forest-600 bg-forest-50/70 ring-2 ring-forest-600/20',
    iconClass: 'text-forest-700',
  },
  {
    key: 'STANDARD',
    priority: 0,
    label: 'Kontrol / Standar',
    shortLabel: 'Kontrol / Standar',
    description: 'Kontrol rutin, pengambilan obat, atau konsultasi non-mendesak.',
    badgeTone: 'neutral',
    stripeClass: 'bg-line-strong',
    cardActiveClass: 'border-ink-mute bg-paper-deep/70 ring-2 ring-ink/10',
    iconClass: 'text-ink-soft',
  },
] as const;

export const QUEUE_TICKET_CREATE_INITIAL: CreateQueueTicketValues = {
  pet_id: '',
  service_type: 'CLINICAL',
  priority: 3,
};
