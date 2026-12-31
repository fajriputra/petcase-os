import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type {
  BookingDepositType,
  CourierProvider,
  DeliveryMethod,
  StorefrontOrderStatus,
  StorefrontSettlementPaymentMethod,
} from './ecommerce.types';

const DELIVERY_METHODS: readonly DeliveryMethod[] = [
  'PICKUP',
  'BRANCH_COURIER',
  'THIRD_PARTY_COURIER',
];

const COURIER_CODE_REGEX = /^[A-Za-z0-9_-]{2,40}$/;

const ORDER_STATUSES: readonly StorefrontOrderStatus[] = [
  'PENDING_PAYMENT',
  'PAID',
  'PACKING',
  'READY_FOR_PICKUP',
  'SHIPPED',
  'COMPLETED',
  'CANCELLED',
];

const SETTLEMENT_PAYMENT_METHODS: readonly StorefrontSettlementPaymentMethod[] = [
  'CASH',
  'QRIS',
  'CARD',
  'BANK_TRANSFER',
  'EWALLET',
];

const BOOKING_DEPOSIT_TYPES: readonly BookingDepositType[] = ['FIXED', 'PERCENTAGE'];

const GALLERY_CATEGORIES = [
  'EXTERIOR',
  'INTERIOR',
  'GROOMING',
  'HOTEL',
  'CLINIC',
  'PRODUCTS',
  'TEAM',
] as const;

export class UpsertBranchPublicProfileDto {
  @IsBoolean()
  is_listed!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  headline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1200)
  description?: string;

  @IsBoolean()
  accepts_online_booking!: boolean;

  @IsBoolean()
  accepts_ecommerce!: boolean;

  @IsOptional()
  @IsBoolean()
  require_booking_deposit?: boolean;

  @IsOptional()
  @IsIn(BOOKING_DEPOSIT_TYPES)
  booking_deposit_type?: BookingDepositType;

  @IsOptional()
  @Matches(/^\d+(\.\d{1,4})?$/)
  booking_deposit_value?: string;

  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  delivery_radius_km?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Matches(COURIER_CODE_REGEX, { each: true })
  supported_couriers?: CourierProvider[];

  @IsOptional()
  @Matches(/^\d+(\.\d{1,4})?$/)
  base_shipping_fee?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  district?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  subdistrict?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  video_url?: string;

  @IsOptional()
  @IsBoolean()
  is_featured?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  featured_tagline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  featured_until?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  instagram_handle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  tiktok_handle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  website_url?: string;
}

export class UploadBranchGalleryPhotoDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  filename!: string;

  @IsString()
  @IsIn(['image/jpeg', 'image/png', 'image/webp'])
  mime_type!: string;

  @IsString()
  @IsNotEmpty()
  data_url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  caption?: string;

  @IsOptional()
  @IsIn(GALLERY_CATEGORIES)
  category?: 'EXTERIOR' | 'INTERIOR' | 'GROOMING' | 'HOTEL' | 'CLINIC' | 'PRODUCTS' | 'TEAM';

  @IsOptional()
  @IsBoolean()
  is_cover?: boolean;
}

export class UpdateBranchGalleryPhotoDto {
  @IsOptional()
  @IsIn(GALLERY_CATEGORIES)
  category?: 'EXTERIOR' | 'INTERIOR' | 'GROOMING' | 'HOTEL' | 'CLINIC' | 'PRODUCTS' | 'TEAM';

  @IsOptional()
  @IsString()
  @MaxLength(160)
  caption?: string;

  @IsOptional()
  @IsBoolean()
  is_cover?: boolean;
}

export class UploadBookingDepositProofDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  customer_phone!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  filename!: string;

  @IsString()
  @IsIn(['image/jpeg', 'image/png', 'image/webp'])
  mime_type!: string;

  @IsString()
  @IsNotEmpty()
  data_url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class PublicBookingCreateDto {
  @IsString()
  @IsNotEmpty()
  org_slug!: string;

  @IsString()
  @IsNotEmpty()
  branch_code!: string;

  @IsOptional()
  @IsUUID()
  service_id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  service_name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  customer_name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  customer_phone!: string;

  @IsOptional()
  @IsEmail()
  customer_email?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  pet_name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  species_label!: string;

  @IsOptional()
  @IsUUID()
  user_pet_id?: string;

  @IsISO8601()
  requested_start_at!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  voucher_code?: string;
}

