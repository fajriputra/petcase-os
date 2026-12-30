export interface SurgeryTeamMemberView {
  id: string;
  surgery_id: string;
  user_id: string;
  user_name?: string;
  role_in_surgery: string;
  created_at: string;
}

export interface SurgeryChecklistView {
  id: string;
  surgery_id: string;
  phase: string;
  items_json: Record<string, unknown>;
  completed_by_user_id: string;
  completed_at: string;
}

export interface AnesthesiaObservationView {
  id: string;
  anesthesia_record_id: string;
  metric_code: string;
  numeric_value: string | null;
  text_value: string | null;
  unit: string | null;
  observed_at: string;
  recorded_by_user_id: string;
}

export interface AnesthesiaRecordView {
  id: string;
  surgery_id: string;
  clinician_user_id: string;
  protocol_summary: string;
  induction_at: string | null;
  extubation_at: string | null;
  complications: string | null;
  finalized_at: string | null;
  created_at: string;
  observations: AnesthesiaObservationView[];
}

export interface SurgicalNoteView {
  id: string;
  surgery_id: string;
  author_user_id: string;
  findings: string;
  procedure_steps: string;
  closure_notes: string | null;
  finalized_at: string | null;
  created_at: string;
}

export interface RecoveryRecordView {
  id: string;
  surgery_id: string;
  status_summary: string;
  pain_score_notes: string | null;
  recorded_by_user_id: string;
  recorded_at: string;
}

export interface SurgeryMaterialUsageView {
  id: string;
  surgery_id: string;
  warehouse_id: string;
  product_variant_id: string;
  product_batch_id: string | null;
  quantity: string;
  created_at: string;
}

export interface SurgeryView {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name?: string;
  encounter_id: string | null;
  admission_id: string | null;
  operating_room_id: string | null;
  status: string;
  procedure_name: string;
  scheduled_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  notes: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  version: number;
  signed_consents_count?: number;
  created_at: string;
  updated_at: string;
  team_members?: SurgeryTeamMemberView[];
  checklists?: SurgeryChecklistView[];
  anesthesia_records?: AnesthesiaRecordView[];
  surgical_notes?: SurgicalNoteView[];
  recovery_records?: RecoveryRecordView[];
  material_usages?: SurgeryMaterialUsageView[];
}

export interface ListSurgeriesQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name: string;
  encounter_id: string | null;
  admission_id: string | null;
  operating_room_id: string | null;
  status: string;
  procedure_name: string;
  scheduled_at: Date | null;
  started_at: Date | null;
  completed_at: Date | null;
  notes: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export interface CreateSurgeryQueryRow {
  id: string;
}

export interface GetSurgeryInTxQueryRow {
  id: string;
  surgery_id: string;
  user_id: string;
  user_name: string | null;
  role_in_surgery: string;
  created_at: Date;
}

export interface GetSurgeryInTxQueryRow2 {
  id: string;
  surgery_id: string;
  phase: string;
  items_json: Record<string, unknown>;
  completed_by_user_id: string;
  completed_at: Date;
}

export interface GetSurgeryInTxQueryRow3 {
  id: string;
  surgery_id: string;
  clinician_user_id: string;
  protocol_summary: string;
  induction_at: Date | null;
  extubation_at: Date | null;
  complications: string | null;
  finalized_at: Date | null;
  created_at: Date;
}

export interface GetSurgeryInTxQueryRow4 {
  id: string;
  surgery_id: string;
  author_user_id: string;
  findings: string;
  procedure_steps: string;
  closure_notes: string | null;
  finalized_at: Date | null;
  created_at: Date;
}

export interface GetSurgeryInTxQueryRow5 {
  id: string;
  surgery_id: string;
  status_summary: string;
  pain_score_notes: string | null;
  recorded_by_user_id: string;
  recorded_at: Date;
}

export interface GetSurgeryInTxQueryRow6 {
  id: string;
  surgery_id: string;
  warehouse_id: string;
  product_variant_id: string;
  product_batch_id: string | null;
  quantity: string;
  created_at: Date;
}

export interface GetSurgeryInTxQueryRow7 {
  cnt: string;
}

export interface GetSurgeryInTxQueryRow8 {
  id: string;
  anesthesia_record_id: string;
  metric_code: string;
  numeric_value: string | null;
  text_value: string | null;
  unit: string | null;
  observed_at: Date;
  recorded_by_user_id: string;
}

export interface LockMutableSurgeryQueryRow {
  status: string;
  version: number;
  pet_id: string;
}

export interface SurgeryDeleteDependenciesRow {
  has_anesthesia: boolean;
  has_notes: boolean;
  has_recovery: boolean;
  has_materials: boolean;
  has_consents: boolean;
}

export interface SetTeamQueryRow {
  id: string;
  surgery_id: string;
  user_id: string;
  role_in_surgery: string;
  created_at: Date;
}

export interface AddAnesthesiaObservationQueryRow {
  id: string;
  finalized_at: Date | null;
  surgery_status: string;
}

export interface SurgeryWarehouseCheckRow {
  id: string;
  branch_id: string | null;
}

export interface SurgeryVariantPolicyRow {
  id: string;
  track_batch: boolean;
  track_expiry: boolean;
  is_controlled: boolean;
}

export interface SurgeryBatchSafetyRow {
  id: string;
  is_recalled: boolean;
  is_expired: boolean;
}
