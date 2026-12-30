export type BloodUnitStatus = 'AVAILABLE' | 'RESERVED' | 'TRANSFUSED' | 'EXPIRED' | 'DISCARDED';
export type ImagingModality = 'XRAY' | 'USG' | 'CT' | 'MRI' | 'ENDOSCOPY';
export type LabDeviceProtocol = 'HL7' | 'ASTM';

export interface BloodBankUnitView {
  id: string;
  branch_id: string;
  unit_code: string;
  species_code: string;
  blood_type: string;
  component_type: string;
  volume_ml: number;
  donor_pet_name: string | null;
  collected_at: string;
  expires_at: string;
  status: BloodUnitStatus;
  notes: string | null;
}

export interface BloodTransfusionView {
  id: string;
  blood_unit_id: string;
  pet_id: string;
  admission_id: string | null;
  crossmatch_result: string;
  volume_administered_ml: number;
  reaction_notes: string | null;
  administered_by_user_id: string;
  started_at: string;
}

export interface IcuVentilatorLogView {
  id: string;
  admission_id: string;
  ventilation_mode: string;
  fio2_percent: string | null;
  peep_cmh2o: string | null;
  tidal_volume_ml: number | null;
  respiratory_rate: number | null;
  spo2_percent: string | null;
  etco2_mmhg: string | null;
  map_mmhg: string | null;
  notes: string | null;
  recorded_by_user_id: string;
  recorded_at: string;
}

export interface MedicalEquipmentView {
  id: string;
  asset_code: string;
  name: string;
  category: string;
  serial_number: string | null;
  manufacturer: string | null;
  calibration_interval_days: number;
  last_calibrated_at: string | null;
  next_calibration_due_at: string | null;
  status: string;
}

export interface EquipmentCalibrationView {
  id: string;
  equipment_id: string;
  calibrated_at: string;
  next_due_at: string;
  technician_name: string;
  certificate_number: string | null;
  result_status: string;
  notes: string | null;
  created_at: string;
}

export interface ImagingStudyView {
  id: string;
  pet_id: string;
  encounter_id: string | null;
  modality: ImagingModality;
  study_instance_uid: string;
  body_part: string;
  pacs_viewer_url: string | null;
  findings: string | null;
  impression: string | null;
  reported_by_user_id: string | null;
  reported_at: string | null;
  performed_at: string;
}

export interface ParsedDeviceResult {
  parameter_code: string;
  parameter_name: string;
  result_value: string;
  unit: string | null;
  reference_range: string | null;
  flag: 'NORMAL' | 'LOW' | 'HIGH' | 'CRITICAL';
}

export interface LabDeviceMessageView {
  id: string;
  lab_order_id: string | null;
  device_name: string;
  protocol: LabDeviceProtocol;
  raw_payload: string;
  parsed_results: ParsedDeviceResult[];
  imported_count: number;
  received_at: string;
}

export interface IngestLabDeviceMessageQueryRow {
  id: string;
  status: string;
}

export interface LockImagingStudyQueryRow {
  id: string;
  reported_at: Date | null;
}

export interface CheckActiveAdmissionQueryRow {
  id: string;
  status: string;
}

export interface SelectEntityIdQueryRow {
  id: string;
}
