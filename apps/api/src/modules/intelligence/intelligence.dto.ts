import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { AiAssistKind } from './intelligence.types';

const AI_KINDS: readonly AiAssistKind[] = [
  'SOAP_DRAFT',
  'DISCHARGE_SUMMARY',
  'ADMIN_REPLY',
  'CLINICAL_SUMMARY',
];

export class CreateAiDraftDto {
  @IsIn(AI_KINDS)
  assist_kind!: AiAssistKind;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  target_resource_type?: string;

  @IsOptional()
  @IsUUID()
  target_resource_id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  input_summary!: string;
}

export class ReviewAiDraftDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(800)
  review_notes?: string;
}

export class ComputeDemandForecastDto {
  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(180)
  lookback_days?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  lead_time_days?: number;
}

export class IngestSupplierEdiDto {
  @IsUUID()
  supplier_id!: string;

  @IsOptional()
  @IsUUID()
  purchase_order_id?: string;

  @IsIn(['ASN_INBOUND', 'INVOICE_INBOUND'])
  message_type!: 'ASN_INBOUND' | 'INVOICE_INBOUND';

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  document_number!: string;

  @IsObject()
  payload!: Record<string, unknown>;
}
