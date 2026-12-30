import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  Validate,
  ValidateIf,
  ValidateNested,
  type ValidatorConstraintInterface,
  ValidatorConstraint,
} from 'class-validator';
import {
  MANUAL_ADJUSTMENT_MOVEMENT_TYPES,
  PRODUCT_KINDS,
  STOCK_MOVEMENT_TYPES,
  WAREHOUSE_TYPES,
} from './inventory.constants';

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export function isValidCalendarDateString(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const datePart = raw.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() + 1 === month && d.getUTCDate() === day;
}

@ValidatorConstraint({ name: 'isRealCalendarDate', async: false })
class IsRealCalendarDateConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return isValidCalendarDateString(value);
  }

  defaultMessage(): string {
    return 'Tanggal harus berupa tanggal kalender yang valid (YYYY-MM-DD).';
  }
}

const DEC_POS = /^\d+(\.\d{1,6})?$/;
const DEC_SIGNED = /^-?\d+(\.\d{1,6})?$/;
const DEC_MONEY = /^\d+(\.\d{1,4})?$/;

export class CreateProductVariantInputDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  sku?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  barcode?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(24)
  base_unit!: string;

  @IsOptional()
  @IsUUID()
  unit_of_measure_id?: string;

  @IsString()
  @Matches(DEC_MONEY)
  sell_price!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency_code?: string;

  @IsOptional()
  @IsUUID()
  tax_rate_id?: string;

  @IsOptional()
  @IsString()
  @Matches(DEC_POS)
  reorder_level?: string;
}

export class CreateProductDto {
  @IsOptional()
  @IsUUID()
  category_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  sku?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsIn(PRODUCT_KINDS)
  kind!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  image_url?: string | null;

  @IsOptional()
  @IsBoolean()
  track_batch?: boolean;

  @IsOptional()
  @IsBoolean()
  track_expiry?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateProductVariantInputDto)
  variants?: CreateProductVariantInputDto[];
}

export class UpdateProductDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  sku?: string;

  @IsOptional()
  @IsIn(PRODUCT_KINDS)
  kind?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsUUID()
  category_id?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  image_url?: string | null;

  @IsOptional()
  @IsBoolean()
  track_batch?: boolean;

  @IsOptional()
  @IsBoolean()
  track_expiry?: boolean;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UploadProductImageDto {
  @IsString()
  @MinLength(20)
  @MaxLength(7_500_000)
  data_url!: string;
}

export class UpdateProductVariantDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  sku?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(24)
  base_unit?: string;

  @IsOptional()
  @IsString()
  @Matches(DEC_MONEY)
  sell_price?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  barcode?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateWarehouseDto {
  @IsOptional()
  @IsUUID()
  branch_id?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsIn(WAREHOUSE_TYPES)
  warehouse_type!: string;

  @IsOptional()
  @IsBoolean()
  blind_stock_opname?: boolean;
}

export class UpdateWarehouseDto {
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
  @IsIn(WAREHOUSE_TYPES)
  warehouse_type?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsBoolean()
  blind_stock_opname?: boolean | null;
}

export class ListProductsQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(PRODUCT_KINDS)
  kind?: (typeof PRODUCT_KINDS)[number];

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  warehouse_id?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(16)
  page?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(16)
  page_size?: string;
}

export class ListStockMovementsQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  warehouse_id?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  product_variant_id?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(STOCK_MOVEMENT_TYPES)
  movement_type?: (typeof STOCK_MOVEMENT_TYPES)[number];

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsDateString()
  @Validate(IsRealCalendarDateConstraint)
  date_from?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsDateString()
  @Validate(IsRealCalendarDateConstraint)
  date_to?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(16)
  page?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(16)
  page_size?: string;
}

export class StockAdjustmentDto {
  @IsUUID()
  warehouse_id!: string;

  @IsUUID()
  product_variant_id!: string;

  @IsOptional()
  @IsUUID()
  batch_id?: string;

  @IsIn(MANUAL_ADJUSTMENT_MOVEMENT_TYPES)
  movement_type!: 'OPENING' | 'ADJUSTMENT' | 'WASTAGE' | 'RETURN';

  @IsString()
  @Matches(DEC_SIGNED)
  quantity_delta!: string;

  @IsOptional()
  @IsString()
  @Matches(DEC_MONEY)
  unit_cost?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class ReverseStockMovementDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CorrectStockMovementDto {
  @IsString()
  @Matches(DEC_SIGNED)
  quantity_delta!: string;

  @IsOptional()
  @IsString()
  @Matches(DEC_MONEY)
  unit_cost?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class CreateStockCountDto {
  @IsUUID()
  warehouse_id!: string;

  @IsOptional()
  @IsBoolean()
  is_blind_count?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class StockCountLineInputDto {
  @IsUUID()
  line_id!: string;

  @IsString()
  @Matches(DEC_POS)
  counted_quantity!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class UpdateStockCountLinesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => StockCountLineInputDto)
  lines!: StockCountLineInputDto[];
}

export class StockVersionDto {
  @IsInt()
  @Min(1)
  version!: number;
}

export class TransferLineInputDto {
  @IsUUID()
  product_variant_id!: string;

  @IsOptional()
  @IsUUID()
  source_batch_id?: string;

  @IsString()
  @Matches(DEC_POS)
  quantity_requested!: string;
}

export class CreateWarehouseLocationDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;
}

export class UpdateWarehouseLocationDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateStockTransferDto {
  @IsUUID()
  source_warehouse_id!: string;

  @IsUUID()
  destination_warehouse_id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => TransferLineInputDto)
  lines!: TransferLineInputDto[];
}

export class UpdateStockTransferDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsUUID()
  source_warehouse_id?: string;

  @IsOptional()
  @IsUUID()
  destination_warehouse_id?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => TransferLineInputDto)
  lines?: TransferLineInputDto[];
}
