import type {
  AddObservationValues,
  CreateAmendmentValues,
  CreateEncounterValues,
} from './clinical.schemas';

export const ENCOUNTER_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draf',
  IN_PROGRESS: 'Sedang diperiksa',
  PENDING_REVIEW: 'Menunggu tinjauan',
  FINALIZED: 'Difinalisasi (Terkunci)',
  AMENDED: 'Diamandemen (Terkunci)',
  VOIDED: 'Dibatalkan (Void)',
};

export const ENCOUNTER_STATUS_TONES: Record<string, 'neutral' | 'forest' | 'ochre' | 'clay'> = {
  DRAFT: 'neutral',
  IN_PROGRESS: 'ochre',
  PENDING_REVIEW: 'ochre',
  FINALIZED: 'forest',
  AMENDED: 'forest',
  VOIDED: 'clay',
};

export const AMENDMENT_TYPE_OPTIONS = [
  { value: 'ADDENDUM', label: 'Tambahan catatan (ADDENDUM)' },
  { value: 'CORRECTION', label: 'Koreksi informasi (CORRECTION)' },
  { value: 'ENTERED_IN_ERROR', label: 'Salah entri (ENTERED_IN_ERROR)' },
] as const;

export const AMENDMENT_SECTION_OPTIONS = [
  { value: '', label: 'Umum / seluruh catatan' },
  { value: 'SUBJECTIVE', label: 'Subjective (S)' },
  { value: 'OBJECTIVE', label: 'Objective (O)' },
  { value: 'ASSESSMENT', label: 'Assessment (A)' },
  { value: 'PLAN', label: 'Plan (P)' },
] as const;

export const ENCOUNTER_AMENDMENT_INITIAL: CreateAmendmentValues = {
  amendment_type: 'ADDENDUM',
  target_section: '',
  amended_content: '',
  reason: '',
};

export const ENCOUNTER_OBSERVATION_INITIAL: AddObservationValues = {
  code: 'TEMP_C',
  display_name: 'Suhu Rektal',
  value: '',
  unit: 'C',
};

export const ENCOUNTER_CREATE_INITIAL: CreateEncounterValues = {
  pet_id: '',
  chief_complaint: '',
};
