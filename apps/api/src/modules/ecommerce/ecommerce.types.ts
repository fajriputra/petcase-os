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
  'EXTERIOR' | 'INTERIOR' | 'GROOMING' | 'HOTEL' | 'CLINIC' | 'PRODUCTS' | 'TEAM';

export interface BranchGalleryPhotoView {
  id: string;
  url: string;
  caption: string | null;
  category: BranchGalleryCategory;
  is_cover: boolean;
  created_at: string;
}

export interface BranchShowcaseMeta {
  photos: BranchGalleryPhotoView[];
  video_url: string | null;
  is_featured: boolean;
  featured_tagline: string | null;
  featured_until: string | null;
  instagram_handle: string | null;
  tiktok_handle: string | null;
  website_url: string | null;
}

export interface BranchShowcaseRow {
  branch_id: string;
  metadata: Record<string, unknown> | null;
}

export interface PublicPromoVoucherView {
  id: string;
  code: string;
  name: string;
  discount_type: string;
  discount_value: string;
  min_order_amount: string | null;
  ends_at: string;
  organization_id: string;
  org_slug: string;
  org_name: string;
  branch_id: string;
  branch_code: string;
  branch_name: string;
  city: string | null;
  business_type: string;
  distance_km: number | null;
}

export interface PublicPromoRow {
  id: string;
  branch_id: string | null;
  code: string;
  name: string;
  discount_type: string;
  discount_value: string;
  min_order_amount: string | null;
  ends_at: Date;
}

export interface PublicSeoIndexBranch {
  org_slug: string;
  branch_code: string;
  city: string | null;
  business_type: string;
  updated_at: string;
}

export interface PublicSeoIndexView {
  branches: PublicSeoIndexBranch[];
  cities: string[];
}

export interface PublicDirectoryBranchView {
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
  district: string | null;
  subdistrict: string | null;
  postal_code?: string | null;
  biteship_area_id?: string | null;
  phone: string | null;
  latitude: string | null;
  longitude: string | null;
  distance_km: number | null;
  is_24_hours: boolean;
  is_emergency_ready: boolean;
  is_open_now: boolean;
  open_status_label: string;
  today_hours_label: string | null;
  is_listed: boolean;
  headline: string | null;
  description: string | null;
  accepts_online_booking: boolean;
  accepts_ecommerce: boolean;
  require_booking_deposit: boolean;
  booking_deposit_type: BookingDepositType;
  booking_deposit_value: string;
  delivery_radius_km: string | null;
  supported_couriers: string[];
  base_shipping_fee: string;
  average_rating: string;
  review_count: number;
  cover_image_url?: string | null;
  gallery_photos?: BranchGalleryPhotoView[];
  video_url?: string | null;
  is_featured?: boolean;
  featured_tagline?: string | null;
  featured_until?: string | null;
  instagram_handle?: string | null;
  tiktok_handle?: string | null;
  website_url?: string | null;
  trust_badges?: string[];
}

