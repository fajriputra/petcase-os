import type { LucideIcon } from 'lucide-react';

export interface PublicNavItem {
  readonly href: string;
  readonly label: string;
  readonly icon?: LucideIcon;
  readonly urgent?: boolean;
}

export type DeliveryMethod = 'PICKUP' | 'BRANCH_COURIER' | 'THIRD_PARTY_COURIER';

export type CourierProvider = string;

export type StorefrontOrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'PACKING'
  | 'READY_FOR_PICKUP'
  | 'SHIPPED'
  | 'COMPLETED'
  | 'CANCELLED';

export type PublicBookingStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CONVERTED';

export type BookingDepositType = 'FIXED' | 'PERCENTAGE';

export type PublicBookingDepositStatus = 'NOT_REQUIRED' | 'PENDING' | 'PAID';

export type StorefrontSettlementPaymentMethod =
  | 'CASH'
  | 'QRIS'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'EWALLET';

export type BranchGalleryCategory =
  'EXTERIOR' | 'INTERIOR' | 'GROOMING' | 'CLINIC' | 'HOTEL' | 'PRODUCTS' | 'TEAM';

export interface BranchGalleryPhoto {
  id: string;
  url: string;
  caption: string | null;
  category: BranchGalleryCategory;
  is_cover: boolean;
  created_at: string;
}

export interface PublicPromoVoucher {
  id: string;
  organization_id: string;
  branch_id: string;
  org_slug: string;
  org_name: string;
  branch_code: string;
  branch_name: string;
  city: string | null;
  province?: string | null;
  business_type?: string;
  distance_km: number | null;
  code: string;
  name: string;
  discount_type: string;
  discount_value: string;
  min_order_amount: string | null;
  ends_at: string;
}

export interface PublicSeoIndexBranch {
  org_slug: string;
  branch_code: string;
  branch_name?: string;
  org_name?: string;
  business_type: string;
  city: string | null;
  province?: string | null;
  is_featured?: boolean;
  updated_at: string;
}

export interface PublicSeoIndex {
  branches: PublicSeoIndexBranch[];
  cities: string[];
}

export interface PublicDirectoryBranch {
  id: string;
  organization_id: string;
  branch_id: string;
  org_slug: string;
  org_name: string;
  business_type: string;
  branch_code: string;
  branch_name: string;
  address: string | null;
  city: string | null;
  province: string | null;
  district?: string | null;
  subdistrict?: string | null;
  postal_code?: string | null;
  biteship_area_id?: string | null;
  phone: string | null;
  latitude: string | null;
  longitude: string | null;
  distance_km: number | null;
  is_24_hours: boolean;
  is_emergency_ready: boolean;
  is_open_now?: boolean;
  open_status_label?: string;
  today_hours_label?: string | null;
  is_listed: boolean;
  headline: string | null;
  description: string | null;
  accepts_online_booking: boolean;
  accepts_ecommerce: boolean;
  require_booking_deposit?: boolean;
  booking_deposit_type?: BookingDepositType;
  booking_deposit_value?: string;
  delivery_radius_km: string | null;
  supported_couriers: string[];
  base_shipping_fee: string;
  average_rating: string;
  review_count: number;
  cover_image_url?: string | null;
  gallery_photos?: BranchGalleryPhoto[];
  video_url?: string | null;
  is_featured?: boolean;
  featured_tagline?: string | null;
  featured_until?: string | null;
  instagram_handle?: string | null;
  tiktok_handle?: string | null;
  website_url?: string | null;
  trust_badges?: string[];
}

export interface BranchReviewItem {
  id: string;
  branch_id: string;
  customer_name: string;
  rating: number;
  comment: string | null;
  verified_source_type: string;
  is_published: boolean;
  reply_text: string | null;
  replied_at: string | null;
  created_at: string;
}

export interface PublicProductItem {
  variant_id: string;
  product_id: string;
  sku: string;
  product_name: string;
  variant_name: string;
  kind: string;
  image_url?: string | null;
  base_unit: string;
  sell_price: string;
  available_stock: string;
}

