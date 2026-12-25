export interface GroomingChecklistView {
  id: string;
  grooming_booking_id: string;
  phase: string;
  items_json: Record<string, unknown> | unknown[];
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
  station_resource_id: string | null;
  groomer_user_id: string | null;
  status: string;
  scheduled_starts_at: string;
  scheduled_ends_at: string;
  intake_condition_note: string | null;
  completion_notes: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  checklists?: GroomingChecklistView[];
}

export interface BoardingRoomView {
  id: string;
  organization_id: string;
  branch_id: string;
  code: string;
  name: string;
  room_tier: string;
  daily_rate: string;
  currency_code: string;
  is_active: boolean;
  is_occupied?: boolean;
  active_stay_id?: string | null;
  active_pet_name?: string | null;
  created_at: string;
  updated_at: string;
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
  deposit?: BoardingDepositInfo;
  version: number;
  created_at: string;
  updated_at: string;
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
  pet_id: string;
  pet_name?: string;
  boarding_facility_room_id: string;
  room_code?: string;
  room_name?: string;
  checked_in_at: string;
  checked_out_at: string | null;
  check_in_assessment: string | null;
  created_at: string;
  updated_at: string;
  daily_logs?: BoardingDailyLogView[];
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
  station_resource_id: string | null;
  groomer_user_id: string | null;
  status: string;
  scheduled_starts_at: Date;
  scheduled_ends_at: Date;
  intake_condition_note: string | null;
  completion_notes: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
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
  created_at: Date;
}

export interface TransitionGroomingStatusQueryRow {
  status: string;
  version: number;
}

export interface ListBoardingRoomsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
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

export interface CreateBoardingRoomQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  code: string;
  name: string;
  room_tier: string;
  daily_rate: string;
  currency_code: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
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

export interface CreateBoardingReservationQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  customer_id: string;
  pet_id: string;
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

export interface CheckInBoardingReservationQueryRow {
  status: string;
  version: number;
  pet_id: string;
}

export interface CheckInBoardingReservationQueryRow2 {
  id: string;
  code: string;
  name: string;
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
  created_at: Date;
  updated_at: Date;
}

export interface ListBoardingStaysQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  reservation_id: string;
  pet_id: string;
  pet_name: string;
  boarding_facility_room_id: string;
  room_code: string;
  room_name: string;
  checked_in_at: Date;
  checked_out_at: Date | null;
  check_in_assessment: string | null;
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

export interface CheckOutBoardingStayQueryRow {
  id: string;
  reservation_id: string;
  checked_out_at: Date | null;
}
