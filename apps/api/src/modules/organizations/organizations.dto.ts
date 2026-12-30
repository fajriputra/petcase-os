import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const DECIMAL_STR_REGEX = /^-?\d+(\.\d{1,8})?$/;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class CreateOrganizationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(80)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug hanya boleh huruf kecil, angka, dan tanda hubung.',
  })
  slug!: string;

  @IsIn(['PETSHOP', 'VETERINARY_PRACTICE', 'VETERINARY_CLINIC', 'ANIMAL_HOSPITAL', 'MIXED'])
  business_type!:
    'PETSHOP' | 'VETERINARY_PRACTICE' | 'VETERINARY_CLINIC' | 'ANIMAL_HOSPITAL' | 'MIXED';

  @IsOptional()
  @IsString()
  @MaxLength(8)
  country_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  locale?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency_code?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  default_branch_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  plan_code?: string;
}

export class UpdateOrganizationDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  locale?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency_code?: string;

  @IsOptional()
  @IsBoolean()
  blind_stock_opname?: boolean;

  @IsOptional()
  @IsBoolean()
  is_tax_registered?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(64)
  tax_registration_no?: string | null;
}

export class UpdateOrganizationLogoDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUUID('4', { message: 'file_asset_id harus berupa UUID valid atau null.' })
  file_asset_id?: string | null;
}

export class CreateBranchDto {
  @IsOptional()
  @ValidateIf((_, v) => (typeof v === 'string' ? v.trim() !== '' : v !== null && v !== undefined))
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode cabang hanya boleh huruf kapital, angka, strip, atau garis bawah.',
  })
  code?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsOptional()
  @IsString()
  @Matches(DECIMAL_STR_REGEX, { message: 'latitude harus berupa string desimal valid.' })
  latitude?: string;

  @IsOptional()
  @IsString()
  @Matches(DECIMAL_STR_REGEX, { message: 'longitude harus berupa string desimal valid.' })
  longitude?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  province_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  city_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  district_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  village_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  postal_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  biteship_area_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsBoolean()
  is_24_hours?: boolean;

  @IsOptional()
  @IsBoolean()
  is_emergency_ready?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(32)
  emergency_phone?: string | null;

  @IsOptional()
  @IsBoolean()
  is_public_listed?: boolean;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  max_daily_grooming_bookings?: number | null;
}

export class UpdateBranchDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(500)
  address?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(32)
  phone?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined && v !== '')
  @IsString()
  @Matches(DECIMAL_STR_REGEX, { message: 'latitude harus berupa string desimal valid.' })
  latitude?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined && v !== '')
  @IsString()
  @Matches(DECIMAL_STR_REGEX, { message: 'longitude harus berupa string desimal valid.' })
  longitude?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  province_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  city_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  district_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  village_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  postal_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  biteship_area_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsBoolean()
  is_24_hours?: boolean;

  @IsOptional()
  @IsBoolean()
  is_emergency_ready?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(32)
  emergency_phone?: string | null;

  @IsOptional()
  @IsBoolean()
  is_public_listed?: boolean;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  max_daily_grooming_bookings?: number | null;
}

export class OperatingHourItemDto {
  @IsInt()
  @Min(0)
  @Max(6)
  day_of_week!: number;

  @IsBoolean()
  is_closed!: boolean;

  @IsOptional()
  @IsString()
  @Matches(TIME_HHMM_REGEX, { message: 'open_time harus berformat HH:MM (00:00–23:59).' })
  open_time?: string | null;

  @IsOptional()
  @IsString()
  @Matches(TIME_HHMM_REGEX, { message: 'close_time harus berformat HH:MM (00:00–23:59).' })
  close_time?: string | null;
}

export class ReplaceOperatingHoursDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => OperatingHourItemDto)
  hours!: OperatingHourItemDto[];
}

export class CreateBranchHolidayDto {
  @IsString()
  @Matches(ISO_DATE_REGEX, { message: 'holiday_date harus berformat YYYY-MM-DD.' })
  holiday_date!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsBoolean()
  is_closed?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @Matches(TIME_HHMM_REGEX, { message: 'open_time harus berformat HH:MM (00:00–23:59).' })
  open_time?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @Matches(TIME_HHMM_REGEX, { message: 'close_time harus berformat HH:MM (00:00–23:59).' })
  close_time?: string | null;
}

export class CreateDepartmentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_-]+$/)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;
}

export class UpdateDepartmentDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;
}

export class UpdateBranchStaticQrisDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUUID('4')
  file_asset_id?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(150)
  merchant_name?: string | null;
}
