import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PRODUCT_KINDS, WAREHOUSE_TYPES } from './inventory.constants';

const DEC_POS = /^\d+(\.\d{1,6})?$/;
const DEC_SIGNED = /^-?\d+(\.\d{1,6})?$/;
const DEC_MONEY = /^\d+(\.\d{1,4})?$/;

export class CreateProductVariantInputDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  sku!: string;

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

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  sku!: string;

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
  @MinLength(1)
  @MaxLength(160)
  name?: string;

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

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  code!: string;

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

export class StockAdjustmentDto {
  @IsUUID()
  warehouse_id!: string;

  @IsUUID()
  product_variant_id!: string;

  @IsOptional()
  @IsUUID()
  batch_id?: string;

  @IsIn(['OPENING', 'ADJUSTMENT', 'WASTAGE', 'RETURN'])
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
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  code!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;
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
