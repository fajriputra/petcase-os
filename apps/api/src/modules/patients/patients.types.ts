export interface PetOwnerView {
  id: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  customer_phone: string | null;
  relationship: string;
  is_primary: boolean;
  valid_from: string;
  valid_until: string | null;
  transfer_reason: string | null;
}

export interface PetAllergyView {
  id: string;
  allergen_name: string;
  allergen_category: string | null;
  reaction: string | null;
  severity: string;
  provenance: string;
  verified_by_user_id: string | null;
  verified_at: string | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
}

export interface PetConditionView {
  id: string;
  name: string;
  is_chronic: boolean;
  status: string;
  onset_date: string | null;
  resolved_date: string | null;
  provenance: string;
  verified_by_user_id: string | null;
  notes: string | null;
  created_at: string;
}

export interface PetWeightView {
  id: string;
  encounter_id: string | null;
  weight_kg: string;
  provenance: string;
  recorded_by_user_id: string;
  recorded_by_name: string | null;
  measured_at: string;
}

export interface PetIdentificationView {
  id: string;
  type: string;
  identifier: string;
  issued_by: string | null;
  issued_at: string | null;
  created_at: string;
}

export interface PetPhotoView {
  id: string;
  file_asset_id: string;
  is_primary: boolean;
  caption: string | null;
  created_at: string;
}

