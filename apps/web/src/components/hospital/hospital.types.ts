export interface HospitalBedItem {
  id: string;
  room_id: string;
  code: string;
  daily_rate: string | null;
  is_active: boolean;
  is_occupied: boolean;
  active_admission_id: string | null;
  active_pet_name: string | null;
}

export interface HospitalRoomItem {
  id: string;
  ward_id: string;
  code: string;
  name: string;
  max_beds: number | null;
  is_active: boolean;
  beds: HospitalBedItem[];
}

export interface HospitalWardItem {
  id: string;
  code: string;
  name: string;
  is_isolation: boolean;
  max_rooms: number | null;
  is_active: boolean;
  rooms: HospitalRoomItem[];
}

export interface AdmissionListItem {
  id: string;
  pet_id: string;
  pet_name?: string;
  status: string;
  acuity_level: string;
  admitted_at: string;
  discharged_at: string | null;
  reason: string | null;
  version: number;
  active_bed_id?: string | null;
  active_bed_code?: string | null;
  active_ward_name?: string | null;
  invoice_id?: string | null;
  invoice_number?: string | null;
  invoice_status?: string | null;
}

export interface AdmissionDetailItem extends AdmissionListItem {
  branch_id?: string;
  org_name?: string | null;
  org_logo_url?: string | null;
  branch_name?: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  attending_doctor_name?: string | null;
  nurse_name?: string | null;
  bed_assignments: Array<{
    id: string;
    bed_id: string;
    bed_code?: string;
    ward_name?: string;
    assigned_at: string;
    released_at: string | null;
    transfer_reason: string | null;
  }>;
  monitorings: Array<{
    id: string;
    observation_code: string;
    numeric_value: string | null;
    text_value: string | null;
    unit: string | null;
    observed_at: string;
  }>;
  nursing_notes: Array<{
    id: string;
    content: string;
    author_name?: string | null;
    recorded_at: string;
  }>;
  doctor_rounds: Array<{
    id: string;
    assessment: string;
    plan_update: string | null;
    author_name?: string | null;
    rounded_at: string;
  }>;
  handovers: Array<{
    id: string;
    summary: string;
    pending_tasks: string | null;
    handed_over_at: string;
  }>;
  feeding_schedules: Array<{
    id: string;
    diet_description: string;
    amount_notes: string | null;
    frequency_notes: string;
  }>;
  fluid_therapies: Array<{
    id: string;
    fluid_type: string;
    rate_ml_per_hour: string | null;
    volume_ml: string | null;
    started_at: string;
  }>;
}

export interface EmergencyCaseItem {
  id: string;
  pet_id: string;
  pet_name?: string;
  arrival_at: string;
  chief_complaint: string;
  acuity_level: string;
  status: string;
  invoice_id?: string | null;
  invoice_number?: string | null;
  invoice_status?: string | null;
  triages?: Array<{
    id: string;
    acuity_level: string;
    notes: string | null;
    assessed_at: string;
  }>;
}

export interface AdmissionDetailPanelProps {
  orgId: string;
  orgSlug?: string;
  branchId: string | undefined;
  admissionId: string;
  canRecordCare: boolean;
  canManageAdmission: boolean;
  canIssueInvoice?: boolean;
  canRecordPayment?: boolean;
  canReadInvoice?: boolean;
}
