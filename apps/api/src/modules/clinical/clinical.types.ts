export interface ObservationView {
  id: string;
  observation_type_id: string | null;
  code: string;
  display_name: string;
  value: string | null;
  value_text: string | null;
  unit: string | null;
  provenance: string;
  observed_at: string;
  recorded_by: string;
}

export interface EncounterDiagnosisView {
  id: string;
  diagnosis_id: string;
  code: string;
  display_name: string;
  certainty: string;
  is_primary: boolean;
  notes: string | null;
  created_at: string;
}

export interface TreatmentPlanItemView {
  id: string;
  procedure_id: string | null;
  description: string;
  quantity: string;
  estimated_price: string;
  status: string;
}

export interface TreatmentPlanView {
  id: string;
  title: string;
  status: string;
  notes: string | null;
  estimated_total: string;
  currency_code: string;
  items: TreatmentPlanItemView[];
  created_at: string;
}

export interface ProcedureExecutionView {
  id: string;
  procedure_id: string | null;
  code: string | null;
  name: string;
  notes: string | null;
  performed_at: string | null;
  performed_by: string | null;
  created_at: string;
}

export interface MedicalAmendmentView {
  id: string;
  amendment_type: string;
  target_section: string | null;
  target_record_id: string | null;
  previous_value_snapshot: Record<string, unknown> | null;
  amended_content: string;
  reason: string;
  author_user_id: string;
  author_name: string | null;
  created_at: string;
}

export interface EncounterAttachmentView {
  id: string;
  original_file_name: string;
  declared_mime_type: string;
  upload_status: string;
  is_locked_by_finalized_record: boolean;
  created_at: string;
}

export interface EncounterSummaryView {
  id: string;
  organization_id: string;
  branch_id: string;
  branch_name: string | null;
  pet_id: string;
  pet_name: string;
  species_name: string;
  owner_name: string | null;
  appointment_id: string | null;
  admission_id: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  deposit_paid_amount: string | null;
  status: string;
  occurred_at: string;
  chief_complaint: string | null;
  author_user_id: string;
  author_name: string | null;
  finalized_at: string | null;
  finalized_by_user_id: string | null;
  attestation_confirmed: boolean;
  voided_at: string | null;
  void_reason: string | null;
  is_shared_with_customer: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface EncounterDetailView extends EncounterSummaryView {
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  finalization_note: string | null;
  observations: ObservationView[];
  diagnoses: EncounterDiagnosisView[];
  treatment_plans: TreatmentPlanView[];
  procedures: ProcedureExecutionView[];
  amendments: MedicalAmendmentView[];
  attachments: EncounterAttachmentView[];
}

export interface ConsentSignatureView {
  id: string;
  signer_name: string;
  signer_role: string;
  signature_method: string;
  signature_hash: string;
  signed_at: string;
}

export interface ConsentView {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  customer_id: string;
  encounter_id: string | null;
  surgery_id: string | null;
  admission_id: string | null;
  title: string;
  rendered_content: string;
  status: string;
  signed_at: string | null;
  signatures: ConsentSignatureView[];
  created_at: string;
}

export interface ReferralView {
  id: string;
  organization_id: string;
  branch_id: string;
  branch_name?: string | null;
  pet_id: string;
  pet_name?: string;
  species_name?: string | null;
  owner_name?: string | null;
  encounter_id: string;
  referred_to_name: string;
  referred_to_clinic: string | null;
  reason: string;
  clinical_summary: string;
  status: string;
  author_user_id: string;
  author_name?: string | null;
  created_at: string;
}

export interface DischargeSummaryView {
  id: string;
  organization_id: string;
  branch_id: string;
  branch_name?: string | null;
  pet_id: string;
  pet_name?: string;
  species_name?: string | null;
  owner_name?: string | null;
  encounter_id: string | null;
  admission_id: string | null;
  diagnosis_summary: string;
  home_care_instructions: string;
  medication_summary: string | null;
  follow_up_date: string | null;
  author_user_id: string;
  author_name?: string | null;
  finalized_at: string | null;
  is_shared_with_customer: boolean;
  created_at: string;
}

export interface VaccinationCreatedView {
  id: string;
  organization_id: string;
  branch_id: string;
  branch_name?: string | null;
  pet_id: string;
  pet_name?: string;
  species_name?: string | null;
  owner_name?: string | null;
  encounter_id: string | null;
  vaccine_name: string;
  manufacturer: string | null;
  batch_number: string | null;
  dose_description: string | null;
  administered_at: string;
  next_due_date: string | null;
  administered_by_user_id?: string | null;
  administered_by_name?: string | null;
  provenance: string;
  is_shared_with_customer: boolean;
  notes: string | null;
}

export interface ListEncountersQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  branch_name: string | null;
  pet_id: string;
  pet_name: string;
  species_name: string;
  owner_name: string | null;
  appointment_id: string | null;
  admission_id: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  deposit_paid_amount: string | null;
  status: string;
  occurred_at: Date;
  chief_complaint: string | null;
  author_user_id: string;
  author_name: string | null;
  finalized_at: Date | null;
  finalized_by_user_id: string | null;
  attestation_confirmed: boolean;
  voided_at: Date | null;
  void_reason: string | null;
  is_shared_with_customer: boolean;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export interface CreateEncounterQueryRow {
  id: string;
}

export interface CreateEncounterQueryRow2 {
  id: string;
  branch_id: string;
}

export interface AddObservationQueryRow {
  id: string;
  observation_type_id: string | null;
  code: string;
  display_name: string;
  value: string | null;
  value_text: string | null;
  unit: string | null;
  provenance: string;
  observed_at: Date;
  recorded_by: string;
}

export interface AddDiagnosisQueryRow {
  id: string;
  code: string;
  display_name: string;
}

export interface AddDiagnosisQueryRow2 {
  id: string;
  certainty: string;
  is_primary: boolean;
  notes: string | null;
  created_at: Date;
}

export interface CreateTreatmentPlanQueryRow {
  id: string;
  title: string;
  status: string;
  notes: string | null;
  currency_code: string;
  created_at: Date;
}

export interface CreateTreatmentPlanQueryRow2 {
  id: string;
  procedure_id: string | null;
  description: string;
  quantity: string;
  estimated_price: string;
  status: string;
}

export interface CreateTreatmentPlanQueryRow3 {
  estimated_total: string;
}

export interface UpdateTreatmentPlanQueryRow {
  id: string;
  status: string;
  notes: string | null;
}

export interface AddProcedureExecutionQueryRow {
  id: string;
  procedure_id: string | null;
  code: string | null;
  name: string;
  notes: string | null;
  performed_at: Date | null;
  performed_by: string | null;
  created_at: Date;
}

export interface VoidEncounterQueryRow {
  id: string;
  branch_id: string;
  status: string;
  version: number;
}

export interface AddAmendmentQueryRow {
  id: string;
  branch_id: string;
  pet_id: string;
  status: string;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
}

export interface AddAmendmentQueryRow2 {
  id: string;
  amendment_type: string;
  target_section: string | null;
  target_record_id: string | null;
  previous_value_snapshot: Record<string, unknown> | null;
  amended_content: string;
  reason: string;
  author_user_id: string;
  created_at: Date;
}

export interface CreateVaccinationQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  branch_name?: string | null;
  pet_id: string;
  pet_name?: string;
  species_name?: string | null;
  owner_name?: string | null;
  encounter_id: string | null;
  vaccine_name: string;
  manufacturer: string | null;
  batch_number: string | null;
  dose_description: string | null;
  administered_at: Date;
  next_due_date: Date | null;
  administered_by_user_id?: string | null;
  administered_by_name?: string | null;
  provenance: string;
  is_shared_with_customer?: boolean;
  notes: string | null;
}