export interface PetSummaryView {
  id: string;
  organization_id: string;
  species_id: string;
  species_code: string;
  species_name: string;
  breed_id: string | null;
  breed_name: string | null;
  name: string;
  gender: string;
  is_neutered: boolean | null;
  birth_date: string | null;
  microchip_no: string | null;
  color: string | null;
  deceased_at: string | null;
  primary_owner: {
    customer_id: string;
    customer_code: string;
    customer_name: string;
    customer_phone: string | null;
  } | null;
  active_allergy_count?: number;
  latest_weight_kg?: string | null;
  primary_photo_file_asset_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PetDetailView extends PetSummaryView {
  owners: PetOwnerView[];
  allergies: PetAllergyView[];
  conditions: PetConditionView[];
  latest_weight: PetWeightView | null;
  identifications: PetIdentificationView[];
  photos: PetPhotoView[];
}

export interface PetListResponse {
  items: PetSummaryView[];
  next_cursor: string | null;
  has_more: boolean;
}

export interface TimelineEntryView {
  id: string;
  type: string;
  branch_id: string;
  branch_name: string | null;
  occurred_at: string;
  title: string;
  status: string;
  summary: string | null;
}

export interface PetVaccinationView {
  id: string;
  branch_id: string;
  branch_name: string | null;
  encounter_id: string | null;
  vaccine_name: string;
  manufacturer: string | null;
  batch_number: string | null;
  dose_description: string | null;
  administered_at: string;
  next_due_date: string | null;
  administered_by_user_id: string | null;
  administered_by_name: string | null;
  provenance: string;
  notes: string | null;
}

export interface ListQueryRow {
  id: string;
  organization_id: string;
  species_id: string;
  species_code: string;
  species_name: string;
  breed_id: string | null;
  breed_name: string | null;
  name: string;
  gender: string;
  is_neutered: boolean | null;
  birth_date: Date | null;
  microchip_no: string | null;
  color: string | null;
  deceased_at: Date | null;
  created_at: Date;
  updated_at: Date;
  primary_customer_id: string | null;
  primary_customer_code: string | null;
  primary_customer_name: string | null;
  primary_customer_phone: string | null;
  active_allergy_count: string;
  latest_weight_kg: string | null;
  primary_photo_file_asset_id: string | null;
}

export interface CreateQueryRow {
  id: string;
}

export interface GetByIdQueryRow {
  id: string;
  organization_id: string;
  species_id: string;
  species_code: string;
  species_name: string;
  breed_id: string | null;
  breed_name: string | null;
  name: string;
  gender: string;
  is_neutered: boolean | null;
  birth_date: Date | null;
  microchip_no: string | null;
  color: string | null;
  deceased_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface GetByIdQueryRow2 {
  id: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  customer_phone: string | null;
  relationship: string;
  is_primary: boolean;
  valid_from: Date;
  valid_until: Date | null;
  transfer_reason: string | null;
}

export interface GetByIdQueryRow3 {
  id: string;
  allergen_name: string;
  allergen_category: string | null;
  reaction: string | null;
  severity: string;
  provenance: string;
  verified_by_user_id: string | null;
  verified_at: Date | null;
  is_active: boolean;
  notes: string | null;
  created_at: Date;
}

export interface GetByIdQueryRow4 {
  id: string;
  name: string;
  is_chronic: boolean;
  status: string;
  onset_date: Date | null;
  resolved_date: Date | null;
  provenance: string;
  verified_by_user_id: string | null;
  notes: string | null;
  created_at: Date;
}

export interface GetByIdQueryRow5 {
  id: string;
  encounter_id: string | null;
  weight_kg: string;
  provenance: string;
  recorded_by_user_id: string;
  recorded_by_name: string | null;
  measured_at: Date;
}

export interface GetByIdQueryRow6 {
  id: string;
  type: string;
  identifier: string;
  issued_by: string | null;
  issued_at: Date | null;
  created_at: Date;
}

export interface GetByIdQueryRow7 {
  id: string;
  file_asset_id: string;
  is_primary: boolean;
  caption: string | null;
  created_at: Date;
}

export interface AddOwnerQueryRow {
  id: string;
  code: string;
  full_name: string;
  phone: string | null;
}

export interface AddOwnerQueryRow2 {
  id: string;
  relationship: string;
  is_primary: boolean;
  valid_from: Date;
  valid_until: Date | null;
  transfer_reason: string | null;
}

export interface UpdateOwnerQueryRow {
  id: string;
  customer_id: string;
  is_primary: boolean;
  valid_until: Date | null;
}

export interface UpdateOwnerQueryRow2 {
  id: string;
  customer_id: string;
  relationship: string;
  is_primary: boolean;
  valid_from: Date;
  valid_until: Date | null;
  transfer_reason: string | null;
}

export interface UpdateOwnerQueryRow3 {
  code: string;
  full_name: string;
  phone: string | null;
}

export interface CreateWeightQueryRow {
  id: string;
  encounter_id: string | null;
  weight_kg: string;
  provenance: string;
  recorded_by_user_id: string;
  measured_at: Date;
}

export interface GetTimelineQueryRow {
  id: string;
  branch_id: string;
  branch_name: string | null;
  starts_at: Date;
  status: string;
  reason: string | null;
}

export interface GetTimelineQueryRow2 {
  id: string;
  branch_id: string;
  branch_name: string | null;
  occurred_at: Date;
  status: string;
  chief_complaint: string | null;
}

export interface GetTimelineQueryRow3 {
  id: string;
  branch_id: string;
  branch_name: string | null;
  administered_at: Date;
  vaccine_name: string;
  dose_description: string | null;
}

export interface GetTimelineQueryRow4 {
  id: string;
  branch_id: string;
  branch_name: string | null;
  admitted_at: Date;
  status: string;
  reason: string | null;
}

export interface GetTimelineQueryRow5 {
  id: string;
  branch_id: string;
  branch_name: string | null;
  created_at: Date;
  status: string;
  procedure_name: string;
}

export interface GetTimelineQueryRow6 {
  id: string;
  branch_id: string;
  branch_name: string | null;
  scheduled_starts_at: Date;
  status: string;
  intake_condition_note: string | null;
}

export interface ListVaccinationsQueryRow {
  id: string;
  branch_id: string;
  branch_name: string | null;
  encounter_id: string | null;
  vaccine_name: string;
  manufacturer: string | null;
  batch_number: string | null;
  dose_description: string | null;
  administered_at: Date;
  next_due_date: Date | null;
  administered_by_user_id: string | null;
  administered_by_name: string | null;
  provenance: string;
  notes: string | null;
}
