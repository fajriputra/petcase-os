export * from './boarding.types';

export interface GroomingChecklistView {
  id: string;
  grooming_booking_id: string;
  phase: string;
  items_json: Record<string, unknown> | unknown[];
  notes: string | null;
  photo_file_asset_id: string | null;
  photo_caption: string | null;
  created_at: string;
}

export interface GroomingStatusPhotoView {
  checklist_id: string;
  phase: string;
  file_asset_id: string;
  caption: string | null;
  notes: string | null;
  created_at: string;
}

export interface GroomingBookingView {
  id: string;
  organization_id: string;
  branch_id: string;
  customer_id: string;
  customer_name?: string;
  pet_id: string;
  pet_name?: string;
  service_id: string;
  service_name?: string;
  service_duration_minutes?: number;
  service_default_price?: string;
  station_resource_id: string | null;
  station_name?: string | null;
  groomer_user_id: string | null;
  groomer_name?: string | null;
  status: string;
  scheduled_starts_at: string;
  scheduled_ends_at: string;
  intake_condition_note: string | null;
  completion_notes: string | null;
  deposit_paid_amount: string;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  checklists?: GroomingChecklistView[];
  status_photos?: GroomingStatusPhotoView[];
}

export interface GroomingServicePackageView {
  id: string;
  code: string;
  name: string;
  category: string;
  duration_minutes: number;
  default_price: string;
  currency_code: string;
  is_active: boolean;
}

export interface GroomingStaffOptionView {
  user_id: string;
  full_name: string;
  email: string;
}

export interface ListGroomingBookingsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  customer_id: string;
  customer_name: string;
  pet_id: string;
  pet_name: string;
  service_id: string;
  service_name: string;
  service_duration_minutes: number;
  service_default_price: string;
  station_resource_id: string | null;
  station_name: string | null;
  groomer_user_id: string | null;
  groomer_name: string | null;
  status: string;
  scheduled_starts_at: Date;
  scheduled_ends_at: Date;
  intake_condition_note: string | null;
  completion_notes: string | null;
  deposit_paid_amount: string;
  invoice_id: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export interface GroomingServiceCheckRow {
  id: string;
  category: string;
  is_active: boolean;
}

export interface GroomingBranchPolicyRow {
  timezone: string | null;
  is_24_hours: boolean;
  max_daily_grooming_bookings: number | null;
}

export interface GroomingBranchHolidayRow {
  name: string;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
}

export interface GroomingBranchOperatingHourRow {
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
}

export interface GroomingDailyQuotaCountRow {
  total: number;
}

export interface GroomingBookingForUpdateRow {
  id: string;
  customer_id: string;
  pet_id: string;
  pet_name: string;
  service_id: string;
  station_resource_id: string | null;
  groomer_user_id: string | null;
  status: string;
  scheduled_starts_at: Date;
  scheduled_ends_at: Date;
  intake_condition_note: string | null;
  completion_notes: string | null;
  deposit_paid_amount: string;
  invoice_id: string | null;
  version: number;
}

export interface GroomingCalendarCancelContextRow {
  id: string;
  scheduled_starts_at: Date;
  scheduled_ends_at: Date;
  version: number;
  pet_name: string;
  service_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_portal_user_id: string | null;
  groomer_user_id: string | null;
  groomer_email: string | null;
  groomer_name: string | null;
}

export interface GroomingOverlapCheckRow {
  id: string;
  station_conflict: boolean;
  groomer_conflict: boolean;
}

export interface CreateGroomingBookingQueryRow {
  id: string;
}

export interface GetGroomingBookingInTxQueryRow {
  id: string;
  grooming_booking_id: string;
  phase: string;
  items_json: Record<string, unknown>;
  notes: string | null;
  photo_file_asset_id: string | null;
  photo_caption: string | null;
  created_at: Date;
}

export interface TransitionGroomingStatusQueryRow {
  status: string;
  version: number;
  pet_id: string;
}

export interface AddGroomingChecklistBookingRow {
  id: string;
  pet_id: string;
  status: string;
}
