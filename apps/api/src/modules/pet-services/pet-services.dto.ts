import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { GROOMING_CHECKLIST_PHASES } from './pet-services.constants';

const POSITIVE_MONEY_REGEX = /^(?!0+(?:\.0+)?$)\d{1,16}(?:\.\d{1,4})?$/;
const ROOM_TIER_CODE_REGEX = /^[A-Za-z0-9_-]{2,40}$/;

export class CreateGroomingBookingDto {
  @IsUUID()
  customer_id!: string;

  @IsUUID()
  pet_id!: string;

  @IsUUID()
  service_id!: string;

  @IsOptional()
  @IsUUID()
  station_resource_id?: string;

  @IsOptional()
  @IsUUID()
  groomer_user_id?: string;

  @IsDateString()
  scheduled_starts_at!: string;

  @IsDateString()
  scheduled_ends_at!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  intake_condition_note?: string;
}

export class TransitionGroomingStatusDto {
  @IsIn(['CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])
  status!: 'CHECKED_IN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  intake_condition_note?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  completion_notes?: string;
}

export class CreateGroomingChecklistDto {
  @IsIn(GROOMING_CHECKLIST_PHASES)
  phase!: (typeof GROOMING_CHECKLIST_PHASES)[number];

  @IsObject()
  items_json!: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class CreateBoardingRoomDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @Matches(ROOM_TIER_CODE_REGEX, {
    message:
      'Kode tipe kamar hanya boleh huruf, angka, garis bawah, atau tanda hubung (2–40 karakter).',
  })
  room_tier?: string;

  @Matches(POSITIVE_MONEY_REGEX, {
    message: 'daily_rate harus berupa angka desimal positif yang valid',
  })
  daily_rate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency_code?: string;
}

export class CreateBoardingRoomTierDto {
  @IsOptional()
  @IsString()
  @Matches(ROOM_TIER_CODE_REGEX, {
    message: 'Kode tipe kamar hanya boleh huruf, angka, garis bawah, atau tanda hubung.',
  })
  code?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @Matches(POSITIVE_MONEY_REGEX, {
    message: 'Tarif default harian harus berupa angka desimal positif yang valid.',
  })
  default_daily_rate?: string;
}

export class UpdateBoardingRoomDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(ROOM_TIER_CODE_REGEX)
  room_tier?: string;

  @IsOptional()
  @Matches(POSITIVE_MONEY_REGEX, {
    message: 'daily_rate harus berupa angka desimal positif yang valid',
  })
  daily_rate?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateBoardingReservationDto {
  @IsUUID()
  customer_id!: string;

  @IsUUID()
  pet_id!: string;

  @IsDateString()
  planned_check_in!: string;

  @IsDateString()
  planned_check_out!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feeding_instructions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  medication_instructions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  special_notes?: string;

  @IsOptional()
  @IsBoolean()
  require_deposit?: boolean;

  @IsOptional()
  @Matches(/^\d{1,16}(?:\.\d{1,4})?$/, {
    message: 'deposit_amount harus berupa angka desimal valid',
  })
  deposit_amount?: string;
}

export class ConfirmBoardingDepositDto {
  @Matches(POSITIVE_MONEY_REGEX, {
    message: 'amount_paid harus berupa angka desimal positif yang valid',
  })
  amount_paid!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  payment_method?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reference_note?: string;
}

export class UpdateBoardingReservationDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsIn(['CONFIRMED', 'CANCELLED', 'NO_SHOW'])
  status?: 'CONFIRMED' | 'CANCELLED' | 'NO_SHOW';

  @IsOptional()
  @IsDateString()
  planned_check_in?: string;

  @IsOptional()
  @IsDateString()
  planned_check_out?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feeding_instructions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  medication_instructions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  special_notes?: string;
}

export class CheckInBoardingDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsUUID()
  boarding_facility_room_id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  check_in_assessment?: string;
}

export class CreateBoardingDailyLogDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'log_date harus berformat YYYY-MM-DD' })
  log_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  appetite_notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  activity_notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  medication_given_notes?: string;

  @IsOptional()
  @IsBoolean()
  is_shared_with_customer?: boolean;

  @IsOptional()
  @IsUUID()
  photo_file_asset_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  photo_caption?: string;
}
