import type {
  AddEncounterDiagnosisValues,
  AddEncounterProcedureValues,
  AddObservationValues,
  CreateAmendmentValues,
  CreateDischargeSummaryValues,
  CreateEncounterValues,
  CreateReferralValues,
  CreateVaccinationValues,
  UpdateDischargeSummaryValues,
  UpdateObservationValues,
  UpdateReferralValues,
  UpdateVaccinationValues,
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

export const DIAGNOSIS_CERTAINTY_OPTIONS = [
  { value: 'DIFFERENTIAL', label: 'Dugaan' },
  { value: 'WORKING', label: 'Kerja' },
  { value: 'CONFIRMED', label: 'Terkonfirmasi' },
  { value: 'RULED_OUT', label: 'Disingkirkan' },
] as const;

export const DIAGNOSIS_CERTAINTY_LABELS: Record<string, string> = {
  DIFFERENTIAL: 'Dugaan',
  WORKING: 'Kerja',
  CONFIRMED: 'Terkonfirmasi',
  RULED_OUT: 'Disingkirkan',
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
  code: '',
  display_name: '',
  value: '',
  value_text: '',
  unit: '',
};

export const ENCOUNTER_OBSERVATION_EDIT_INITIAL: UpdateObservationValues = {
  display_name: '',
  value: '',
  value_text: '',
  unit: '',
};

export const ENCOUNTER_DIAGNOSIS_INITIAL: AddEncounterDiagnosisValues = {
  diagnosis_id: '',
  certainty: 'WORKING',
  is_primary: false,
  notes: '',
};

export const ENCOUNTER_PROCEDURE_INITIAL: AddEncounterProcedureValues = {
  procedure_id: '',
  code: '',
  name: '',
  notes: '',
};

export const ENCOUNTER_CREATE_INITIAL: CreateEncounterValues = {
  pet_id: '',
  chief_complaint: '',
};

export const VACCINATION_DUE_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Semua status booster' },
  { value: 'UPCOMING', label: 'Segera jatuh tempo (≤30 hari)' },
  { value: 'OVERDUE', label: 'Terlambat booster' },
] as const;

export const VACCINATION_CREATE_INITIAL: CreateVaccinationValues = {
  pet_id: '',
  vaccine_name: '',
  manufacturer: '',
  batch_number: '',
  dose_description: '',
  administered_at: '',
  next_due_date: '',
  notes: '',
};

export const VACCINATION_EDIT_INITIAL: UpdateVaccinationValues = {
  vaccine_name: '',
  manufacturer: '',
  batch_number: '',
  dose_description: '',
  administered_at: '',
  next_due_date: '',
  is_shared_with_customer: true,
  notes: '',
};

export const REFERRAL_STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Draf' },
  { value: 'ISSUED', label: 'Diterbitkan' },
  { value: 'ACCEPTED', label: 'Diterima Rujukan' },
  { value: 'COMPLETED', label: 'Selesai' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
] as const;

export const REFERRAL_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draf',
  ISSUED: 'Diterbitkan',
  ACCEPTED: 'Diterima Rujukan',
  COMPLETED: 'Selesai',
  CANCELLED: 'Dibatalkan',
};

export const REFERRAL_STATUS_TONES: Record<string, 'neutral' | 'forest' | 'ok' | 'warn' | 'danger'> =
  {
    DRAFT: 'neutral',
    ISSUED: 'forest',
    ACCEPTED: 'warn',
    COMPLETED: 'ok',
    CANCELLED: 'danger',
  };

export const REFERRAL_CREATE_INITIAL: CreateReferralValues = {
  pet_id: '',
  encounter_id: '',
  referred_to_name: '',
  referred_to_clinic: '',
  reason: '',
  clinical_summary: '',
};

export const REFERRAL_EDIT_INITIAL: UpdateReferralValues = {
  referred_to_name: '',
  referred_to_clinic: '',
  reason: '',
  clinical_summary: '',
  status: 'ISSUED',
};

export const DISCHARGE_CREATE_INITIAL: CreateDischargeSummaryValues = {
  pet_id: '',
  diagnosis_summary: '',
  home_care_instructions: '',
  medication_summary: '',
  follow_up_date: '',
  is_shared_with_customer: true,
};

export const DISCHARGE_EDIT_INITIAL: UpdateDischargeSummaryValues = {
  diagnosis_summary: '',
  home_care_instructions: '',
  medication_summary: '',
  follow_up_date: '',
  is_shared_with_customer: true,
};
