import type { PrincipalType } from '../../common/auth/auth.types';
import type {
  PersonalPetCareKind,
  PortalLinkedClinicPetRef,
  PortalPersonalPetView,
  PortalPetSource,
} from './portal-personal-pets.types';

export interface PortalUserProfile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  principal_type: PrincipalType;
  email_verified_at: string | null;
  phone_verified_at: string | null;
}

export interface PortalLinkedClinicView {
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  loyalty_points_balance: number;
  loyalty_tier: string | null;
  is_explicitly_linked: boolean;
}

export interface PortalBookingItemView {
  id: string;
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  booking_code: string;
  service_id: string | null;
  service_name_snapshot: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  pet_name: string;
  species_label: string;
  requested_start_at: string;
  notes: string | null;
  voucher_code: string | null;
  status: string;
  rejection_reason: string | null;
  converted_appointment_id: string | null;
  created_at: string;
}

export interface PortalOrderItemLineView {
  id: string;
  product_variant_id: string;
  product_name: string;
  sku: string;
  quantity: string;
  unit_price: string;
  line_total: string;
}

export interface PortalOrderTrackingEventView {
  id: string;
  status: string;
  location_note: string | null;
  description: string;
  occurred_at: string;
}

export interface PortalOrderView {
  id: string;
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  status: string;
  delivery_method: string;
  courier_provider: string;
  shipping_address: string | null;
  shipping_fee: string;
  subtotal_amount: string;
  voucher_code: string | null;
  discount_amount: string;
  total_amount: string;
  tracking_number: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  items: PortalOrderItemLineView[];
  tracking_events: PortalOrderTrackingEventView[];
}

export interface PortalPosSaleLineView {
  id: string;
  description: string;
  quantity: string;
  unit_price: string;
  discount_amount: string;
  line_total: string;
}

export interface PortalPosSaleView {
  id: string;
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  sale_number: string;
  status: string;
  currency_code: string;
  subtotal: string;
  discount_total: string;
  tax_total: string;
  grand_total: string;
  payment_methods: string[];
  completed_at: string | null;
  created_at: string;
  items: PortalPosSaleLineView[];
}

export interface PortalDashboardView {
  profile: PortalUserProfile;
  summary: {
    linked_clinics_count: number;
    linked_customers_count: number;
    pets_count: number;
    upcoming_bookings_count: number;
    recent_orders_count: number;
    recent_pos_sales_count: number;
    unread_chat_count: number;
  };
  linked_clinics: PortalLinkedClinicView[];
  upcoming_bookings: PortalBookingItemView[];
  recent_orders: PortalOrderView[];
}

export type PortalPhoneOtpChannel = 'WHATSAPP' | 'EMAIL';

export interface PortalPhoneOtpRequestResult {
  sent: boolean;
  phone: string;
  expires_in_seconds: number;
  channels: PortalPhoneOtpChannel[];
  delivery_target_label: string;
  dev_otp_code?: string;
}

export interface PortalLinkPhoneResult {
  phone: string;
  phone_verified: boolean;
  newly_linked_count: number;
  total_linked_customers: number;
  linked_customer_ids: string[];
}

export interface PortalPetSummaryView {
  id: string;
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  primary_branch_name: string | null;
  customer_id: string;
  name: string;
  species_code: string;
  species_name: string;
  species_label?: string;
  breed_name: string | null;
  gender: string;
  is_neutered: boolean | null;
  birth_date: string | null;
  microchip_no: string | null;
  color: string | null;
  latest_weight_kg: string | null;
  latest_weight_measured_at: string | null;
  active_allergies_count: number;
  vaccinations_count: number;
  source?: PortalPetSource;
  user_pet_id?: string | null;
  primary_clinic_pet_id?: string | null;
  linked_clinics?: PortalLinkedClinicPetRef[];
  photo_url?: string | null;
  allergies_note?: string | null;
  temperament_note?: string | null;
  self_weight_logs_count?: number;
  self_vaccine_logs_count?: number;
}

export interface PortalMembershipCardView {
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  customer_id: string;
  customer_code: string;
  customer_name: string;
  qr_token: string;
  loyalty_points_balance: number;
  tier_code: string;
  tier_name: string;
  discount_percent: number;
  perk_label: string | null;
  next_tier_name: string | null;
  points_to_next_tier: number | null;
}

export interface PortalPrescriptionItemView {
  id: string;
  product_name: string;
  instructions: string;
  dosage_notes: string | null;
  quantity_prescribed: string;
  quantity_dispensed: string;
}

