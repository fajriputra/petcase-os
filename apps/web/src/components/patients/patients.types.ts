export interface PetOwnerRecord {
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

export interface PetAllergyRecord {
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

export interface PetConditionRecord {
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

export interface PetWeightRecordItem {
  id: string;
  encounter_id: string | null;
  weight_kg: string;
  provenance: string;
  recorded_by_user_id: string;
  recorded_by_name: string | null;
  measured_at: string;
}

export interface PetIdentificationRecord {
  id: string;
  type: string;
  identifier: string;
  issued_by: string | null;
  issued_at: string | null;
  created_at: string;
}

export interface PetPhotoRecord {
  id: string;
  file_asset_id: string;
  is_primary: boolean;
  caption: string | null;
  created_at: string;
}

export interface PetSummaryItem {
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

export interface PetDetailPayload extends PetSummaryItem {
  owners: PetOwnerRecord[];
  allergies: PetAllergyRecord[];
  conditions: PetConditionRecord[];
  latest_weight: PetWeightRecordItem | null;
  identifications: PetIdentificationRecord[];
  photos: PetPhotoRecord[];
}

export interface PetListPayload {
  items: PetSummaryItem[];
  next_cursor: string | null;
  has_more: boolean;
}

export interface PetTimelineEntry {
  id: string;
  type: string;
  branch_id: string;
  branch_name: string | null;
  occurred_at: string;
  title: string;
  status: string;
  summary: string | null;
}

export interface PetTimelinePanelProps {
  orgId: string;
  branchId: string | undefined;
  petId: string;
}
