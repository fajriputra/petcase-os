export type LabOrderPriority = 'ROUTINE' | 'URGENT' | 'STAT';

export type LabOrderStatus =
  'ORDERED' | 'SAMPLE_COLLECTED' | 'IN_ANALYSIS' | 'RESULT_READY' | 'VERIFIED' | 'CANCELLED';

export type LabSampleStatus = 'COLLECTED' | 'RECEIVED' | 'REJECTED';

export type LabResultFlag = 'NORMAL' | 'LOW' | 'HIGH' | 'CRITICAL';

export interface LabSampleView {
  id: string;
  lab_order_id: string;
  sample_code: string;
  sample_type: string;
  status: LabSampleStatus;
  notes: string | null;
  collected_at: string;
}

export interface LabResultView {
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

export interface LabOrderView {
  id: string;
  branch_id: string;
  order_number: string;
  pet_id: string;
  pet_name: string;
  encounter_id: string | null;
  panel_name: string;
  priority: LabOrderPriority;
  status: LabOrderStatus;
  clinical_notes: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
  samples: LabSampleView[];
  results: LabResultView[];
}

export interface CreateOrderQueryRow {
  id: string;
  name: string;
}

export interface VerifyOrderQueryRow {
  count: string;
}
