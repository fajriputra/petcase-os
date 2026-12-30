import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { SURGERY_CHECKLIST_PHASES, SURGERY_ROLES } from './surgery.constants';

const POSITIVE_QTY_REGEX = /^(?!0+(?:\.0+)?$)\d{1,14}(?:\.\d{1,6})?$/;

export class CreateSurgeryDto {
  @IsUUID()
  pet_id!: string;

  @IsOptional()
  @IsUUID()
  encounter_id?: string;

  @IsOptional()
  @IsUUID()
  admission_id?: string;

  @IsOptional()
  @IsUUID()
  operating_room_id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  procedure_name!: string;

  @IsOptional()
  @IsDateString()
  scheduled_at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class UpdateSurgeryDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  procedure_name?: string;

  @IsOptional()
  @IsDateString()
  scheduled_at?: string | null;

  @IsOptional()
  @IsDateString()
  scheduled_start_at?: string | null;

  @IsOptional()
  @IsDateString()
  scheduled_end_at?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  anesthesia_plan?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @IsOptional()
  @IsUUID()
  operating_room_id?: string | null;
}

export class SurgeryTeamMemberInputDto {
  @IsUUID()
  user_id!: string;

  @IsIn(SURGERY_ROLES)
  role_in_surgery!: (typeof SURGERY_ROLES)[number];
}

export class SetSurgeryTeamDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SurgeryTeamMemberInputDto)
  members!: SurgeryTeamMemberInputDto[];
}

export class CreateSurgeryChecklistDto {
  @IsIn(SURGERY_CHECKLIST_PHASES)
  phase!: (typeof SURGERY_CHECKLIST_PHASES)[number];

  @IsObject()
  items_json!: Record<string, unknown>;
}

export class SurgeryVersionDto {
  @IsInt()
  @Min(1)
  version!: number;
}

export class CreateAnesthesiaRecordDto {
  @IsOptional()
  @IsUUID()
  clinician_user_id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  protocol_summary!: string;

  @IsOptional()
  @IsDateString()
  induction_at?: string;

  @IsOptional()
  @IsDateString()
  extubation_at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  complications?: string;
}

export class CreateAnesthesiaObservationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  metric_code!: string;

  @IsOptional()
  @Matches(/^-?\d{1,14}(?:\.\d{1,6})?$/, { message: 'numeric_value harus angka desimal valid' })
  numeric_value?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  text_value?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  unit?: string;

  @IsOptional()
  @IsDateString()
  observed_at?: string;
}

export class CreateSurgicalNoteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  findings!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  procedure_steps!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  closure_notes?: string;
}

export class RecordSurgeryMaterialDto {
  @IsUUID()
  warehouse_id!: string;

  @IsUUID()
  product_variant_id!: string;

  @IsOptional()
  @IsUUID()
  product_batch_id?: string;

  @Matches(POSITIVE_QTY_REGEX, { message: 'quantity harus berupa angka positif' })
  quantity!: string;
}

export class CreateRecoveryRecordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  status_summary!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  pain_score_notes?: string;
}