export interface BranchReviewView {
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

export interface PublicStorefrontCatalogItem {
  variant_id: string;
  product_id: string;
  sku: string;
  product_name: string;
  variant_name: string;
  kind: string;
  image_url: string | null;
  base_unit: string;
  sell_price: string;
  available_stock: string;
}

export interface PublicGlobalProductView extends PublicStorefrontCatalogItem {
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
  has_qris: boolean;
  supported_couriers: string[];
}

export interface PublicRegionCityCount {
  city: string;
  slug: string;
  province: string | null;
  count: number;
}

export interface PublicRegionHierarchyView {
  provinces: string[];
  cities: string[];
  districts: string[];
  subdistricts: string[];
  city_counts: PublicRegionCityCount[];
}

export interface PublicSpeciesRow {
  id: string;
  code: string;
  name: string;
  breeds: string[] | unknown;
}

export interface PublicSpeciesView {
  id: string;
  code: string;
  name: string;
  breeds: string[];
}

export interface CourierQuoteView {
  delivery_method: DeliveryMethod;
  courier_provider: CourierProvider;
  base_shipping_fee: string;
  courier_surcharge: string;
  distance_fee: string;
  total_shipping_fee: string;
  eta_label: string;
  mode: 'LIVE' | 'ESTIMATED';
}

export interface ConvertBookingResultView {
  booking_id: string;
  booking: PublicBookingView;
  converted_target: 'APPOINTMENT' | 'GROOMING';
  appointment_id: string | null;
  grooming_booking_id: string | null;
  customer_id: string;
  pet_id: string;
}

export interface PublicServiceCatalogItem {
  id: string;
  code: string;
  name: string;
  category: string;
  duration_minutes: number;
  base_price: string;
}

export interface OrgPaymentCredentialRow {
  id: string;
  provider: string;
  encrypted_config: string;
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
  method: 'QRIS_DYNAMIC' | 'QRIS_STATIC' | 'PAY_ON_DELIVERY';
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

export interface PublicBranchDetailView {
  profile: PublicDirectoryBranchView;
  operating_hours: Array<{
    day_of_week: number;
    is_closed: boolean;
    open_time: string | null;
    close_time: string | null;
  }>;
  services: PublicServiceCatalogItem[];
  products: PublicStorefrontCatalogItem[];
  reviews: BranchReviewView[];
  promos?: PublicPromoVoucherView[];
  checkout_options?: PublicBranchCheckoutOptions;
}

export interface PublicBookingDepositQrisInstructionView {
  static_qris_url: string | null;
  merchant_name: string | null;
  amount: string;
}

export interface PublicBookingView {
  id: string;
  branch_id: string;
  booking_code: string;
  service_id: string | null;
  service_name_snapshot: string;
  service_price_snapshot: string;
  discount_amount: string;
  deposit_required_amount: string;
  deposit_paid_amount: string;
  deposit_status: PublicBookingDepositStatus;
  deposit_payment_proof_url: string | null;
  deposit_sender_note: string | null;
  deposit_verified_at: string | null;
  converted_appointment_id: string | null;
  converted_grooming_booking_id: string | null;
  deposit_qris_instruction?: PublicBookingDepositQrisInstructionView | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  pet_name: string;
  species_label: string;
  user_pet_id?: string | null;
  requested_start_at: string;
  notes: string | null;
  voucher_code: string | null;
  status: PublicBookingStatus;
  rejection_reason: string | null;
  created_at: string;
}

export interface StorefrontOrderItemView {
  id: string;
  product_variant_id: string;
  product_name: string;
  sku: string;
  quantity: string;
  unit_price: string;
  line_total: string;
}

export interface ShipmentTrackingEventView {
  id: string;
  status: StorefrontOrderStatus;
  location_note: string | null;
  description: string;
  occurred_at: string;
}

export interface StorefrontOrderPaymentInstructionView {
  payment_method: 'QRIS_DYNAMIC' | 'QRIS_STATIC' | 'PAY_ON_DELIVERY';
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

export interface BranchStaticQrisKeyRow {
  object_key: string | null;
  merchant_name?: string | null;
  branch_name?: string | null;
}

export interface StorefrontOrderPaymentRefRow {
  external_id: string;
  provider: string;
  metadata: Record<string, unknown> | null;
}

export interface StorefrontOrderView {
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
  voucher_id: string | null;
  voucher_code: string | null;
  discount_amount: string;
  total_amount: string;
  tracking_number: string | null;
  notes: string | null;
  destination_latitude?: string | null;
  destination_longitude?: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  payment_instruction?: StorefrontOrderPaymentInstructionView | null;
  created_at: string;
  updated_at: string;
  items: StorefrontOrderItemView[];
  tracking_events: ShipmentTrackingEventView[];
}

export interface GetPublicBranchDetailQueryRow {
  day_of_week: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
}

export interface CreatePublicStorefrontOrderQueryRow {
  id: string;
  sku: string;
  variant_name: string;
  product_name: string;
  sell_price: string;
}

export interface CreatePublicStorefrontOrderQueryRow2 {
  line_total: string;
  running_subtotal: string;
}

export interface StorefrontPromoVoucherRow {
  id: string;
  branch_id: string | null;
  code: string;
  name: string;
  discount_type: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discount_value: string;
  max_discount_amount: string | null;
  min_order_amount: string | null;
  usage_limit_total: number | null;
  usage_limit_per_customer: number | null;
  usage_count: number;
  is_active: boolean;
  within_window: boolean;
}

export interface StorefrontVoucherCalcRow {
  meets_min: boolean;
  discount: string;
  shortfall: string;
}

export interface PublicVoucherValidationView {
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

export interface CreatePublicStorefrontOrderQueryRow3 {
  shipping_fee: string;
  total_amount: string;
}

export interface CreatePublicStorefrontOrderQueryRow4 {
  id: string;
}

export interface ConvertOnlineBookingToAppointmentQueryRow {
  category: string;
  duration_minutes: number;
  base_price: string;
}

export interface AdvanceStorefrontOrderQueryRow {
  id: string;
  warehouse_id: string;
  product_variant_id: string;
  quantity: string;
}

export interface StorefrontFefoStockBalanceRow {
  batch_id: string | null;
  quantity_on_hand: string;
  expires_date: string | null;
  batch_created_at: Date | string | null;
}

export interface StorefrontDeductedSaleMovementRow {
  warehouse_id: string;
  product_variant_id: string;
  batch_id: string | null;
  quantity: string;
}

export interface StorefrontLinkedInvoiceRow {
  id: string;
  branch_id: string;
  customer_id: string | null;
  invoice_number: string;
  currency_code: string;
  grand_total: string;
  amount_paid: string;
  amount_credited: string;
  status: string;
}

export interface BranchQrisAvailabilityRow {
  branch_id: string;
  has_qris: boolean;
}

export interface BranchGooglePlaceConfigRow {
  id: string;
  external_id: string;
  metadata: Record<string, unknown> | null;
}

export interface ReviewExistsQueryRow {
  id: string;
}

export interface GoogleReviewsStatusView {
  configured: boolean;
  api_key_configured: boolean;
  google_place_id: string | null;
  google_maps_url: string | null;
  google_rating: number | null;
  google_review_count: number | null;
  last_synced_at: string | null;
  mode: 'LIVE' | 'READY' | 'PENDING_API_KEY';
  message: string;
}

export interface BiteshipWebhookPayload {
  event?: string;
  order_id?: string;
  courier_waybill_id?: string;
  courier_tracking_id?: string;
  status?: string;
  note?: string;
}

export interface OrgIdRow {
  id: string;
}

export interface IndonesiaPostalCodeItem {
  postal_code: string;
  label: string;
  subdistrict: string;
  district: string;
  city: string;
  province: string;
}

export interface IndonesiaPostalCodeRow {
  postal_code: string;
  subdistrict: string;
  district: string;
  city: string;
  province: string;
  subdistrict_count: number;
}
