export interface GroomingBookingItem {
  id: string;
  customer_id: string;
  customer_name?: string;
  pet_id: string;
  pet_name?: string;
  service_id: string;
  service_name?: string;
  status: string;
  scheduled_starts_at: string;
  scheduled_ends_at: string;
  intake_condition_note: string | null;
  completion_notes: string | null;
  version: number;
}

export interface SimpleCustomerRef {
  id: string;
  full_name: string;
}

export interface SimplePetRef {
  id: string;
  name: string;
}

export interface SimpleServiceRef {
  id: string;
  name: string;
}

export interface BoardingRoomItem {
  id: string;
  code: string;
  name: string;
  room_tier: string;
  daily_rate: string;
  currency_code: string;
  is_active: boolean;
  is_occupied?: boolean;
  active_stay_id?: string | null;
  active_pet_name?: string | null;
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

export interface BoardingReservationItem {
  id: string;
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
}

export interface BoardingDailyLogItem {
  id: string;
  log_date: string;
  appetite_notes: string | null;
  activity_notes: string | null;
  medication_given_notes: string | null;
}

export interface BoardingStayItem {
  id: string;
  reservation_id: string;
  pet_id: string;
  pet_name?: string;
  boarding_facility_room_id: string;
  room_code?: string;
  room_name?: string;
  checked_in_at: string;
  checked_out_at: string | null;
  check_in_assessment: string | null;
  daily_logs?: BoardingDailyLogItem[];
}

export interface BoardingRoomTierItem {
  id: string | null;
  code: string;
  name: string;
  description: string | null;
  default_daily_rate: string | null;
  is_custom: boolean;
}

export interface BoardingRoomCreateFormProps {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
}

export interface BoardingCustomTierFormProps {
  name: string;
  rate: string;
  saving: boolean;
  onNameChange: (next: string) => void;
  onRateChange: (next: string) => void;
  onSubmit: () => void;
}
