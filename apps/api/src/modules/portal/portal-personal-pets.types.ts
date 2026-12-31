export type PersonalPetGender = 'MALE' | 'FEMALE' | 'UNKNOWN';

export type PersonalPetCareKind = 'VACCINE' | 'DEWORMING' | 'FLEA_TICK' | 'GROOMING_CARE';

export type PortalPetSource = 'UNIFIED' | 'PERSONAL_ONLY' | 'CLINIC_LINKED';

export type PetMergeConfidence = 'MICROCHIP' | 'NAME_AND_SPECIES' | 'MANUAL_CANDIDATE';

export type PassportRecordSource = 'CLINIC_VERIFIED' | 'SELF_RECORDED';

export interface PortalLinkedClinicPetRef {
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  pet_id: string;
  clinic_pet_id: string;
  customer_id: string;
  clinic_pet_name: string;
  primary_branch_name: string | null;
  species_code: string;
  species_name: string;
  breed_name: string | null;
  microchip_no: string | null;
}

export interface PortalPersonalPetView {
  id: string;
  owner_user_id: string;
  name: string;
  species_code: string;
  species_label: string;
  breed_name: string | null;
  gender: PersonalPetGender;
  is_neutered: boolean | null;
  birth_date: string | null;
  color: string | null;
  microchip_no: string | null;
  photo_url: string | null;
  allergies_note: string | null;
  temperament_note: string | null;
  latest_weight_kg: string | null;
  latest_weight_measured_at: string | null;
  weight_logs_count: number;
  vaccine_logs_count: number;
  linked_clinic_pets: PortalLinkedClinicPetRef[];
  linked_clinics: PortalLinkedClinicPetRef[];
  created_at: string;
  updated_at: string;
}

export interface PortalPersonalPetWeightLogView {
  id: string;
  user_pet_id: string;
  weight_kg: string;
  measured_at: string;
  note: string | null;
  source: 'SELF_RECORDED';
  created_at: string;
}

export interface PortalPersonalPetVaccineLogView {
  id: string;
  user_pet_id: string;
  record_kind: PersonalPetCareKind;
  vaccine_name: string;
  administered_at: string;
  next_due_date: string | null;
  clinic_or_vet_note: string | null;
  book_photo_url: string | null;
  notes: string | null;
  source: 'SELF_RECORDED';
  is_official_certificate_eligible: false;
  created_at: string;
  updated_at: string;
}

export interface PortalPetMergeSuggestionView {
  user_pet_id: string;
  user_pet_name: string;
  suggested_user_pet_id: string;
  suggested_user_pet_name: string;
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  customer_id: string;
  clinic_pet_id: string;
  clinic_pet_name: string;
  species_code: string;
  species_name: string;
  species_label: string;
  breed_name: string | null;
  microchip_no: string | null;
  match_reason: PetMergeConfidence;
  match_confidence: PetMergeConfidence;
  match_reason_label: string;
}

export interface UnifiedPassportVaccinationEntry {
  id: string;
  vaccine_name: string;
  manufacturer: string | null;
  batch_number: string | null;
  dose_description: string | null;
  administered_at: string;
  next_due_date: string | null;
  branch_name: string | null;
  administered_by_name: string | null;
  provenance: string;
  notes: string | null;
  source: PassportRecordSource;
  is_official_certificate_eligible: boolean;
  record_kind: PersonalPetCareKind;
  clinic_name: string | null;
  clinic_or_vet_note: string | null;
  organization_id: string | null;
  book_photo_url: string | null;
}

export interface UnifiedPassportWeightEntry {
  id: string;
  encounter_id: string | null;
  weight_kg: string;
  provenance: string;
  measured_at: string;
  source: PassportRecordSource;
  clinic_name: string | null;
  organization_id: string | null;
  note: string | null;
}

export interface UnifiedPassportAllergyEntry {
  id: string;
  allergen_name: string;
  allergen_category: string | null;
  reaction: string | null;
  severity: string;
  provenance: string;
  notes: string | null;
  source: 'CLINIC_VERIFIED';
  clinic_name: string;
  organization_id: string;
}

export interface UnifiedPassportEncounterEntry {
  id: string;
  organization_id: string;
  organization_slug: string;
  clinic_name: string;
  branch_code: string | null;
  branch_name: string | null;
  occurred_at: string;
  status: string;
  chief_complaint: string | null;
  assessment: string | null;
  plan: string | null;
  finalized_at: string | null;
  attending_vet_name: string | null;
  diagnoses: Array<{
    code: string;
    display_name: string;
    certainty: string;
    is_primary: boolean;
  }>;
}

export interface UnifiedPassportPrescriptionEntry {
  id: string;
  organization_id: string;
  clinic_name: string;
  encounter_id: string;
  branch_name: string | null;
  prescribed_by_name: string | null;
  status: string;
  authorized_at: string | null;
  expires_at: string | null;
  notes: string | null;
  created_at: string;
  items: Array<{
    id: string;
    product_name: string;
    instructions: string;
    dosage_notes: string | null;
    quantity_prescribed: string;
    quantity_dispensed: string;
  }>;
}

