import type {
  PortalEncounterSummaryItem,
  PortalPrescriptionItem,
} from '@/components/public/portal.types';

export type PortalPetSource = 'CLINIC_LINKED' | 'PERSONAL_ONLY' | 'UNIFIED';

export type PortalPetGender = 'MALE' | 'FEMALE' | 'UNKNOWN';

export type PassportRecordSource = 'CLINIC_VERIFIED' | 'SELF_RECORDED';

export type SelfCareRecordKind = 'VACCINE' | 'DEWORMING' | 'FLEA_TICK' | 'GROOMING_CARE';

export type PetMergeMatchReason = 'MICROCHIP' | 'NAME_AND_SPECIES' | 'MANUAL_CANDIDATE';

export interface LinkedClinicPetRef {
  organization_id: string;
  organization_name: string;
  pet_id: string;
}

export interface PortalUnifiedPetItem {
  id: string;
  name: string;
  species_name: string;
  species_code?: string | null;
  species_label?: string | null;
  breed_name: string | null;
  organization_name: string;
  latest_weight_kg: string | null;
  vaccinations_count: number;
  source?: PortalPetSource;
  user_pet_id?: string | null;
  primary_clinic_pet_id?: string | null;
  linked_clinics?: LinkedClinicPetRef[];
  photo_url?: string | null;
  allergies_note?: string | null;
  temperament_note?: string | null;
  gender?: PortalPetGender | string | null;
  is_neutered?: boolean | null;
  birth_date?: string | null;
  color?: string | null;
  microchip_no?: string | null;
}

export interface PortalPersonalPet {
  id: string;
  name: string;
  species_code: string;
  species_label: string;
  breed_name: string | null;
  gender: PortalPetGender;
  is_neutered: boolean | null;
  birth_date: string | null;
  color: string | null;
  microchip_no: string | null;
  photo_url: string | null;
  allergies_note: string | null;
  temperament_note: string | null;
  latest_weight_kg?: string | number | null;
  linked_clinics?: LinkedClinicPetRef[];
  created_at?: string;
  updated_at?: string;
}

export interface PortalPersonalPetPayload {
  name: string;
  species_code: string;
  species_label: string;
  breed_name?: string | null;
  gender?: PortalPetGender;
  is_neutered?: boolean | null;
  birth_date?: string | null;
  color?: string | null;
  microchip_no?: string | null;
  photo_url?: string | null;
  allergies_note?: string | null;
  temperament_note?: string | null;
  initial_weight_kg?: number | null;
}

export interface PortalPersonalPetPhotoUploadResponse {
  url: string;
}

export interface PortalSelfWeightPayload {
  weight_kg: number;
  measured_at?: string;
  note?: string | null;
}

export interface PortalSelfVaccinePayload {
  record_kind: SelfCareRecordKind;
  vaccine_name: string;
  administered_at: string;
  next_due_date?: string | null;
  clinic_or_vet_note?: string | null;
  book_photo_url?: string | null;
  notes?: string | null;
}

export interface UnifiedPassportWeightItem {
  id: string;
  weight_kg: string | number;
  measured_at: string;
  note?: string | null;
  source?: PassportRecordSource;
  clinic_name?: string | null;
}

export interface UnifiedPassportVaccinationItem {
  id: string;
  record_kind?: SelfCareRecordKind | null;
  vaccine_name: string;
  administered_at: string;
  next_due_date: string | null;
  batch_number?: string | null;
  clinic_name?: string | null;
  branch_name?: string | null;
  clinic_or_vet_note?: string | null;
  book_photo_url?: string | null;
  notes?: string | null;
  source?: PassportRecordSource;
  is_official_certificate_eligible?: boolean;
}

export interface UnifiedPassportAllergyItem {
  id: string;
  allergen_name: string;
  severity: string;
  source?: PassportRecordSource;
  clinic_name?: string | null;
  notes?: string | null;
}

export interface UnifiedPetPassportPetHeader {
  id?: string;
  user_pet_id?: string | null;
  name: string;
  species_name?: string;
  species_label?: string;
  breed_name?: string | null;
  organization_name?: string | null;
  photo_url?: string | null;
  gender?: PortalPetGender | string | null;
  is_neutered?: boolean | null;
  birth_date?: string | null;
  color?: string | null;
  microchip_no?: string | null;
  allergies_note?: string | null;
  temperament_note?: string | null;
  source?: PortalPetSource;
}

