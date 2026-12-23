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
