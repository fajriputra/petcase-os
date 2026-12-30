import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ACCOUNTING_REPORT_TYPES,
  GL_ACCOUNT_TYPES,
  GL_JOURNAL_STATUSES,
  GL_NORMAL_BALANCES,
  type AccountingReportType,
  type GlAccountType,
  type GlJournalStatus,
  type GlNormalBalance,
} from './accounting.constants';

const DEC_MONEY = /^\d+(\.\d{1,4})?$/;

const emptyStringToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export class CreateGlAccountDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(32)
  code?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @IsIn(GL_ACCOUNT_TYPES)
  account_type!: GlAccountType;

  @IsOptional()
  @IsIn(GL_NORMAL_BALANCES)
  normal_balance?: GlNormalBalance;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  parent_account_id?: string;
}

export class UpdateGlAccountDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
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
  @Transform(emptyStringToUndefined)
  @IsUUID()
  branch_id?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  period_id?: string;

  @IsDateString()
  entry_date!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  description!: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(64)
  source_type?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(120)
  source_id?: string;

  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => CreateGlJournalLineDto)
  lines!: CreateGlJournalLineDto[];
}

export class UpdateGlJournalDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  branch_id?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  period_id?: string;

  @IsDateString()
  entry_date!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  description!: string;

  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => CreateGlJournalLineDto)
  lines!: CreateGlJournalLineDto[];
}

export class ListJournalsQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(GL_JOURNAL_STATUSES)
  status?: GlJournalStatus;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsDateString({}, { message: 'Parameter from harus berupa tanggal ISO YYYY-MM-DD yang valid.' })
  from?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsDateString({}, { message: 'Parameter to harus berupa tanggal ISO YYYY-MM-DD yang valid.' })
  to?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(64)
  source_type?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(10)
  page?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(10)
  page_size?: string;
}

export class DateRangeReportQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsDateString({}, { message: 'Parameter from harus berupa tanggal ISO YYYY-MM-DD yang valid.' })
  from?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsDateString({}, { message: 'Parameter to harus berupa tanggal ISO YYYY-MM-DD yang valid.' })
  to?: string;
}

export class TrialBalanceQueryDto extends DateRangeReportQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(GL_ACCOUNT_TYPES)
  account_type?: GlAccountType;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(10)
  page?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(10)
  page_size?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(['true', 'false', '1', '0'])
  all?: string;
}

export class BalanceSheetQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsDateString({}, { message: 'Parameter as_of harus berupa tanggal ISO YYYY-MM-DD yang valid.' })
  as_of?: string;
}

export class ExportReportCsvQueryDto {
  @IsIn(ACCOUNTING_REPORT_TYPES, {
    message: 'Parameter report harus salah satu dari: trial-balance, profit-loss, balance-sheet.',
  })
  report!: AccountingReportType;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsDateString({}, { message: 'Parameter from harus berupa tanggal ISO YYYY-MM-DD yang valid.' })
  from?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsDateString({}, { message: 'Parameter to harus berupa tanggal ISO YYYY-MM-DD yang valid.' })
  to?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsDateString({}, { message: 'Parameter as_of harus berupa tanggal ISO YYYY-MM-DD yang valid.' })
  as_of?: string;
}

export class CreateEfakturDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  branch_id?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  invoice_id?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(64)
  faktur_serial_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  buyer_name?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(32)
  buyer_npwp?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(16)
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

export class UpdateEfakturDto {
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @IsUUID()
  invoice_id?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  faktur_serial_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  buyer_name?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(32)
  buyer_npwp?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(16)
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

export class EligibleEfakturInvoicesQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  include_invoice_id?: string;
}