export interface PublicGlobalProductItem extends PublicProductItem {
  organization_id: string;
  branch_id: string;
  org_slug: string;
  org_name: string;
  branch_code: string;
  branch_name: string;
  city: string | null;
  province: string | null;
  distance_km: number | null;
  base_shipping_fee: string;
  has_qris?: boolean;
  supported_couriers?: string[];
}

export interface PublicServiceItem {
  id: string;
  code: string;
  name: string;
  category: string;
  duration_minutes: number;
  base_price: string;
}

export interface PublicCheckoutCourierOption {
  provider: CourierProvider;
  label: string;
  eta_label: string;
  estimated_fee: string;
  source: 'BRANCH' | 'BITESHIP_LIVE' | 'ESTIMATED';
}

export interface PublicCheckoutDeliveryOption {
  method: DeliveryMethod;
  label: string;
  description: string;
  couriers: PublicCheckoutCourierOption[];
}

export interface PublicCheckoutPaymentOption {
  method: StorefrontPaymentMethod;
  label: string;
  description: string;
  provider_label: string | null;
  allowed_delivery_methods?: DeliveryMethod[];
}

export interface PublicBranchCheckoutOptions {
  delivery_methods: PublicCheckoutDeliveryOption[];
  payment_methods: PublicCheckoutPaymentOption[];
  biteship_live: boolean;
  has_dynamic_qris: boolean;
  has_static_qris: boolean;
}

export interface PublicBranchDetail {
  profile: PublicDirectoryBranch;
  operating_hours: Array<{
    day_of_week: number;
    is_closed: boolean;
    open_time: string | null;
    close_time: string | null;
  }>;
  services: PublicServiceItem[];
  products: PublicProductItem[];
  reviews: BranchReviewItem[];
  promos?: PublicPromoVoucher[];
  checkout_options?: PublicBranchCheckoutOptions;
}

export interface PublicBookingDepositQrisInstruction {
  static_qris_url: string | null;
  merchant_name: string | null;
  amount: string;
}

export interface PublicBookingItem {
  id: string;
  branch_id: string;
  booking_code: string;
  service_id: string | null;
  service_name_snapshot: string;
  service_price_snapshot?: string;
  discount_amount?: string;
  deposit_required_amount?: string;
  deposit_paid_amount?: string;
  deposit_status?: PublicBookingDepositStatus;
  deposit_payment_proof_url?: string | null;
  deposit_sender_note?: string | null;
  deposit_verified_at?: string | null;
  converted_appointment_id?: string | null;
  converted_grooming_booking_id?: string | null;
  deposit_qris_instruction?: PublicBookingDepositQrisInstruction | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  pet_name: string;
  species_label: string;
  requested_start_at: string;
  notes: string | null;
  voucher_code?: string | null;
  status: PublicBookingStatus;
  rejection_reason: string | null;
  created_at: string;
}

export interface StorefrontOrderItem {
  id: string;
  product_variant_id: string;
  product_name: string;
  sku: string;
  quantity: string;
  unit_price: string;
  line_total: string;
}

export interface ShipmentTrackingEvent {
  id: string;
  status: StorefrontOrderStatus;
  location_note: string | null;
  description: string;
  occurred_at: string;
}

export type StorefrontPaymentMethod = 'QRIS_DYNAMIC' | 'QRIS_STATIC' | 'PAY_ON_DELIVERY';

export interface StorefrontOrderPaymentInstruction {
  payment_method: StorefrontPaymentMethod;
  payment_status: 'PENDING' | 'PAID';
  payment_reference: string | null;
  provider: string | null;
  mode: 'LIVE' | 'SANDBOX' | 'STATIC' | null;
  qr_string: string | null;
  static_qris_url: string | null;
  amount: string;
  expires_at: string | null;
  payment_proof_url?: string | null;
  payment_proof_uploaded_at?: string | null;
  payment_proof_note?: string | null;
  settlement_payment_method?: StorefrontSettlementPaymentMethod | null;
  settlement_note?: string | null;
  paid_at?: string | null;
}

