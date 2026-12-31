export type HardwareDeviceCategory =
  | 'BARCODE_SCANNER'
  | 'THERMAL_PRINTER'
  | 'LABEL_PRINTER'
  | 'PET_SCALE'
  | 'LAB_ANALYZER_HL7'
  | 'RADIOLOGY_DICOM'
  | 'ICU_MONITOR';

export type HardwareConnectionMode =
  | 'BROWSER_PRINT'
  | 'HID_KEYBOARD'
  | 'WEB_USB'
  | 'WEB_SERIAL'
  | 'LOCAL_BRIDGE_LAN'
  | 'HL7_TCP'
  | 'DICOM_CSTORE';

export type HardwareLiveStatus = 'ONLINE' | 'READY' | 'CONFIGURED' | 'OFFLINE' | 'ERROR';

export interface HardwareDeviceConfig {
  paper_width_mm?: number;
  cash_drawer_kick?: boolean;
  auto_print_pos?: boolean;
  label_protocol?: string;
  label_width_mm?: number;
  label_height_mm?: number;
  baud_rate?: number;
  unit?: string;
  lan_host?: string;
  lan_port?: number;
  hl7_port?: number;
  hl7_sender_id?: string;
  dicom_ae_title?: string;
  dicom_port?: number;
  orthanc_url?: string;
  barcode_suffix_enter?: boolean;
}

export interface BranchHardwareDevice {
  id: string;
  organization_id: string;
  branch_id: string;
  code: string;
  name: string;
  category: HardwareDeviceCategory;
  connection_mode: HardwareConnectionMode;
  station_label: string | null;
  vendor_model: string | null;
  config: HardwareDeviceConfig;
  is_default_for_category: boolean;
  is_active: boolean;
  status: string;
  live_status: HardwareLiveStatus;
  last_heartbeat_at: string | null;
  last_test_at: string | null;
  last_test_result: string | null;
  created_at: string;
  updated_at: string;
}

export interface BranchBridgeToken {
  id: string;
  label: string;
  token_prefix: string;
  is_active: boolean;
  online: boolean;
  last_seen_at: string | null;
  last_bridge_version: string | null;
  last_bridge_host: string | null;
  created_at: string;
}

export interface HardwareDevicesSummary {
  total: number;
  online_or_ready: number;
  offline: number;
  active_bridges: number;
}

export interface HardwareDevicesListResponse {
  organization_id: string;
  branch_id: string;
  allowed_categories?: HardwareDeviceCategory[];
  summary: HardwareDevicesSummary;
  devices: BranchHardwareDevice[];
  bridge_tokens: BranchBridgeToken[];
}

export interface HardwareDeviceTestResult {
  ok: boolean;
  device_id: string;
  event_type: string;
  summary: string;
  preview: Record<string, unknown>;
  tested_at: string;
}

export interface HardwareDeviceEventItem {
  id: string;
  event_type: string;
  status: string;
  payload_summary: string | null;
  created_at: string;
}

export interface CreatedBridgeTokenResponse {
  id: string;
  label: string;
  token_prefix: string;
  plain_token: string;
  organization_id: string;
  branch_id: string;
  env_snippet: string;
  created_at: string;
}

export interface CreateHardwareDevicePayload {
  code?: string;
  name: string;
  category: HardwareDeviceCategory;
  connection_mode: HardwareConnectionMode;
  station_label?: string;
  vendor_model?: string;
  config?: HardwareDeviceConfig;
  is_default_for_category?: boolean;
  is_active?: boolean;
}

export interface UpdateHardwareDevicePayload {
  name?: string;
  connection_mode?: HardwareConnectionMode;
  station_label?: string;
  vendor_model?: string;
  config?: HardwareDeviceConfig;
  is_default_for_category?: boolean;
  is_active?: boolean;
}