export interface GetConsentByIdQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  customer_id: string;
  encounter_id: string | null;
  surgery_id: string | null;
  admission_id: string | null;
  title: string;
  rendered_content: string;
  status: string;
  signed_at: Date | null;
  created_at: Date;
}

export interface GetConsentByIdQueryRow2 {
  id: string;
  signer_name: string;
  signer_role: string;
  signature_method: string;
  signature_hash: string;
  signed_at: Date;
}

export interface SignConsentQueryRow {
  id: string;
  branch_id: string;
  status: string;
}

export interface CreateReferralQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  branch_name?: string | null;
  pet_id: string;
  pet_name?: string;
  species_name?: string | null;
  owner_name?: string | null;
  encounter_id: string;
  referred_to_name: string;
  referred_to_clinic: string | null;
  reason: string;
  clinical_summary: string;
  status: string;
  author_user_id: string;
  author_name?: string | null;
  created_at: Date;
}

export interface CreateDischargeSummaryQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  branch_name?: string | null;
  pet_id: string;
  pet_name?: string;
  species_name?: string | null;
  owner_name?: string | null;
  encounter_id: string | null;
  admission_id: string | null;
  diagnosis_summary: string;
  home_care_instructions: string;
  medication_summary: string | null;
  follow_up_date: Date | null;
  author_user_id: string;
  author_name?: string | null;
  finalized_at: Date | null;
  is_shared_with_customer: boolean;
  created_at: Date;
}

export interface LockMutableEncounterInTxQueryRow {
  id: string;
  branch_id: string;
  pet_id: string;
  status: string;
  version: number;
}

export interface LoadEncounterDetailInTxQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  branch_name: string | null;
  pet_id: string;
  pet_name: string;
  species_name: string;
  owner_name: string | null;
  appointment_id: string | null;
  admission_id: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  deposit_paid_amount: string | null;
  status: string;
  occurred_at: Date;
  chief_complaint: string | null;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  author_user_id: string;
  author_name: string | null;
  finalized_at: Date | null;
  finalized_by_user_id: string | null;
  finalization_note: string | null;
  attestation_confirmed: boolean;
  voided_at: Date | null;
  void_reason: string | null;
  is_shared_with_customer: boolean;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export interface LoadEncounterDetailInTxQueryRow2 {
  id: string;
  diagnosis_id: string;
  code: string;
  display_name: string;
  certainty: string;
  is_primary: boolean;
  notes: string | null;
  created_at: Date;
}

export interface LoadEncounterDetailInTxQueryRow3 {
  id: string;
  title: string;
  status: string;
  notes: string | null;
  estimated_total: string;
  currency_code: string;
  created_at: Date;
}

export interface LoadEncounterDetailInTxQueryRow4 {
  id: string;
  amendment_type: string;
  target_section: string | null;
  target_record_id: string | null;
  previous_value_snapshot: Record<string, unknown> | null;
  amended_content: string;
  reason: string;
  author_user_id: string;
  author_name: string | null;
  created_at: Date;
}

export interface LoadEncounterDetailInTxQueryRow5 {
  id: string;
  original_file_name: string;
  declared_mime_type: string;
  upload_status: string;
  is_locked_by_finalized_record: boolean;
  created_at: Date;
}