export class StorefrontCheckoutItemDto {
  @IsUUID()
  product_variant_id!: string;

  @Matches(/^(?:[1-9]\d{0,5}(?:\.\d{1,4})?|0\.(?:0*[1-9]\d{0,3}))$/, {
    message: 'Jumlah produk harus lebih besar dari 0.',
  })
  quantity!: string;
}

export class CreatePublicStorefrontOrderDto {
  @IsString()
  @IsNotEmpty()
  org_slug!: string;

  @IsString()
  @IsNotEmpty()
  branch_code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  customer_name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  customer_phone!: string;

  @IsOptional()
  @IsEmail()
  customer_email?: string;

  @IsIn(DELIVERY_METHODS)
  delivery_method!: DeliveryMethod;

  @IsString()
  @Matches(COURIER_CODE_REGEX)
  courier_provider!: CourierProvider;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  shipping_address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  destination_province?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  destination_city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  destination_district?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  destination_subdistrict?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  destination_postal_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  destination_biteship_area_id?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  destination_latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  destination_longitude?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  voucher_code?: string;

  @IsOptional()
  @IsIn(['QRIS_DYNAMIC', 'QRIS_STATIC', 'PAY_ON_DELIVERY'])
  payment_method?: 'QRIS_DYNAMIC' | 'QRIS_STATIC' | 'PAY_ON_DELIVERY';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => StorefrontCheckoutItemDto)
  items!: StorefrontCheckoutItemDto[];
}

export class ValidatePublicStorefrontVoucherDto {
  @IsString()
  @IsNotEmpty()
  org_slug!: string;

  @IsString()
  @IsNotEmpty()
  branch_code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  voucher_code!: string;

  @Matches(/^\d+(?:\.\d{1,4})?$/, {
    message: 'Subtotal belanja harus berupa angka non-negatif.',
  })
  subtotal_amount!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  customer_phone?: string;
}

export class AdvanceStorefrontOrderDto {
  @IsIn(ORDER_STATUSES)
  status!: StorefrontOrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  tracking_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  location_note?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;

  @IsOptional()
  @IsIn(SETTLEMENT_PAYMENT_METHODS)
  settlement_payment_method?: StorefrontSettlementPaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  settlement_note?: string;
}

export class CreatePublicReviewDto {
  @IsString()
  @IsNotEmpty()
  org_slug!: string;

  @IsString()
  @IsNotEmpty()
  branch_code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  customer_name!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(800)
  comment?: string;

  @IsOptional()
  @IsIn(['STOREFRONT', 'ONLINE_ORDER', 'ONLINE_BOOKING', 'CLINIC_VISIT', 'POS_SALE'])
  verified_source_type?:
    'STOREFRONT' | 'ONLINE_ORDER' | 'ONLINE_BOOKING' | 'CLINIC_VISIT' | 'POS_SALE';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  source_reference?: string;
}

export class ReplyBranchReviewDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(800)
  reply_text!: string;
}

export class RejectPublicBookingDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  reason!: string;
}

export class CourierQuoteDto {
  @IsString()
  @IsNotEmpty()
  org_slug!: string;

  @IsString()
  @IsNotEmpty()
  branch_code!: string;

  @IsIn(DELIVERY_METHODS)
  delivery_method!: DeliveryMethod;

  @IsString()
  @Matches(COURIER_CODE_REGEX)
  courier_provider!: CourierProvider;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  destination_area_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  destination_postal_code?: string;

  @IsOptional()
  @Min(0)
  @Max(200)
  distance_km?: number;

  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(100000)
  weight_grams?: number;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  destination_latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  destination_longitude?: number;

  @IsOptional()
  @Matches(/^\d+(?:\.\d{1,4})?$/)
  subtotal_amount?: string;
}

export class DispatchCourierDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  tracking_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  pickup_notes?: string;
}

export class UpsertGoogleReviewsConfigDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  google_place_id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  google_maps_url?: string;
}

export class UploadStorefrontPaymentProofDto {
  @IsString()
  @MinLength(6)
  @MaxLength(32)
  customer_phone!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  filename!: string;

  @IsString()
  @IsIn(['image/jpeg', 'image/png', 'image/webp'])
  mime_type!: string;

  @IsString()
  @IsNotEmpty()
  data_url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}
