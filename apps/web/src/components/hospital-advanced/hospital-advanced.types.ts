export interface BloodUnitItem {
  id: string;
  unit_code: string;
  species_code: string;
  blood_type: string;
  component_type: string;
  volume_ml: number;
  expires_at: string;
  status: string;
}

export interface IcuLogItem {
  id: string;
  admission_id: string;
  ventilation_mode: string;
  fio2_percent: string | null;
  peep_cmh2o: string | null;
  spo2_percent: string | null;
  etco2_mmhg: string | null;
  recorded_at: string;
}

export interface MedicalEquipmentItem {
  id: string;
  asset_code: string;
  name: string;
  category: string;
  last_calibrated_at: string | null;
  next_calibration_due_at: string | null;
  status: string;
}

export interface ImagingStudyItem {
  id: string;
  modality: string;
  study_instance_uid: string;
  body_part: string;
  pacs_viewer_url: string | null;
  findings: string | null;
  impression: string | null;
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
}
