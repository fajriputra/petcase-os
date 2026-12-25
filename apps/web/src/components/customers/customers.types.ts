export interface CustomerContact {
  id: string;
  type: string;
  value: string;
  is_primary: boolean;
}

export interface CustomerAddress {
  id: string;
  label: string | null;
  line1: string;
  line2: string | null;
  city: string | null;
  province: string | null;
  district?: string | null;
  subdistrict?: string | null;
  postal_code: string | null;
  biteship_area_id?: string | null;
  country_code: string;
  is_primary: boolean;
}

export interface CustomerItem {
  id: string;
  organization_id: string;
  code: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  is_active: boolean;
  is_pseudonymized: boolean;
  pseudonymized_at: string | null;
  loyalty_points_balance: number;
  loyalty_tier: string | null;
  pet_count?: number;
  contacts?: CustomerContact[];
  addresses?: CustomerAddress[];
  created_at: string;
  updated_at: string;
}

export interface CustomerPetItem {
  pet_id: string;
  name: string;
  species_id: string;
  species_name: string;
  breed_id: string | null;
  breed_name: string | null;
  gender: string;
  microchip_no: string | null;
  relationship: string;
  is_primary: boolean;
  valid_from: string;
  valid_until: string | null;
  deceased_at: string | null;
}

export interface CustomerListPayload {
  items: CustomerItem[];
  next_cursor: string | null;
  has_more: boolean;
}

export interface CustomerDetailDrawerProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  orgSlug: string;
  customerId: string | null;
  canManage: boolean;
  canPseudonymize: boolean;
}
