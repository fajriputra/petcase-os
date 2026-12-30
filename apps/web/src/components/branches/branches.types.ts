export interface BranchRow {
  id: string;
  code: string;
  name: string;
  address?: string | null;
  phone: string | null;
  emergency_phone?: string | null;
  timezone?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  province_code?: string | null;
  city_code?: string | null;
  district_code?: string | null;
  village_code?: string | null;
  postal_code?: string | null;
  biteship_area_id?: string | null;
  is_24_hours: boolean;
  is_emergency_ready: boolean;
  max_daily_grooming_bookings?: number | null;
  static_qris_file_asset_id: string | null;
  static_qris_merchant_name: string | null;
  is_active: boolean;
  is_primary?: boolean;
}

export interface OperatingHourRow {
  day_of_week: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
}

export interface BranchHolidayRow {
  id: string;
  holiday_date: string;
  name: string;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
}
