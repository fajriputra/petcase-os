export interface BoardingZoneView {
  id: string;
  organization_id: string;
  branch_id: string;
  code: string;
  name: string;
  description: string | null;
  max_rooms: number | null;
  is_active: boolean;
  room_count: number;
  active_room_count: number;
  occupied_room_count: number;
  available_room_count: number;
  created_at: string;
  updated_at: string;
}

export interface ListBoardingZonesQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  code: string;
  name: string;
  description: string | null;
  max_rooms: number | null;
  is_active: boolean;
  room_count: number;
  active_room_count: number;
  occupied_room_count: number;
  available_room_count: number;
  created_at: Date;
  updated_at: Date;
}

export interface BoardingZoneRow {
  id: string;
  organization_id: string;
  branch_id: string;
  code: string;
  name: string;
  description: string | null;
  max_rooms: number | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface BoardingZoneUsageStatsRow {
  room_count: number;
  active_room_count: number;
  occupied_room_count: number;
  available_room_count: number;
  deleted_room_count: number;
}

export interface BoardingRoomView {
  id: string;
  organization_id: string;
  branch_id: string;
  zone_id: string | null;
  zone_code?: string | null;
  zone_name?: string | null;
  zone_max_rooms?: number | null;
  code: string;
  name: string;
  room_tier: string;
  daily_rate: string;
  currency_code: string;
  is_active: boolean;
  is_occupied?: boolean;
  active_stay_id?: string | null;
  active_pet_name?: string | null;
  occupied_by_pet_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ListBoardingRoomsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  zone_id: string | null;
  zone_code: string | null;
  zone_name: string | null;
  zone_max_rooms: number | null;
  code: string;
  name: string;
  room_tier: string;
  daily_rate: string;
  currency_code: string;
  is_active: boolean;
  active_stay_id: string | null;
  active_pet_name: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface BoardingRoomForUpdateRow {
  id: string;
  organization_id: string;
  branch_id: string;
  zone_id: string | null;
  code: string;
  name: string;
  room_tier: string;
  daily_rate: string;
  currency_code: string;
  is_active: boolean;
}

export interface BoardingRoomStayStatsRow {
  has_active_stay: boolean;
  has_any_stay: boolean;
}

export interface BoardingDepositInfo {
  require_deposit: boolean;
  deposit_amount: string;
  deposit_paid_amount: string;
  deposit_status: 'NOT_REQUIRED' | 'PENDING' | 'PAID';
  payment_method: string | null;
  paid_at: string | null;
  reference_note: string | null;
}

export interface BoardingDepositMetaRow {
  reservation_id: string;
  metadata: Record<string, unknown> | null;
}

export interface BoardingReservationView {
  id: string;
  organization_id: string;
  branch_id: string;
  customer_id: string;
  customer_name?: string;
  pet_id: string;
  pet_name?: string;
  status: string;
  planned_check_in: string;
  planned_check_out: string;
  feeding_instructions: string | null;
  medication_instructions: string | null;
  special_notes: string | null;
  deposit_status?: BoardingDepositInfo['deposit_status'];
  deposit_amount?: string;
  deposit_paid_amount?: string;
  deposit?: BoardingDepositInfo;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ListBoardingReservationsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  customer_id: string;
  customer_name: string;
  pet_id: string;
  pet_name: string;
  status: string;
  planned_check_in: Date;
  planned_check_out: Date;
  feeding_instructions: string | null;
  medication_instructions: string | null;
  special_notes: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export interface BoardingReservationForUpdateRow {
  id: string;
  customer_id: string;
  pet_id: string;
  status: string;
  planned_check_in: Date;
  planned_check_out: Date;
  feeding_instructions: string | null;
  medication_instructions: string | null;
  special_notes: string | null;
  version: number;
}

export interface BoardingDailyLogView {
  id: string;
  boarding_stay_id: string;
  log_date: string;
  appetite_notes: string | null;
  activity_notes: string | null;
  medication_given_notes: string | null;
  is_shared_with_customer: boolean;
  recorded_by_user_id: string;
  created_at: string;
}

export interface BoardingRoomTierRow {
  id: string;
  organization_id: string;
  branch_id: string | null;
  code: string;
  name: string;
  description: string | null;
  default_daily_rate: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: Date;
}

export interface BoardingRoomTierView {
  id: string | null;
  code: string;
  name: string;
  description: string | null;
  default_daily_rate: string | null;
  is_custom: boolean;
}

export interface DeleteBoardingRoomTierRow {
  id: string;
}

export interface BoardingStayView {
  id: string;
  organization_id: string;
  branch_id: string;
  reservation_id: string;
  customer_id?: string;
  customer_name?: string;
  pet_id: string;
  pet_name?: string;
  boarding_facility_room_id: string;
  room_code?: string;
  room_name?: string;
  room_tier?: string;
  daily_rate?: string;
  currency_code?: string;
  zone_id?: string | null;
  zone_name?: string | null;
  checked_in_at: string;
  checked_out_at: string | null;
  check_in_assessment: string | null;
  check_out_notes?: string | null;
  invoice_id?: string | null;
  invoice_number?: string | null;
  daily_logs_count?: number;
  deposit_paid_amount?: string;
  deposit_status?: BoardingDepositInfo['deposit_status'];
  created_at: string;
  updated_at: string;
  daily_logs?: BoardingDailyLogView[];
}

export type BoardingCheckoutInvoiceStatus = 'ISSUED' | 'PARTIALLY_PAID' | 'PAID';

export interface BoardingCheckOutResultView extends BoardingStayView {
  nights_stayed: number;
  estimated_total: string;
  deposit_applied: string;
  paid_now_amount: string;
  invoice_status: BoardingCheckoutInvoiceStatus | null;
}

export interface CheckInBoardingReservationQueryRow {
  status: string;
  version: number;
  pet_id: string;
}

export interface CheckInBoardingReservationQueryRow2 {
  id: string;
  code: string;
  name: string;
  room_tier: string;
  daily_rate: string;
  currency_code: string;
  zone_id: string | null;
  zone_name: string | null;
}

export interface CheckInBoardingReservationQueryRow3 {
  id: string;
  organization_id: string;
  branch_id: string;
  reservation_id: string;
  pet_id: string;
  boarding_facility_room_id: string;
  checked_in_at: Date;
  checked_out_at: Date | null;
  check_in_assessment: string | null;
  check_out_notes: string | null;
  invoice_id: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface ListBoardingStaysQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  reservation_id: string;
  customer_id: string;
  customer_name: string;
  pet_id: string;
  pet_name: string;
  boarding_facility_room_id: string;
  room_code: string;
  room_name: string;
  room_tier: string;
  daily_rate: string;
  currency_code: string;
  zone_id: string | null;
  zone_name: string | null;
  checked_in_at: Date;
  checked_out_at: Date | null;
  check_in_assessment: string | null;
  check_out_notes: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  daily_logs_count: number;
  created_at: Date;
  updated_at: Date;
}

export interface ListBoardingStaysQueryRow2 {
  id: string;
  boarding_stay_id: string;
  log_date: Date;
  appetite_notes: string | null;
  activity_notes: string | null;
  medication_given_notes: string | null;
  is_shared_with_customer: boolean;
  recorded_by_user_id: string;
  created_at: Date;
}

export interface CheckOutBoardingStayForUpdateRow {
  id: string;
  reservation_id: string;
  customer_id: string;
  pet_id: string;
  pet_name: string;
  boarding_facility_room_id: string;
  room_code: string;
  room_name: string;
  room_tier: string;
  daily_rate: string;
  currency_code: string;
  zone_id: string | null;
  zone_name: string | null;
  checked_in_at: Date;
  checked_out_at: Date | null;
  invoice_id: string | null;
}

export interface InsertedBoardingInvoiceRow {
  id: string;
  invoice_number: string;
}

export interface InsertedBoardingPaymentRow {
  id: string;
}

export interface OpenBoardingCashSessionRow {
  id: string;
}

export interface BoardingZoneCheckInLockRow {
  id: string;
  is_active: boolean;
  deleted_at: Date | null;
}

export interface BoardingCalendarCancelContextRow {
  id: string;
  planned_check_in: Date;
  planned_check_out: Date;
  version: number;
  pet_name: string;
  branch_name: string;
  branch_address: string | null;
  branch_city: string | null;
  organization_name: string;
  customer_name: string | null;
  customer_email: string | null;
  customer_portal_user_id: string | null;
}

export interface BoardingStayPetRefRow {
  id: string;
  pet_id: string;
  checked_out_at: Date | null;
}

export interface BoardingPhotoFileCheckRow {
  id: string;
  upload_status: string;
  is_locked_by_finalized_record: boolean;
  owner_resource_type: string | null;
  owner_resource_id: string | null;
  declared_mime_type: string | null;
  verified_mime_type: string | null;
}
