export interface BranchRow {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  is_24_hours: boolean;
  is_emergency_ready: boolean;
  static_qris_file_asset_id: string | null;
  static_qris_merchant_name: string | null;
  is_active: boolean;
}

export interface OperatingHourRow {
  day_of_week: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
}
