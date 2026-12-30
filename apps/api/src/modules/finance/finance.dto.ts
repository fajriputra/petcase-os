import { Type } from 'class-transformer';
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
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  CASH_MANUAL_MOVEMENT_TYPES,
  DISCOUNT_TYPES,
  PAYMENT_METHODS,
  QRIS_MODES,
} from './finance.constants';

const DEC_MONEY = /^\d{1,15}(\.\d{1,4})?$/;
const DEC_MONEY_POSITIVE = /^(?=.*[1-9])\d{1,15}(\.\d{1,4})?$/;
const DEC_QTY_POSITIVE = /^(?=.*[1-9])\d{1,13}(\.\d{1,6})?$/;

export class OpenCashSessionDto {
  @IsString()
  @Matches(DEC_MONEY)
  opening_balance!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency_code?: string;

  @IsOptional()
  @IsDateString()
  business_date?: string;
}

export class AddCashMovementDto {
  @IsIn(CASH_MANUAL_MOVEMENT_TYPES)
  movement_type!: 'CASH_IN' | 'CASH_OUT';

  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  amount!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  notes!: string;
}

export class CloseCashSessionDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsString()
  @Matches(DEC_MONEY)
  counted_close_amount!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  variance_note?: string;
}

export class InvoiceLineInputDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  description!: string;

  @IsString()
  @Matches(DEC_QTY_POSITIVE)
  quantity!: string;

  @IsString()
  @Matches(DEC_MONEY)
  unit_price!: string;

  @IsOptional()
  @IsString()
  @Matches(DEC_MONEY)
  discount_amount?: string;

  @IsOptional()
  @IsUUID()
  tax_rate_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  source_type?: string;

  @IsOptional()
  @IsUUID()
  source_id?: string;
}

export class CreateInvoiceDto {
  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency_code?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineInputDto)
  lines!: InvoiceLineInputDto[];
}

export class FinanceVersionDto {
  @IsInt()
  @Min(1)
  version!: number;
}

export class VoidInvoiceDto extends FinanceVersionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  void_reason!: string;
}

export class PaymentAllocationInputDto {
  @IsUUID()
  invoice_id!: string;

  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  amount!: string;
}

export class CreatePaymentDto {
  @IsIn(PAYMENT_METHODS)
  payment_method!: string;

  @IsOptional()
  @IsIn(QRIS_MODES)
  qris_mode?: 'STATIC' | 'DYNAMIC';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  provider?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  provider_ref?: string;

  @IsOptional()
  @IsUUID()
  proof_file_asset_id?: string;

  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  amount!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency_code?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PaymentAllocationInputDto)
  allocations!: PaymentAllocationInputDto[];
}

export class CreateCreditNoteDto {
  @IsUUID()
  invoice_id!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  amount!: string;
}

export class CreateRefundDto {
  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  amount!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @IsOptional()
  @IsUUID()
  credit_note_id?: string;
}

export class CreateExpenseDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  category!: string;

  @IsOptional()
  @IsUUID()
  coa_account_id?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  description!: string;

  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  amount!: string;

  @IsOptional()
  @IsDateString()
  incurred_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  vendor_name?: string;
}

export class UpdateExpenseDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUUID()
  coa_account_id?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  amount?: string;

  @IsOptional()
  @IsDateString()
  incurred_date?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(160)
  vendor_name?: string | null;
}

export class PosSaleLineInputDto {
  @IsUUID()
  product_variant_id!: string;

  @IsOptional()
  @IsUUID()
  batch_id?: string;

  @IsString()
  @Matches(DEC_QTY_POSITIVE)
  quantity!: string;
}

export class CompletePosSaleDto {
  @IsUUID()
  warehouse_id!: string;

  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsIn(PAYMENT_METHODS)
  payment_method!: string;

  @IsOptional()
  @IsIn(QRIS_MODES)
  qris_mode?: 'STATIC' | 'DYNAMIC';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  voucher_code?: string;

  @IsOptional()
  @IsString()
  @Matches(DEC_MONEY)
  cash_received?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PosSaleLineInputDto)
  lines!: PosSaleLineInputDto[];
}

export class CreateVoucherDto {
  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsIn(DISCOUNT_TYPES)
  discount_type!: 'PERCENTAGE' | 'FIXED_AMOUNT';

  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  discount_value!: string;

  @IsOptional()
  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  max_discount_amount?: string;

  @IsOptional()
  @IsString()
  @Matches(DEC_MONEY)
  min_order_amount?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  usage_limit_total?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  usage_limit_per_customer?: number;

  @IsDateString()
  starts_at!: string;

  @IsDateString()
  ends_at!: string;
}

export class UpdateVoucherDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUUID()
  branch_id?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsIn(DISCOUNT_TYPES)
  discount_type?: 'PERCENTAGE' | 'FIXED_AMOUNT';

  @IsOptional()
  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  discount_value?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  max_discount_amount?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @Matches(DEC_MONEY)
  min_order_amount?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1)
  usage_limit_total?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1)
  usage_limit_per_customer?: number | null;

  @IsOptional()
  @IsDateString()
  starts_at?: string;

  @IsOptional()
  @IsDateString()
  ends_at?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class LoyaltyTierConfigDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsInt()
  @Min(0)
  min_points!: number;

  @IsInt()
  @Min(0)
  @Max(50)
  discount_percent!: number;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  perk_label?: string;
}

export class ValidateVoucherDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  code!: string;

  @IsString()
  @Matches(DEC_MONEY)
  order_subtotal!: string;

  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsUUID()
  branch_id?: string;
}

export class UpsertLoyaltyProgramDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsString()
  @Matches(DEC_QTY_POSITIVE)
  points_per_currency_unit!: string;

  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  currency_unit_amount!: string;

  @IsString()
  @Matches(DEC_MONEY_POSITIVE)
  point_redemption_value!: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LoyaltyTierConfigDto)
  tiers_json?: LoyaltyTierConfigDto[];
}

export class RedeemLoyaltyPointsDto {
  @IsInt()
  @Min(1)
  points!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
