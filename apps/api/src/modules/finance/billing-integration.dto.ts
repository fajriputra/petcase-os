import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import type { BillingSourceType, QuickBillPaymentMethod } from './billing-integration.types';
import { BILLING_SOURCE_TYPES, QUICK_BILL_PAYMENT_METHODS } from './finance.constants';

const DEC_MONEY = /^\d{1,15}(\.\d{1,4})?$/;
const DEC_QTY_POSITIVE = /^(?=.*[1-9])\d{1,13}(\.\d{1,6})?$/;

export class BillingPreviewQueryDto {
  @IsIn(BILLING_SOURCE_TYPES)
  source_type!: BillingSourceType;

  @IsUUID()
  source_id!: string;
}

export class QuickBillLineInputDto {
  @IsString()
  @MinLength(2)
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
}

export class QuickBillInvoiceDto {
  @IsOptional()
  @IsIn(BILLING_SOURCE_TYPES)
  source_type?: BillingSourceType;

  @IsOptional()
  @IsUUID()
  source_id?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsUUID()
  customer_id?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency_code?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => QuickBillLineInputDto)
  lines!: QuickBillLineInputDto[];

  @IsOptional()
  @IsBoolean()
  pay_now?: boolean;

  @IsOptional()
  @IsIn(QUICK_BILL_PAYMENT_METHODS)
  payment_method?: QuickBillPaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  payment_reference?: string;
}
