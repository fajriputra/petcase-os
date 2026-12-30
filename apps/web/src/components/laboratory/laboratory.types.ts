export type LabOrderPriority = 'ROUTINE' | 'URGENT' | 'STAT';

export type LabOrderStatus =
  'ORDERED' | 'SAMPLE_COLLECTED' | 'IN_ANALYSIS' | 'RESULT_READY' | 'VERIFIED' | 'CANCELLED';

export type LabSampleStatus = 'COLLECTED' | 'RECEIVED' | 'REJECTED';
export type LabResultFlag = 'NORMAL' | 'LOW' | 'HIGH' | 'CRITICAL';

export interface LabSampleItem {
  id: string;
  lab_order_id: string;
  sample_code: string;
  sample_type: string;
  status: LabSampleStatus;
  notes: string | null;
  collected_at: string;
}

export interface LabResultItem {
  id: string;
  lab_order_id: string;
  parameter_code: string;
  parameter_name: string;
  result_value: string;
  unit: string | null;
  reference_range: string | null;
  flag: LabResultFlag;
  notes: string | null;
  recorded_at: string;
}

export interface LabOrderItem {
  id: string;
  branch_id: string;
  org_name?: string | null;
  org_logo_url?: string | null;
  branch_name?: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  ordered_by_name?: string | null;
  verified_by_name?: string | null;
  order_number: string;
  pet_id: string;
  pet_name: string;
  encounter_id: string | null;
  panel_name: string;
  priority: LabOrderPriority;
  status: LabOrderStatus;
  clinical_notes: string | null;
  invoice_id?: string | null;
  invoice_number?: string | null;
  invoice_status?: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
  samples: LabSampleItem[];
  results: LabResultItem[];
}