export interface PortalPrescriptionView {
  id: string;
  organization_id?: string;
  clinic_name?: string;
  encounter_id: string;
  branch_name: string | null;
  prescribed_by_name: string | null;
  status: string;
  authorized_at: string | null;
  expires_at: string | null;
  notes: string | null;
  created_at: string;
  items: PortalPrescriptionItemView[];
}

export interface PortalLoyaltyProgramRow {
  tiers_json: unknown;
  is_active: boolean;
}

export interface PortalHealthPassportView {
  passport_code: string;
  generated_at: string;
  pet: PortalPetSummaryView;
  personal_pet?: PortalPersonalPetView | null;
  linked_clinics?: PortalLinkedClinicPetRef[];
  vaccinations: Array<{
    id: string;
    vaccine_name: string;
    manufacturer: string | null;
    batch_number: string | null;
    dose_description: string | null;
    administered_at: string;
    next_due_date: string | null;
    branch_name: string | null;
    administered_by_name: string | null;
    provenance: string;
    notes: string | null;
    source?: 'CLINIC_VERIFIED' | 'SELF_RECORDED';
    is_official_certificate_eligible?: boolean;
    record_kind?: PersonalPetCareKind;
    clinic_name?: string | null;
    clinic_or_vet_note?: string | null;
    organization_id?: string | null;
    book_photo_url?: string | null;
  }>;
  weight_history: Array<{
    id: string;
    encounter_id: string | null;
    weight_kg: string;
    provenance: string;
    measured_at: string;
    source?: 'CLINIC_VERIFIED' | 'SELF_RECORDED';
    clinic_name?: string | null;
    clinic_or_vet_note?: string | null;
    organization_id?: string | null;
    note?: string | null;
  }>;
  allergies: Array<{
    id: string;
    allergen_name: string;
    allergen_category: string | null;
    reaction: string | null;
    severity: string;
    provenance: string;
    notes: string | null;
    source?: 'CLINIC_VERIFIED';
    clinic_name?: string;
    organization_id?: string;
  }>;
  encounters: Array<{
    id: string;
    organization_id?: string;
    organization_slug: string;
    clinic_name?: string;
    branch_code: string | null;
    branch_name: string | null;
    occurred_at: string;
    status: string;
    chief_complaint: string | null;
    assessment: string | null;
    plan: string | null;
    finalized_at: string | null;
    attending_vet_name: string | null;
    diagnoses: Array<{
      code: string;
      display_name: string;
      certainty: string;
      is_primary: boolean;
    }>;
  }>;
  prescriptions: PortalPrescriptionView[];
}

export interface PortalGroomingLiveItemView {
  id: string;
  organization_id: string;
  organization_name: string;
  branch_id: string;
  branch_name: string;
  pet_id: string;
  pet_name: string;
  service_name: string;
  groomer_name: string | null;
  status: string;
  scheduled_starts_at: string;
  scheduled_ends_at: string;
  intake_condition_note: string | null;
  completion_notes: string | null;
  checklist_progress: {
    total_items: number;
    completed_items: number;
    progress_percent: number;
  };
  checklists: Array<{
    id: string;
    phase: string;
    items: unknown;
    notes: string | null;
    created_at: string;
  }>;
  updated_at: string;
}

export interface PortalBoardingPhotoItemView {
  reservation_id: string;
  organization_id: string;
  organization_name: string;
  branch_id: string;
  branch_name: string;
  pet_id: string;
  pet_name: string;
  status: string;
  planned_check_in: string;
  planned_check_out: string;
  feeding_instructions: string | null;
  medication_instructions: string | null;
  special_notes: string | null;
  stays: Array<{
    id: string;
    room_code: string;
    room_name: string;
    room_tier: string;
    checked_in_at: string;
    checked_out_at: string | null;
    check_in_assessment: string | null;
  }>;
  daily_logs: Array<{
    id: string;
    boarding_stay_id: string;
    log_date: string;
    appetite_notes: string | null;
    activity_notes: string | null;
    medication_given_notes: string | null;
    recorded_by_name: string | null;
    created_at: string;
  }>;
  photos: Array<{
    id: string;
    file_asset_id: string;
    original_filename: string;
    mime_type: string;
    caption: string | null;
    is_primary: boolean;
    created_at: string;
  }>;
}

export interface GetDashboardQueryRow {
  unread_count: number;
}

export interface LinkPhoneQueryRow {
  id: string;
}

export interface LinkPhoneQueryRow2 {
  cnt: number;
}

export interface GetPetHealthPassportQueryRow {
  name: string;
}

export interface ListOrdersForProfileQueryRow {
  id: string;
  code: string;
  name: string;
}

export interface LoadUserProfileQueryRow {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  principal_type: PrincipalType;
  email_verified_at: Date | null;
  phone_verified_at: Date | null;
}
