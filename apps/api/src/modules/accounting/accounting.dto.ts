import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { GL_ACCOUNT_TYPES, GL_NORMAL_BALANCES } from './accounting.constants';

const DEC_MONEY = /^\d+(\.\d{1,4})?$/;

export class CreateGlAccountDto {
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsIn(GL_ACCOUNT_TYPES)
  account_type!: (typeof GL_ACCOUNT_TYPES)[number];

  @IsOptional()
  @IsIn(GL_NORMAL_BALANCES)
  normal_balance?: (typeof GL_NORMAL_BALANCES)[number];

  @IsOptional()
  @IsUUID()
  parent_account_id?: string;
}

export class CreateGlPeriodDto {
  @IsString()
  @MinLength(4)
  @MaxLength(32)
  period_code!: string;

  @IsDateString()
  starts_on!: string;

  @IsDateString()
  ends_on!: string;
}

export class CreateGlJournalLineDto {
  @IsUUID()
  account_id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  memo?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : value))
  @IsString()
  @Matches(DEC_MONEY)
  debit?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : value))
  @IsString()
  @Matches(DEC_MONEY)
  credit?: string;
}

export class CreateGlJournalDto {
  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @IsOptional()
  @IsUUID()
  period_id?: string;

  @IsDateString()
  entry_date!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  source_type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  source_id?: string;

  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => CreateGlJournalLineDto)
  lines!: CreateGlJournalLineDto[];
}

export class CreateEfakturDto {
  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @IsOptional()
  @IsUUID()
  invoice_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  faktur_serial_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  buyer_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  buyer_npwp?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: 'tax_period harus berformat YYYY-MM.' })
  tax_period?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : value))
  @IsString()
  @Matches(DEC_MONEY)
  dpp_amount?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : value))
  @IsString()
  @Matches(DEC_MONEY)
  ppn_amount?: string;
}
