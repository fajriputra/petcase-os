export interface ObservationItem {
  id: string;
  code: string;
  display_name: string;
  value: string | null;
  value_text: string | null;
  unit: string | null;
  provenance: string;
  observed_at: string;
}

export interface EncounterDiagnosisItem {
  id: string;
  diagnosis_id: string;
  code: string;
  display_name: string;
  certainty: string;
  is_primary: boolean;
  notes: string | null;
}

export interface TreatmentPlanItem {
  id: string;
  title: string;
  status: string;
  estimated_total: string;
  currency_code: string;
  items: { id: string; description: string; quantity: string; estimated_price: string }[];
}

export interface ProcedureExecutionItem {
  id: string;
  code: string | null;
  name: string;
  notes: string | null;
  performed_at: string | null;
}

export interface MedicalAmendmentItem {
  id: string;
  amendment_type: string;
  target_section: string | null;
  previous_value_snapshot: Record<string, unknown> | null;
  amended_content: string;
  reason: string;
  author_name: string | null;
  created_at: string;
}

export interface EncounterSummaryItem {
  id: string;
  branch_id: string;
  branch_name: string | null;
  pet_id: string;
  pet_name: string;
  species_name: string;
  owner_name: string | null;
  status: string;
  occurred_at: string;
  chief_complaint: string | null;
  author_name: string | null;
  finalized_at: string | null;
  attestation_confirmed: boolean;
  voided_at: string | null;
  void_reason: string | null;
  version: number;
}

export interface EncounterDetailPayload extends EncounterSummaryItem {
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  finalization_note: string | null;
  observations: ObservationItem[];
  diagnoses: EncounterDiagnosisItem[];
  treatment_plans: TreatmentPlanItem[];
  procedures: ProcedureExecutionItem[];
  amendments: MedicalAmendmentItem[];
  attachments: {
    id: string;
    original_file_name: string;
    declared_mime_type: string;
    upload_status: string;
    is_locked_by_finalized_record: boolean;
  }[];
}

export interface EncounterSoapEditorProps {
  orgId: string;
  branchId: string | undefined;
  encounter: EncounterDetailPayload;
  canDraft: boolean;
  canFinalize: boolean;
}
