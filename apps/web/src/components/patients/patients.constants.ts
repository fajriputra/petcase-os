import type {
  CreateAllergyValues,
  CreateConditionValues,
  CreatePetValues,
  CreateWeightValues,
  TransferOwnerValues,
} from './patients.schemas';

export const PET_GENDER_OPTIONS = [
  { value: 'MALE', label: 'Jantan' },
  { value: 'FEMALE', label: 'Betina' },
  { value: 'UNKNOWN', label: 'Belum diketahui' },
] as const;

export const PET_GENDER_LABELS: Record<string, string> = {
  MALE: 'Jantan',
  FEMALE: 'Betina',
  UNKNOWN: 'Belum diketahui',
};

export const DATA_PROVENANCE_OPTIONS = [
  { value: 'CLINICIAN_VERIFIED', label: 'Terverifikasi Klinisi' },
  { value: 'OWNER_REPORTED', label: 'Laporan Pemilik' },
  { value: 'IMPORTED', label: 'Data Impor' },
] as const;

export const DATA_PROVENANCE_LABELS: Record<string, string> = {
  CLINICIAN_VERIFIED: 'Terverifikasi Klinisi',
  OWNER_REPORTED: 'Laporan Pemilik',
  IMPORTED: 'Data Impor',
};

export const SEVERITY_OPTIONS = [
  { value: 'MILD', label: 'Ringan' },
  { value: 'MODERATE', label: 'Sedang' },
  { value: 'SEVERE', label: 'Berat' },
  { value: 'CRITICAL', label: 'Kritis' },
] as const;

export const ALLERGEN_CATEGORY_OPTIONS = [
  { value: 'DRUG', label: 'Obat' },
  { value: 'FOOD', label: 'Makanan' },
  { value: 'ENVIRONMENT', label: 'Lingkungan' },
  { value: 'VACCINE', label: 'Vaksin' },
] as const;

export const PET_360_TABS = [
  { id: 'overview', label: 'Ringkasan & Alergi', permission: 'patient.read' },
  { id: 'weights', label: 'Riwayat Berat Badan', permission: 'patient.read' },
  {
    id: 'owners',
    label: 'Kepemilikan',
    permission: ['patient.read', 'patient.owner.manage'] as const,
  },
  { id: 'timeline', label: 'Linimasa Lintas Cabang', permission: 'patient.timeline.read' },
] as const;

export type Pet360TabId = (typeof PET_360_TABS)[number]['id'];

export const PET_ALLERGY_INITIAL: CreateAllergyValues = {
  allergen_name: '',
  allergen_category: 'DRUG',
  severity: 'MODERATE',
  provenance: 'CLINICIAN_VERIFIED',
  reaction: '',
  notes: '',
};

export const PET_CONDITION_INITIAL: CreateConditionValues = {
  name: '',
  is_chronic: false,
  provenance: 'CLINICIAN_VERIFIED',
  onset_date: '',
  notes: '',
};

export const PET_CREATE_INITIAL: CreatePetValues = {
  primary_customer_id: '',
  species_id: '',
  breed_id: '',
  name: '',
  gender: 'UNKNOWN',
  is_neutered: false,
  birth_date: '',
  microchip_no: '',
  color: '',
  initial_weight_kg: '',
};

export const PET_OWNER_TRANSFER_INITIAL: TransferOwnerValues = {
  customer_id: '',
  relationship: 'OWNER',
  is_primary: true,
  transfer_reason: '',
};

export const PET_WEIGHT_INITIAL: CreateWeightValues = {
  weight_kg: '',
  provenance: 'CLINICIAN_VERIFIED',
};
