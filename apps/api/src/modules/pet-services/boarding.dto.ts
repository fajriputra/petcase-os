import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';

export function isValidCalendarDate(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() + 1 === month &&
    probe.getUTCDate() === day
  );
}

@ValidatorConstraint({ name: 'isValidBoardingCalendarDate', async: false })
class IsValidBoardingCalendarDateConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return isValidCalendarDate(value);
  }

  defaultMessage(): string {
    return 'log_date harus berupa tanggal kalender yang valid (mis. 2026-02-28).';
  }
}

const POSITIVE_MONEY_REGEX = /^(?!0+(?:\.0+)?$)\d{1,16}(?:\.\d{1,4})?$/;
const ROOM_TIER_CODE_REGEX = /^[A-Za-z0-9_-]{2,40}$/;

export class CreateBoardingZoneDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  max_rooms?: number | null;
}

export class UpdateBoardingZoneDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  max_rooms?: number | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateBoardingRoomDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsUUID()
  zone_id?: string | null;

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
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsUUID()
  zone_id?: string | null;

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
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsUUID()
  pet_id?: string;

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
  feeding_instructions?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  medication_instructions?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  special_notes?: string | null;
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

export const BOARDING_SETTLEMENT_PAYMENT_METHODS = [
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'EWALLET',
  'QRIS',
] as const;

export type BoardingSettlementPaymentMethod =
  (typeof BOARDING_SETTLEMENT_PAYMENT_METHODS)[number];

export class CheckOutBoardingStayDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  check_out_notes?: string;

  @IsOptional()
  @IsBoolean()
  create_invoice?: boolean;

  @IsOptional()
  @IsBoolean()
  pay_remaining_now?: boolean;

  @IsOptional()
  @IsIn(BOARDING_SETTLEMENT_PAYMENT_METHODS)
  payment_method?: BoardingSettlementPaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  payment_reference?: string;
}

export class CreateBoardingDailyLogDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'log_date harus berformat YYYY-MM-DD' })
  @Validate(IsValidBoardingCalendarDateConstraint)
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
