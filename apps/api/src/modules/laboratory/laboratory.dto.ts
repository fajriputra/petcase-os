import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import type { LabOrderPriority, LabResultFlag, LabSampleStatus } from './laboratory.types';

const LAB_PRIORITIES: readonly LabOrderPriority[] = ['ROUTINE', 'URGENT', 'STAT'];
const LAB_SAMPLE_STATUSES: readonly LabSampleStatus[] = ['COLLECTED', 'RECEIVED', 'REJECTED'];
const LAB_RESULT_FLAGS: readonly LabResultFlag[] = ['NORMAL', 'LOW', 'HIGH', 'CRITICAL'];

export class CreateLabOrderDto {
  @IsUUID()
  pet_id!: string;

  @IsOptional()
  @IsUUID()
  encounter_id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  panel_name!: string;

  @IsOptional()
  @IsIn(LAB_PRIORITIES)
  priority?: LabOrderPriority;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  clinical_notes?: string;
}

export class UpdateLabOrderDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  panel_name?: string;

  @IsOptional()
  @IsIn(LAB_PRIORITIES)
  priority?: LabOrderPriority;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  clinical_notes?: string | null;
}

export class AddLabSampleDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  sample_type!: string;

  @IsOptional()
  @IsIn(LAB_SAMPLE_STATUSES)
  status?: LabSampleStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class AddLabResultDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  parameter_code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  parameter_name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  result_value!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  unit?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  reference_range?: string;

  @IsOptional()
  @IsIn(LAB_RESULT_FLAGS)
  flag?: LabResultFlag;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
