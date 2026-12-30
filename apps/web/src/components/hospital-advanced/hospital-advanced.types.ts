import type { HospitalAdvancedTabId } from './hospital-advanced.constants';

export interface BloodUnitItem {
  id: string;
  unit_code: string;
  species_code: string;
  blood_type: string;
  component_type: string;
  volume_ml: number;
  donor_pet_name: string | null;
  collected_at?: string;
  expires_at: string;
  status: string;
  notes: string | null;
}

export interface IcuLogItem {
  id: string;
  admission_id: string;
  ventilation_mode: string;
  fio2_percent: string | null;
  peep_cmh2o: string | null;
  tidal_volume_ml?: number | null;
  respiratory_rate?: number | null;
  spo2_percent: string | null;
  etco2_mmhg: string | null;
  map_mmhg?: string | null;
  notes?: string | null;
  recorded_at: string;
}

export interface MedicalEquipmentItem {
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

export interface EquipmentCalibrationItem {
  id: string;
  equipment_id: string;
  calibrated_at: string;
  next_due_at: string;
  technician_name: string;
  certificate_number: string | null;
  result_status: 'PASS' | 'FAIL' | 'CONDITIONAL' | string;
  notes: string | null;
  created_at: string;
}

export interface ImagingStudyItem {
  id: string;
  pet_id?: string;
  modality: string;
  study_instance_uid: string;
  body_part: string;
  pacs_viewer_url: string | null;
  findings: string | null;
  impression: string | null;
  reported_at: string | null;
  performed_at: string;
}

export interface LabDeviceMsgItem {
  id: string;
  device_name: string;
  protocol: string;
  imported_count: number;
  parsed_results: Array<{
    parameter_code: string;
    result_value: string;
    unit: string | null;
    flag: string;
  }>;
  received_at: string;
}

export interface HospitalAdvancedInnerProps {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
  section?: HospitalAdvancedTabId;
}
