import type {
  LinkedClinicPetRef,
  PortalPetGender,
  PortalPetSource,
} from '@/lib/portal-pets.types';

export interface PortalEncounterDiagnosisItem {
  code: string;
  display_name: string;
  certainty: string;
  is_primary: boolean;
}

export interface PortalEncounterSummaryItem {
  id: string;
  organization_slug?: string;
  branch_code?: string | null;
  branch_name: string | null;
  occurred_at: string;
  status: string;
  chief_complaint: string | null;
  assessment: string | null;
  plan: string | null;
  finalized_at: string | null;
  attending_vet_name: string | null;
  diagnoses: PortalEncounterDiagnosisItem[];
}

export interface PortalPrescriptionLineItem {
  id: string;
  product_name: string;
  instructions: string;
  dosage_notes: string | null;
  quantity_prescribed: string;
  quantity_dispensed: string;
}

export interface PortalPrescriptionItem {
  id: string;
  encounter_id: string;
  branch_name: string | null;
  prescribed_by_name: string | null;
  status: string;
  authorized_at: string | null;
  expires_at: string | null;
  notes: string | null;
  created_at: string;
  items: PortalPrescriptionLineItem[];
}

export interface PortalMembershipCardItem {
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

export interface PortalHealthPassportResponse {
  passport_code: string;
  pet: { name: string; species_name: string; organization_name: string };
  vaccinations: Array<{
    id: string;
    vaccine_name: string;
    administered_at: string;
    next_due_date: string | null;
    branch_name: string | null;
  }>;
  allergies: Array<{ id: string; allergen_name: string; severity: string }>;
  weight_history: Array<{ id: string; weight_kg: string; measured_at: string }>;
  encounters: PortalEncounterSummaryItem[];
  prescriptions?: PortalPrescriptionItem[];
}

export interface PortalOrderTrackingEventItem {
  id: string;
  status: string;
  location_note: string | null;
  description: string;
  occurred_at: string;
}

export interface PortalOrderItem {
  id: string;
  organization_name: string;
  organization_slug?: string;
  branch_code?: string | null;
  branch_name: string | null;
  order_number: string;
  status: string;
  delivery_method: string;
  courier_provider: string;
  shipping_address: string | null;
  total_amount: string;
  tracking_number: string | null;
  created_at: string;
  items: Array<{ id: string; product_name: string; quantity: string; line_total: string }>;
  tracking_events: PortalOrderTrackingEventItem[];
}

export interface PortalBookingItem {
  id: string;
  organization_name: string;
  organization_slug?: string;
  branch_code?: string | null;
  branch_name: string | null;
  booking_code: string;
  service_name_snapshot: string;
  pet_name: string;
  requested_start_at: string;
  status: string;
  rejection_reason: string | null;
}

export interface PortalPosSaleLineItem {
  id: string;
  description: string;
  quantity: string;
  unit_price: string;
  discount_amount: string;
  line_total: string;
}

export interface PortalPosSaleItem {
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
  items: PortalPosSaleLineItem[];
}

export interface PortalOrdersBookingsTabProps {
  enabled: boolean;
}

export interface PortalPhoneOtpRequestResponse {
  sent: boolean;
  phone: string;
  expires_in_seconds: number;
  channels?: Array<'WHATSAPP' | 'EMAIL'>;
  delivery_target_label?: string;
  dev_otp_code?: string;
}

export interface PortalLinkPhoneResponse {
  phone: string;
  phone_verified: boolean;
  newly_linked_count: number;
  total_linked_customers: number;
  linked_customer_ids: string[];
}

export interface PortalDashboardPayload {
  profile: {
    full_name: string;
    email: string;
    phone: string | null;
    email_verified_at?: string | null;
    phone_verified_at?: string | null;
  };
  summary: {
    linked_clinics_count: number;
    pets_count: number;
    upcoming_bookings_count: number;
    recent_orders_count: number;
    recent_pos_sales_count?: number;
    unread_chat_count: number;
  };
}

export interface PortalPetSummaryItem {
  id: string;
  name: string;
  species_name: string;
  species_code?: string | null;
  species_label?: string | null;
  breed_name: string | null;
  organization_name: string;
  latest_weight_kg: string | null;
  vaccinations_count: number;
  source?: PortalPetSource;
  user_pet_id?: string | null;
  primary_clinic_pet_id?: string | null;
  linked_clinics?: LinkedClinicPetRef[];
  photo_url?: string | null;
  allergies_note?: string | null;
  temperament_note?: string | null;
  gender?: PortalPetGender | string | null;
  is_neutered?: boolean | null;
  birth_date?: string | null;
  color?: string | null;
  microchip_no?: string | null;
}

export interface PortalGroomingLiveItem {
  id: string;
  pet_name: string;
  service_name: string;
  branch_name: string;
  status: string;
  scheduled_starts_at: string;
  checklist_progress: {
    progress_percent: number;
    completed_items: number;
    total_items: number;
  };
}

export interface PortalBoardingPhotoItem {
  reservation_id: string;
  pet_name: string;
  branch_name: string;
  status: string;
  daily_logs: Array<{
    id: string;
    log_date: string;
    appetite_notes: string | null;
    activity_notes: string | null;
  }>;
  photos: Array<{ id: string; caption: string | null; original_filename: string }>;
}

export interface PortalChatThreadItem {
  id: string;
  subject: string;
  thread_type: string;
  status: string;
  branch_name: string | null;
  last_message_preview: string | null;
  last_message_at: string;
}

export interface PortalChatMessageItem {
  id: string;
  sender_role: string;
  sender_name: string;
  body: string;
  attachment_url?: string | null;
  created_at: string;
}

export interface PortalLiveTabProps {
  enabled: boolean;
}

export interface PortalChatTabProps {
  enabled: boolean;
}

export interface PortalArticlesTabProps {
  enabled: boolean;
  emailVerified: boolean;
  pets: readonly PortalPetSummaryItem[];
}

export interface PortalArticlesMetaResponse {
  allowed_categories: string[];
}
