export interface SurgeryListItem {
  id: string;
  pet_id: string;
  pet_name?: string;
  status: string;
  procedure_name: string;
  scheduled_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  notes?: string | null;
  invoice_id?: string | null;
  invoice_number?: string | null;
  invoice_status?: string | null;
  version: number;
}

export interface SurgeryDetailItem extends SurgeryListItem {
  branch_id?: string;
  org_name?: string | null;
  org_logo_url?: string | null;
  branch_name?: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  surgeon_name?: string | null;
  anesthetist_name?: string | null;
  notes: string | null;
  signed_consents_count?: number;
  team_members: Array<{
    id: string;
    user_id: string;
    user_name?: string;
    role_in_surgery: string;
  }>;
  checklists: Array<{ id: string; phase: string; completed_at: string }>;
  anesthesia_records: Array<{
    id: string;
    protocol_summary: string;
    complications?: string | null;
    finalized_at: string | null;
    observations: Array<{
      id: string;
      metric_code: string;
      numeric_value: string | null;
      unit: string | null;
      observed_at: string;
    }>;
  }>;
  surgical_notes: Array<{
    id: string;
    findings: string;
    procedure_steps: string;
    closure_notes?: string | null;
    finalized_at: string | null;
  }>;
  recovery_records: Array<{
    id: string;
    status_summary: string;
    pain_score_notes: string | null;
    recorded_at: string;
  }>;
  material_usages: Array<{
    id: string;
    product_variant_id: string;
    quantity: string;
    created_at: string;
  }>;
}
