import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  CUSTOMER_ADDRESS_LABELS,
  CUSTOMER_CONTACT_TYPES,
  CUSTOMER_SORT_FIELDS,
} from './customers.constants';

export class CustomerContactInputDto {
  @IsIn(CUSTOMER_CONTACT_TYPES)
  type!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  value!: string;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;
}

export class CustomerAddressInputDto {
  @IsOptional()
  @IsIn(CUSTOMER_ADDRESS_LABELS)
  label?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(255)
  line1!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  line2?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  province?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  district?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  subdistrict?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  postal_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  biteship_area_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  country_code?: string;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;
}

export class CreateCustomerDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  full_name!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(160)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomerContactInputDto)
  contacts?: CustomerContactInputDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomerAddressInputDto)
  addresses?: CustomerAddressInputDto[];
}

export class UpdateCustomerDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  full_name?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(160)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomerContactInputDto)
  contacts?: CustomerContactInputDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomerAddressInputDto)
  addresses?: CustomerAddressInputDto[];
}

export class PseudonymizeCustomerDto {
  @IsString()
  @MinLength(4)
  @MaxLength(500)
  reason!: string;
}

export class ListCustomersQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsString()
  is_active?: string;

  @IsOptional()
  @IsString()
  has_pets?: string;

  @IsOptional()
  @IsIn(CUSTOMER_SORT_FIELDS)
  sort?: string;

  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}
