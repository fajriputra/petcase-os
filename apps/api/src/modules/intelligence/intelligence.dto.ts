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
  ValidateIf,
} from 'class-validator';
import type {
  AiAssistKind,
  AiReviewStatus,
  EdiMessageDirection,
  EdiMessageType,
} from './intelligence.types';

export const AI_ASSIST_KINDS: readonly AiAssistKind[] = [
  'SOAP_DRAFT',
  'DISCHARGE_SUMMARY',
  'ADMIN_REPLY',
  'CLINICAL_SUMMARY',
];

export const AI_REVIEW_STATUSES: readonly AiReviewStatus[] = ['DRAFT', 'APPROVED', 'REJECTED'];

export const EDI_MESSAGE_DIRECTIONS: readonly EdiMessageDirection[] = ['OUTBOUND', 'INBOUND'];

export const EDI_MESSAGE_TYPES: readonly EdiMessageType[] = [
  'PO_OUTBOUND',
  'ASN_INBOUND',
  'INVOICE_INBOUND',
];

export const EDI_INBOUND_MESSAGE_TYPES = ['ASN_INBOUND', 'INVOICE_INBOUND'] as const;

export const EDI_INBOUND_STATUSES = [
  'RECEIVED',
  'ACKNOWLEDGED',
  'DISCREPANCY',
  'PROCESSED',
] as const;

export class CreateAiDraftDto {
  @IsIn(AI_ASSIST_KINDS)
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

  @IsIn(EDI_INBOUND_MESSAGE_TYPES)
  message_type!: (typeof EDI_INBOUND_MESSAGE_TYPES)[number];

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  document_number!: string;

  @IsObject()
  payload!: Record<string, unknown>;
}

export class UpdateSupplierEdiDto {
  @IsOptional()
  @IsUUID()
  supplier_id?: string;

  @IsOptional()
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined)
  @IsUUID()
  purchase_order_id?: string | null;

  @IsOptional()
  @IsIn(EDI_INBOUND_MESSAGE_TYPES)
  message_type?: (typeof EDI_INBOUND_MESSAGE_TYPES)[number];

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  document_number?: string;

  @IsOptional()
  @IsIn(EDI_INBOUND_STATUSES)
  status?: (typeof EDI_INBOUND_STATUSES)[number];

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;
}
