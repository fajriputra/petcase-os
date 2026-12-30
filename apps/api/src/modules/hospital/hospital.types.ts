export interface BedView {
  id: string;
  room_id: string;
  code: string;
  daily_rate: string | null;
  is_active: boolean;
  is_occupied: boolean;
  active_admission_id: string | null;
  active_pet_name: string | null;
}

export interface RoomView {
  id: string;
  ward_id: string;
  code: string;
  name: string;
  max_beds: number | null;
  is_active: boolean;
  beds: BedView[];
}

export interface WardView {
  id: string;
  organization_id: string;
  branch_id: string;
  code: string;
  name: string;
  is_isolation: boolean;
  max_rooms: number | null;
  is_active: boolean;
  rooms: RoomView[];
}

export interface BedAssignmentView {
  id: string;
  admission_id: string;
  bed_id: string;
  bed_code?: string;
  room_name?: string;
  ward_name?: string;
  assigned_at: string;
  released_at: string | null;
  transfer_reason: string | null;
}

export interface PatientMonitoringView {
  id: string;
  admission_id: string;
  observation_code: string;
  numeric_value: string | null;
  text_value: string | null;
  unit: string | null;
  observed_at: string;
  recorded_by: string;
  created_at: string;
}

export interface NursingNoteView {
  id: string;
  admission_id: string;
  author_user_id: string;
  content: string;
  recorded_at: string;
}

export interface DoctorRoundView {
  id: string;
  admission_id: string;
  author_user_id: string;
  assessment: string;
  plan_update: string | null;
  rounded_at: string;
}

export interface HandoverView {
  id: string;
  admission_id: string;
  from_user_id: string;
  to_user_id: string | null;
  summary: string;
  pending_tasks: string | null;
  handed_over_at: string;
}

export interface FeedingScheduleView {
  id: string;
  admission_id: string;
  diet_description: string;
  amount_notes: string | null;
  frequency_notes: string;
  is_active: boolean;
  created_at: string;
}

export interface FluidTherapyView {
  id: string;
  admission_id: string;
  fluid_type: string;
  rate_ml_per_hour: string | null;
  volume_ml: string | null;
  started_at: string;
  ended_at: string | null;
  recorded_by_user_id: string;
  notes: string | null;
}

export interface AdmissionView {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name?: string;
  attending_user_id: string | null;
  status: string;
  acuity_level: string;
  admitted_at: string;
  discharged_at: string | null;
  reason: string | null;
  version: number;
  active_bed_id?: string | null;
  active_bed_code?: string | null;
  active_ward_id?: string | null;
  active_ward_name?: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  created_at: string;
  updated_at: string;
  bed_assignments?: BedAssignmentView[];
  monitorings?: PatientMonitoringView[];
  nursing_notes?: NursingNoteView[];
  doctor_rounds?: DoctorRoundView[];
  handovers?: HandoverView[];
  feeding_schedules?: FeedingScheduleView[];
  fluid_therapies?: FluidTherapyView[];
}

export interface TriageAssessmentView {
  id: string;
  emergency_case_id: string;
  acuity_level: string;
  vitals_summary: Record<string, unknown> | null;
  notes: string | null;
  assessed_by_user_id: string;
  assessed_at: string;
}

export interface EmergencyCaseView {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name?: string;
  admission_id: string | null;
  arrival_at: string;
  chief_complaint: string;
  acuity_level: string;
  status: string;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  created_at: string;
  updated_at: string;
  triages?: TriageAssessmentView[];
}

export interface ListWardsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  code: string;
  name: string;
  is_isolation: boolean;
  max_rooms: number | null;
  is_active: boolean;
}

export interface ListWardsQueryRow2 {
  id: string;
  ward_id: string;
  code: string;
  name: string;
  max_beds: number | null;
  is_active: boolean;
}

export interface ListWardsQueryRow3 {
  id: string;
  room_id: string;
  code: string;
  daily_rate: string | null;
  is_active: boolean;
  active_admission_id: string | null;
  active_pet_name: string | null;
}

export interface CreateRoomQueryRow {
  id: string;
}

export interface ParentWardCapacityRow {
  id: string;
  code: string;
  max_rooms: number | null;
}

export interface ParentRoomCapacityRow {
  id: string;
  code: string;
  max_beds: number | null;
}

export interface FacilityCountRow {
  count: number;
}

export interface ExistsFlagRow {
  exists_flag: number;
}

export interface DuplicateFacilityNameCodeRow {
  id: string;
  code: string;
  name: string;
}

export interface DuplicateBedCodeRow {
  id: string;
  code: string;
}

export interface LockRoomForUpdateQueryRow {
  id: string;
  ward_id: string;
}

