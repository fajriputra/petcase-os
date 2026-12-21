import { Type } from 'class-transformer';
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
  DECIMAL_STR_REGEX,
  ISO_DATE_REGEX,
  OBSERVATION_VALUE_KINDS,
  RESOURCE_TYPES,
  SERVICE_CATEGORIES,
  TIME_HHMM_REGEX,
} from './catalogs.constants';

export class CreateDiagnosisDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  code_system?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  display_name!: string;
}

export class CreateObservationTypeDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode observasi hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  display_name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  default_unit?: string;

  @IsOptional()
  @IsIn(OBSERVATION_VALUE_KINDS)
  value_kind?: (typeof OBSERVATION_VALUE_KINDS)[number];
}

export class CreateProcedureDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode prosedur hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string;

  @IsString()
  @Matches(DECIMAL_STR_REGEX, { message: 'default_price harus string desimal valid.' })
  default_price!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency_code?: string;
}

export class UpdateProcedureDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string;

  @IsOptional()
  @IsString()
  @Matches(DECIMAL_STR_REGEX, { message: 'default_price harus string desimal valid.' })
  default_price?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateServiceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode layanan hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsIn(SERVICE_CATEGORIES)
  category!: (typeof SERVICE_CATEGORIES)[number];

  @IsInt()
  @Min(5)
  @Max(1440)
  duration_minutes!: number;

  @IsString()
  @Matches(DECIMAL_STR_REGEX, { message: 'default_price harus string desimal valid.' })
  default_price!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency_code?: string;

  @IsOptional()
  @IsUUID('4')
  tax_rate_id?: string | null;
}

export class UpdateServiceDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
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
  @Matches(DECIMAL_STR_REGEX, { message: 'default_price harus string desimal valid.' })
  default_price?: string;

  @IsOptional()
  @IsUUID('4')
  tax_rate_id?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateResourceDto {
  @IsIn(RESOURCE_TYPES)
  type!: (typeof RESOURCE_TYPES)[number];

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode resource hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsUUID('4')
  staff_user_id?: string | null;
}

export class UpdateResourceDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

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
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode satuan hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsBoolean()
  is_fractional?: boolean;
}

export class CreateProductCategoryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode kategori hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsUUID('4')
  parent_id?: string | null;
}

export class UpdateProductCategoryDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateTaxRateDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Kode pajak hanya boleh huruf kapital, angka, tanda hubung, atau garis bawah.',
  })
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  country_code?: string;

  @IsString()
  @Matches(DECIMAL_STR_REGEX, { message: 'rate_percent harus string desimal valid (mis. 11.00).' })
  rate_percent!: string;

  @IsOptional()
  @IsBoolean()
  is_inclusive?: boolean;

  @IsString()
  @Matches(ISO_DATE_REGEX, { message: 'effective_from harus berformat YYYY-MM-DD.' })
  effective_from!: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_REGEX, { message: 'effective_until harus berformat YYYY-MM-DD.' })
  effective_until?: string | null;
}

export class UpdateTaxRateDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_REGEX)
  effective_until?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
