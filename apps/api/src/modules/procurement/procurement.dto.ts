import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const DEC_POS = /^\d+(\.\d{1,6})?$/;
const DEC_MONEY = /^\d+(\.\d{1,4})?$/;

export class CreateSupplierDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  tax_id?: string;
}

export class UpdateSupplierDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(40)
  phone?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  address?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(64)
  tax_id?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreatePoLineInputDto {
  @IsUUID()
  product_variant_id!: string;

  @IsString()
  @Matches(DEC_POS)
  quantity_ordered!: string;

  @IsString()
  @Matches(DEC_MONEY)
  unit_cost!: string;

  @IsOptional()
  @IsString()
  @Matches(DEC_MONEY)
  tax_amount?: string;
}

export class CreatePurchaseOrderDto {
  @IsUUID()
  supplier_id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency_code?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsDateString()
  expected_at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreatePoLineInputDto)
  lines!: CreatePoLineInputDto[];
}

export class UpdatePurchaseOrderDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsUUID()
  supplier_id?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsDateString()
  expected_at?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreatePoLineInputDto)
  lines?: CreatePoLineInputDto[];
}

export class CreateSupplierReturnLineDto {
  @IsUUID()
  product_variant_id!: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsUUID()
  product_batch_id?: string | null;

  @IsString()
  @Matches(DEC_POS)
  quantity!: string;

  @IsString()
  @Matches(DEC_MONEY)
  unit_cost!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class CreateSupplierReturnDto {
  @IsUUID()
  warehouse_id!: string;

  @IsUUID()
  supplier_id!: string;

  @IsOptional()
  @IsUUID()
  purchase_order_id?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateSupplierReturnLineDto)
  lines!: CreateSupplierReturnLineDto[];
}

export class UpdateSupplierReturnDto {
  @IsOptional()
  @IsUUID()
  warehouse_id?: string;

  @IsOptional()
  @IsUUID()
  supplier_id?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsUUID()
  purchase_order_id?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateSupplierReturnLineDto)
  lines?: CreateSupplierReturnLineDto[];
}

export class PoVersionDto {
  @IsInt()
  @Min(1)
  version!: number;
}

export class ReceivePoLineInputDto {
  @IsUUID()
  purchase_order_line_id!: string;

  @IsString()
  @Matches(DEC_POS)
  quantity_received!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  batch_number?: string;

  @IsOptional()
  @IsDateString()
  expires_at?: string;

  @IsOptional()
  @IsDateString()
  manufactured_at?: string;
}

export class ReceivePurchaseOrderDto {
  @IsUUID()
  warehouse_id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReceivePoLineInputDto)
  lines!: ReceivePoLineInputDto[];
}