export interface LockBedForUpdateQueryRow {
  id: string;
  room_id: string;
  has_active_assignment: boolean;
}

export interface LockAdmissionForMutationRow {
  id: string;
  pet_id: string;
  status: string;
  version: number;
}

export interface CheckAdmissionDependenciesRow {
  has_clinical_dependencies: boolean;
  has_monitorings: boolean;
  has_handovers: boolean;
  has_icu_logs: boolean;
  has_active_invoice: boolean;
}

export interface LockEmergencyCaseRow {
  id: string;
  pet_id: string;
  pet_name: string;
  status: string;
}

export interface CreateBedQueryRow {
  id: string;
  room_id: string;
  code: string;
  daily_rate: string | null;
  is_active: boolean;
}

export interface FacilityOccupancyCheckRow {
  has_active_occupancy: boolean;
  has_any_assignment: boolean;
}

export interface LockBedForDeleteQueryRow {
  id: string;
  has_active_assignment: boolean;
  has_any_assignment: boolean;
}

export interface ListAdmissionsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name: string;
  attending_user_id: string | null;
  status: string;
  acuity_level: string;
  admitted_at: Date;
  discharged_at: Date | null;
  reason: string | null;
  version: number;
  active_bed_id: string | null;
  active_bed_code: string | null;
  active_ward_id: string | null;
  active_ward_name: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface GetAdmissionInTxQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name: string;
  attending_user_id: string | null;
  status: string;
  acuity_level: string;
  admitted_at: Date;
  discharged_at: Date | null;
  reason: string | null;
  version: number;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface GetAdmissionInTxQueryRow2 {
  id: string;
  admission_id: string;
  bed_id: string;
  bed_code: string;
  room_name: string;
  ward_name: string;
  ward_id: string;
  assigned_at: Date;
  released_at: Date | null;
  transfer_reason: string | null;
}

export interface GetAdmissionInTxQueryRow3 {
  id: string;
  admission_id: string;
  observation_code: string;
  numeric_value: string | null;
  text_value: string | null;
  unit: string | null;
  observed_at: Date;
  recorded_by: string;
  created_at: Date;
}

export interface GetAdmissionInTxQueryRow4 {
  id: string;
  admission_id: string;
  author_user_id: string;
  content: string;
  recorded_at: Date;
}

export interface GetAdmissionInTxQueryRow5 {
  id: string;
  admission_id: string;
  author_user_id: string;
  assessment: string;
  plan_update: string | null;
  rounded_at: Date;
}

export interface GetAdmissionInTxQueryRow6 {
  id: string;
  admission_id: string;
  from_user_id: string;
  to_user_id: string | null;
  summary: string;
  pending_tasks: string | null;
  handed_over_at: Date;
}

export interface GetAdmissionInTxQueryRow7 {
  id: string;
  admission_id: string;
  diet_description: string;
  amount_notes: string | null;
  frequency_notes: string;
  is_active: boolean;
  created_at: Date;
}

export interface GetAdmissionInTxQueryRow8 {
  id: string;
  admission_id: string;
  fluid_type: string;
  rate_ml_per_hour: string | null;
  volume_ml: string | null;
  started_at: Date;
  ended_at: Date | null;
  recorded_by_user_id: string;
  notes: string | null;
}

export interface UpdateAdmissionStatusQueryRow {
  status: string;
  version: number;
}

export interface AssignOrTransferBedQueryRow {
  status: string;
}

export interface AssignOrTransferBedQueryRow2 {
  id: string;
  admission_id: string;
  bed_id: string;
  assigned_at: Date;
  released_at: Date | null;
  transfer_reason: string | null;
}

export interface DischargeAdmissionQueryRow {
  status: string;
  version: number;
  pet_id: string;
}

export interface ListEmergencyCasesQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  pet_name: string;
  admission_id: string | null;
  arrival_at: Date;
  chief_complaint: string;
  acuity_level: string;
  status: string;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface ListEmergencyCasesQueryRow2 {
  id: string;
  emergency_case_id: string;
  acuity_level: string;
  vitals_summary: Record<string, unknown> | null;
  notes: string | null;
  assessed_by_user_id: string;
  assessed_at: Date;
}

export interface CreateEmergencyCaseQueryRow {
  id: string;
  name: string;
}

export interface CreateEmergencyCaseQueryRow2 {
  id: string;
  organization_id: string;
  branch_id: string;
  pet_id: string;
  admission_id: string | null;
  arrival_at: Date;
  chief_complaint: string;
  acuity_level: string;
  status: string;
  created_at: Date;
  updated_at: Date;
}

export interface UpdateEmergencyCaseQueryRow extends CreateEmergencyCaseQueryRow2 {
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
}