export interface StorefrontOrder {
  id: string;
  branch_id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  status: StorefrontOrderStatus;
  delivery_method: DeliveryMethod;
  courier_provider: CourierProvider;
  shipping_address: string | null;
  shipping_fee: string;
  subtotal_amount: string;
  voucher_id?: string | null;
  voucher_code?: string | null;
  discount_amount?: string;
  total_amount: string;
  tracking_number: string | null;
  notes: string | null;
  destination_latitude?: string | null;
  destination_longitude?: string | null;
  invoice_id?: string | null;
  invoice_number?: string | null;
  payment_instruction?: StorefrontOrderPaymentInstruction | null;
  created_at: string;
  updated_at: string;
  items: StorefrontOrderItem[];
  tracking_events: ShipmentTrackingEvent[];
}

export interface AccountDeletionRequestItem {
  id: string;
  user_id: string;
  reason: string | null;
  status: 'REQUESTED' | 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
  scheduled_purge_at: string;
  completed_at: string | null;
  created_at: string;
}

export interface StorefrontCartEntry {
  variant_id: string;
  product_name: string;
  variant_name: string;
  sku: string;
  sell_price: string;
  quantity: number;
}

export interface CourierQuoteResult {
  delivery_method: DeliveryMethod;
  courier_provider: CourierProvider;
  total_shipping_fee: string;
  eta_label: string;
  mode: 'LIVE' | 'ESTIMATED';
}

export interface DiscoverCityCountItem {
  city: string;
  slug: string;
  province: string | null;
  count: number;
}

export interface DiscoverDirectoryViewProps {
  initialCity?: string;
  initialBusinessType?: string;
  initialKeyword?: string;
  initialEmergencyOnly?: boolean;
  initialOpen24h?: boolean;
  initialEcommerceOnly?: boolean;
  initialBranches?: PublicDirectoryBranch[];
  seoEyebrow?: string;
  seoHeading?: string;
  seoDescription?: string;
  activeCitySlug?: string;
  activeCategorySlug?: string;
}

export interface DiscoverActiveCitiesSectionProps {
  cities: DiscoverCityCountItem[];
  activeCitySlug?: string;
  activeCategorySlug?: string;
}

export interface PublicVoucherValidationResult {
  valid: boolean;
  exists?: boolean;
  voucher_id: string | null;
  code: string;
  name: string | null;
  discount_type: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;
  discount_value: string | null;
  discount_amount: string;
  min_order_amount: string | null;
  shortfall_amount: string;
  reason: string | null;
}

export interface BranchStorefrontShopTabProps {
  profile: PublicDirectoryBranch;
  products: PublicProductItem[];
  promos?: PublicPromoVoucher[];
  selectedPromoCode?: string;
  onSelectPromoCode?: (code: string) => void;
  checkoutOptions?: PublicBranchCheckoutOptions;
}

export interface StorefrontOrderCreatedCardProps {
  order: StorefrontOrder;
  liveStatus: string | null;
  liveInstruction: StorefrontOrderPaymentInstruction | null;
}

export interface BranchStorefrontBookingTabProps {
  profile: PublicDirectoryBranch;
  services: PublicServiceItem[];
  promos?: PublicPromoVoucher[];
  selectedPromoCode?: string;
  onSelectPromoCode?: (code: string) => void;
}

export interface PublicSpeciesOptionItem {
  id: string;
  code: string;
  name: string;
  breeds: string[];
}

export interface BranchStorefrontReviewsTabProps {
  profile: PublicDirectoryBranch;
  reviews: BranchReviewItem[];
}

export interface StorefrontPaymentProofUploaderProps {
  orderNumber: string;
  customerPhone?: string | null;
  existingProofUrl?: string | null;
  existingProofUploadedAt?: string | null;
  existingProofNote?: string | null;
  onUploaded?: (updatedOrder: StorefrontOrder) => void;
}

export interface PortalOrderTrackingCardProps {
  order: StorefrontOrder;
  onOrderUpdated: (nextOrder: StorefrontOrder) => void;
}

export interface PortalBookingTrackingCardProps {
  booking: PublicBookingItem;
}
