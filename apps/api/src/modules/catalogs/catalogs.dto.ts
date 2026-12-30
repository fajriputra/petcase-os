import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
  ValidateNested,
} from 'class-validator';
import {
  DIAGNOSIS_CODE_REGEX,
  ISO_DATE_REGEX,
  OBSERVATION_VALUE_KINDS,
  RESOURCE_TYPES,
  SERVICE_CATEGORIES,
  SIGNED_DECIMAL_STR_REGEX,
  TIME_HHMM_REGEX,
} from './catalogs.constants';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const trimUpper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

const emptyToUndefinedUpper = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim().toUpperCase();
  return trimmed.length === 0 ? undefined : trimmed;
};

const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export class CreateDiagnosisDto {
  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MaxLength(32)
  code_system?: string;

  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @Matches(DIAGNOSIS_CODE_REGEX, {
    message:
      'Kode diagnosis harus 2–64 karakter (huruf kapital, angka, titik, garis bawah, atau tanda hubung).',
  })
  code?: string;

  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  display_name!: string;
}

export class UpdateDiagnosisDto {
  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MaxLength(32)
  code_system?: string;

  @IsOptional()
  @Transform(trimUpper)
  @IsString()
  @Matches(DIAGNOSIS_CODE_REGEX, {
    message:
      'Kode diagnosis harus 2–64 karakter (huruf kapital, angka, titik, garis bawah, atau tanda hubung).',
  })
  code?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  display_name?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateObservationTypeDto {
  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode observasi hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  display_name!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(32)
  default_unit?: string | null;

  @IsOptional()
  @IsIn(OBSERVATION_VALUE_KINDS)
  value_kind?: (typeof OBSERVATION_VALUE_KINDS)[number];
}

export class UpdateObservationTypeDto {
  @IsOptional()
  @Transform(trimUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode observasi hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  display_name?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(32)
  default_unit?: string | null;

  @IsOptional()
  @IsIn(OBSERVATION_VALUE_KINDS)
  value_kind?: (typeof OBSERVATION_VALUE_KINDS)[number];

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateProcedureDto {
  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode prosedur hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(64)
  category?: string | null;

  @IsString()
  @Matches(SIGNED_DECIMAL_STR_REGEX, { message: 'default_price harus string desimal valid.' })
  default_price!: string;

  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MaxLength(8)
  currency_code?: string;
}

export class UpdateProcedureDto {
  @IsOptional()
  @Transform(trimUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode prosedur hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(64)
  category?: string | null;

  @IsOptional()
  @IsString()
  @Matches(SIGNED_DECIMAL_STR_REGEX, { message: 'default_price harus string desimal valid.' })
  default_price?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateServiceDto {
  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode layanan hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  name!: string;

  @IsIn(SERVICE_CATEGORIES)
  category!: (typeof SERVICE_CATEGORIES)[number];

  @IsInt()
  @Min(5)
  @Max(1440)
  duration_minutes!: number;

  @IsString()
  @Matches(SIGNED_DECIMAL_STR_REGEX, { message: 'default_price harus string desimal valid.' })
  default_price!: string;

  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MaxLength(8)
  currency_code?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID('4')
  tax_rate_id?: string | null;
}

export class UpdateServiceDto {
  @IsOptional()
  @Transform(trimUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode layanan hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsIn(SERVICE_CATEGORIES)
  category?: (typeof SERVICE_CATEGORIES)[number];

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(1440)
  duration_minutes?: number;

  @IsOptional()
  @IsString()
  @Matches(SIGNED_DECIMAL_STR_REGEX, { message: 'default_price harus string desimal valid.' })
  default_price?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID('4')
  tax_rate_id?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateResourceDto {
  @IsIn(RESOURCE_TYPES)
  type!: (typeof RESOURCE_TYPES)[number];

  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode resource hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID('4')
  staff_user_id?: string | null;
}

export class UpdateResourceDto {
  @IsOptional()
  @IsIn(RESOURCE_TYPES)
  type?: (typeof RESOURCE_TYPES)[number];

  @IsOptional()
  @Transform(trimUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode resource hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID('4')
  staff_user_id?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class ResourceAvailabilitySlotDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  day_of_week?: number | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @Matches(ISO_DATE_REGEX)
  specific_date?: string | null;

  @IsString()
  @Matches(TIME_HHMM_REGEX, { message: 'start_time harus berformat HH:MM.' })
  start_time!: string;

  @IsString()
  @Matches(TIME_HHMM_REGEX, { message: 'end_time harus berformat HH:MM.' })
  end_time!: string;

  @IsBoolean()
  is_available!: boolean;
}

export class ReplaceResourceAvailabilityDto {
  @IsArray()
  @ArrayMaxSize(35)
  @ValidateNested({ each: true })
  @Type(() => ResourceAvailabilitySlotDto)
  slots!: ResourceAvailabilitySlotDto[];
}

export class CreateUnitOfMeasureDto {
  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode satuan hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsBoolean()
  is_fractional?: boolean;
}

export class UpdateUnitOfMeasureDto {
  @IsOptional()
  @Transform(trimUpper)
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode satuan hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsBoolean()
  is_fractional?: boolean;
}

export class CreateProductCategoryDto {
  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode kategori hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID('4')
  parent_id?: string | null;
}

export class UpdateProductCategoryDto {
  @IsOptional()
  @Transform(trimUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode kategori hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID('4')
  parent_id?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateTaxRateDto {
  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode pajak hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MaxLength(8)
  country_code?: string;

  @IsString()
  @Matches(SIGNED_DECIMAL_STR_REGEX, {
    message: 'rate_percent harus string desimal valid (mis. 11.00).',
  })
  rate_percent!: string;

  @IsOptional()
  @IsBoolean()
  is_inclusive?: boolean;

  @IsString()
  @Matches(ISO_DATE_REGEX, { message: 'effective_from harus berformat YYYY-MM-DD.' })
  effective_from!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @Matches(ISO_DATE_REGEX, { message: 'effective_until harus berformat YYYY-MM-DD.' })
  effective_until?: string | null;
}

export class UpdateTaxRateDto {
  @IsOptional()
  @Transform(trimUpper)
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode pajak hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @Transform(emptyToUndefinedUpper)
  @IsString()
  @MaxLength(8)
  country_code?: string;

  @IsOptional()
  @IsString()
  @Matches(SIGNED_DECIMAL_STR_REGEX, {
    message: 'rate_percent harus string desimal valid (mis. 11.00).',
  })
  rate_percent?: string;

  @IsOptional()
  @IsBoolean()
  is_inclusive?: boolean;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_REGEX, { message: 'effective_from harus berformat YYYY-MM-DD.' })
  effective_from?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @Matches(ISO_DATE_REGEX, { message: 'effective_until harus berformat YYYY-MM-DD.' })
  effective_until?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