export interface UnifiedPetPassport {
  passport_code?: string;
  pet: UnifiedPetPassportPetHeader;
  allergies: UnifiedPassportAllergyItem[];
  weight_history: UnifiedPassportWeightItem[];
  vaccinations: UnifiedPassportVaccinationItem[];
  encounters: PortalEncounterSummaryItem[];
  prescriptions?: PortalPrescriptionItem[];
  linked_clinics?: LinkedClinicPetRef[];
}

export interface PetMergeSuggestion {
  user_pet_id: string;
  user_pet_name: string;
  clinic_pet_id: string;
  clinic_pet_name: string;
  organization_id: string;
  organization_name: string;
  species_label: string;
  match_reason: PetMergeMatchReason;
}

export interface PortalCheckinQrCreatePayload {
  selected_user_pet_id?: string | null;
  share_cross_clinic_summary?: boolean;
}

export interface PortalCheckinQrToken {
  id: string;
  token_code: string;
  selected_user_pet_id: string | null;
  share_cross_clinic_summary: boolean;
  expires_at: string;
  ttl_seconds: number;
  qr_payload: string;
}

export interface ClinicQrResolvedOwner {
  user_id?: string;
  full_name: string;
  email?: string | null;
  phone?: string | null;
  email_verified?: boolean;
  phone_verified?: boolean;
}

export interface ClinicQrResolvedExistingCustomer {
  id: string;
  code: string;
  full_name: string;
  phone?: string | null;
  email?: string | null;
}

export interface ClinicQrCrossClinicAllergyItem {
  allergen_name: string;
  severity?: string | null;
  clinic_name?: string | null;
}

export interface ClinicQrCrossClinicVaccinationItem {
  vaccine_name: string;
  administered_at: string;
  next_due_date?: string | null;
  clinic_name?: string | null;
  source?: PassportRecordSource;
}

export interface ClinicQrCrossClinicSummary {
  allergies?: ClinicQrCrossClinicAllergyItem[];
  vaccinations?: ClinicQrCrossClinicVaccinationItem[];
}

export interface ClinicQrSelfVaccineItem {
  id?: string;
  record_kind?: SelfCareRecordKind | null;
  vaccine_name: string;
  administered_at: string;
  next_due_date?: string | null;
  clinic_or_vet_note?: string | null;
}

export interface ClinicQrResolvedPet {
  user_pet_id: string;
  name: string;
  species_code?: string | null;
  species_label: string;
  breed_name?: string | null;
  gender?: PortalPetGender | string | null;
  is_neutered?: boolean | null;
  birth_date?: string | null;
  color?: string | null;
  microchip_no?: string | null;
  photo_url?: string | null;
  allergies_note?: string | null;
  temperament_note?: string | null;
  latest_weight_kg?: string | number | null;
  existing_clinic_pet_id?: string | null;
  already_registered?: boolean;
  self_vaccines?: ClinicQrSelfVaccineItem[];
  cross_clinic_summary?: ClinicQrCrossClinicSummary | null;
}

export interface ClinicQrResolveResult {
  token_code: string;
  expires_at: string;
  share_cross_clinic_summary: boolean;
  owner: ClinicQrResolvedOwner;
  existing_customer: ClinicQrResolvedExistingCustomer | null;
  pets: ClinicQrResolvedPet[];
}

export interface ClinicQrRegisterPayload {
  token_code: string;
  selected_user_pet_ids?: string[];
  create_queue_ticket?: boolean;
  service_id?: string | null;
  queue_notes?: string | null;
}

export interface ClinicQrRegisterPetItem {
  user_pet_id?: string;
  clinic_pet_id?: string;
  pet_id?: string;
  name?: string;
  created?: boolean;
}

export interface ClinicQrRegisterResult {
  customer_id: string;
  customer_code: string;
  customer_created: boolean;
  pets: ClinicQrRegisterPetItem[];
  queue_ticket?: {
    id: string;
    ticket_number: string;
    status?: string;
  } | null;
}
