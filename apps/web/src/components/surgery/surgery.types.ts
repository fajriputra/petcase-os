export interface SurgeryListItem {
  id: string;
  pet_id: string;
  pet_name?: string;
  status: string;
  procedure_name: string;
  scheduled_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  version: number;
}

export interface SurgeryDetailItem extends SurgeryListItem {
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
