export interface GroomingChecklistItem {
  id: string;
  grooming_booking_id: string;
  phase: string;
  items_json: Record<string, unknown> | unknown[];
  notes: string | null;
  photo_file_asset_id: string | null;
  photo_caption: string | null;
  created_at: string;
}

export interface GroomingStatusPhotoItem {
  checklist_id: string;
  phase: string;
  file_asset_id: string;
  caption: string | null;
  notes: string | null;
  created_at: string;
}

export interface GroomingBookingItem {
  id: string;
  customer_id: string;
  customer_name?: string;
  pet_id: string;
  pet_name?: string;
  service_id: string;
  service_name?: string;
  service_duration_minutes?: number;
  service_default_price?: string;
  station_resource_id?: string | null;
  station_name?: string | null;
  groomer_user_id?: string | null;
  groomer_name?: string | null;
  status: string;
  scheduled_starts_at: string;
  scheduled_ends_at: string;
  intake_condition_note: string | null;
  completion_notes: string | null;
  deposit_paid_amount?: string;
  invoice_id?: string | null;
  invoice_number?: string | null;
  invoice_status?: string | null;
  public_booking_id?: string | null;
  version: number;
  checklists?: GroomingChecklistItem[];
  status_photos?: GroomingStatusPhotoItem[];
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
  code?: string;
  name: string;
  category?: string;
  duration_minutes?: number;
  default_price?: string;
  currency_code?: string;
  is_active?: boolean;
}

export interface GroomingStationOption {
  id: string;
  code: string;
  name: string;
  type: string;
  is_active?: boolean;
}

export interface GroomingStaffOption {
  user_id: string;
  full_name: string;
  email: string;
}

export type GroomingStatusTargetValue =
  | 'CHECKED_IN'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export type GroomingChecklistStageValue = 'DRYING' | 'READY_FOR_PICKUP';

export type GroomingProgressActionTarget =
  | {
      mode: 'STATUS';
      status: GroomingStatusTargetValue;
      label: string;
      tone?: 'primary' | 'danger';
    }
  | {
      mode: 'CHECKLIST';
      phase: GroomingChecklistStageValue;
      label: string;
      tone?: 'primary';
    };

export interface GroomingCreateFormProps {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  initialData?: GroomingBookingItem | null;
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export interface GroomingStatusTransitionDrawerProps {
  booking: GroomingBookingItem | null;
  initialTarget: GroomingProgressActionTarget | null;
  orgId: string;
  branchId: string | undefined;
  canIssueInvoice?: boolean;
  onClose: () => void;
  onSaved: (options?: {
    openBilling?: boolean;
    booking?: GroomingBookingItem;
  }) => Promise<void>;
}

export interface GroomingPhotosDrawerProps {
  booking: GroomingBookingItem | null;
  orgId: string;
  onClose: () => void;
}

export interface BoardingZoneItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  max_rooms: number | null;
  is_active: boolean;
  room_count: number;
  active_room_count: number;
  occupied_room_count: number;
  available_room_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface BoardingRoomItem {
  id: string;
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
  deposit_status?: BoardingDepositInfo['deposit_status'];
  deposit_amount?: string;
  deposit_paid_amount?: string;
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
  daily_logs?: BoardingDailyLogItem[];
}

export type BoardingPaymentMethod =
  | 'CASH'
  | 'QRIS'
  | 'BANK_TRANSFER'
  | 'CARD'
  | 'EWALLET';

export type BoardingCheckoutInvoiceStatus = 'ISSUED' | 'PARTIALLY_PAID' | 'PAID';

export interface BoardingCheckOutResult extends BoardingStayItem {
  nights_stayed: number;
  estimated_total: string;
  deposit_applied: string;
  paid_now_amount?: string;
  invoice_status?: BoardingCheckoutInvoiceStatus | null;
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