export interface PortalPersonalPetPhotoUploadView {
  asset_id: string;
  url: string;
  mime_type: string;
  size_bytes: number;
}

export interface PortalCheckinQrTokenView {
  id: string;
  token_code: string;
  selected_user_pet_id: string | null;
  share_cross_clinic_summary: boolean;
  expires_at: string;
  ttl_seconds: number;
  qr_payload: string;
}

export interface ResolveCheckinQrOwnerView {
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  phone_normalized: string | null;
  email_verified: boolean;
  phone_verified: boolean;
}

export interface ResolveCheckinQrExistingCustomerView {
  id: string;
  code: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  is_portal_linked: boolean;
}

export interface ResolveCheckinQrPetCrossClinicSummary {
  allergies: ResolveCheckinQrCrossClinicAllergy[];
  vaccinations: ResolveCheckinQrCrossClinicVaccination[];
}

export interface ResolveCheckinQrPetView {
  id: string;
  user_pet_id: string;
  name: string;
  species_code: string;
  species_label: string;
  breed_name: string | null;
  gender: PersonalPetGender;
  is_neutered: boolean | null;
  birth_date: string | null;
  color: string | null;
  microchip_no: string | null;
  photo_url: string | null;
  allergies_note: string | null;
  temperament_note: string | null;
  latest_weight_kg: string | null;
  latest_weight_measured_at: string | null;
  is_preselected: boolean;
  existing_clinic_pet_id: string | null;
  already_registered: boolean;
  self_vaccines: PortalPersonalPetVaccineLogView[];
  cross_clinic_summary: ResolveCheckinQrPetCrossClinicSummary | null;
}

export interface ResolveCheckinQrCrossClinicAllergy {
  organization_id: string;
  clinic_name: string;
  clinic_pet_id: string;
  user_pet_id: string | null;
  pet_name: string;
  allergen_name: string;
  allergen_category: string | null;
  reaction: string | null;
  severity: string;
  notes: string | null;
}

export interface ResolveCheckinQrCrossClinicVaccination {
  organization_id: string;
  clinic_name: string;
  clinic_pet_id: string;
  user_pet_id: string | null;
  pet_name: string;
  vaccine_name: string;
  manufacturer: string | null;
  batch_number: string | null;
  administered_at: string;
  next_due_date: string | null;
  source: 'CLINIC_VERIFIED';
}

export interface ResolveCheckinQrView {
  token_id: string;
  token_code: string;
  expires_at: string;
  selected_user_pet_id: string | null;
  share_cross_clinic_summary: boolean;
  owner: ResolveCheckinQrOwnerView;
  existing_customer: ResolveCheckinQrExistingCustomerView | null;
  pets: ResolveCheckinQrPetView[];
  personal_pets: ResolveCheckinQrPetView[];
  cross_clinic_summary: {
    shared: boolean;
    verified_allergies: ResolveCheckinQrCrossClinicAllergy[];
    verified_vaccinations: ResolveCheckinQrCrossClinicVaccination[];
  };
}

export interface RegisterCheckinQrPetResult {
  user_pet_id: string;
  clinic_pet_id: string;
  pet_id: string;
  name: string;
  created: boolean;
  weight_copied: boolean;
}

export interface RegisterCheckinQrQueueTicketView {
  id: string;
  branch_id: string;
  pet_id: string;
  pet_name: string;
  queue_date: string;
  ticket_number: string;
  service_type: string;
  status: string;
  created_at: string;
}

export interface RegisterCheckinQrResultView {
  customer_id: string;
  customer_code: string;
  customer_created: boolean;
  pets: RegisterCheckinQrPetResult[];
  queue_ticket: RegisterCheckinQrQueueTicketView | null;
}

export interface UserPetDbRow {
  id: string;
  owner_user_id: string;
  name: string;
  species_code: string;
  species_label: string;
  breed_name: string | null;
  gender: PersonalPetGender;
  is_neutered: boolean | null;
  birth_date: Date | null;
  color: string | null;
  microchip_no: string | null;
  photo_url: string | null;
  allergies_note: string | null;
  temperament_note: string | null;
  latest_weight_kg: string | null;
  latest_weight_measured_at: Date | null;
  weight_logs_count?: number;
  vaccine_logs_count?: number;
  created_at: Date;
  updated_at: Date;
}

export interface UserPetWeightLogDbRow {
  id: string;
  user_pet_id: string;
  owner_user_id: string;
  weight_kg: string;
  measured_at: Date;
  note: string | null;
  created_at: Date;
}

export interface UserPetVaccineLogDbRow {
  id: string;
  user_pet_id: string;
  owner_user_id: string;
  record_kind: PersonalPetCareKind;
  vaccine_name: string;
  administered_at: Date;
  next_due_date: Date | null;
  clinic_or_vet_note: string | null;
  book_photo_url: string | null;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
}
