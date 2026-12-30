import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  APPROVAL_TARGET_TYPES,
  INCIDENT_STATUSES,
  INCIDENT_TYPES,
  PROTOCOL_CATEGORIES,
  SEVERITY_LEVELS,
} from './governance.constants';

export class ApprovalStepInputDto {
  @IsInt()
  @Min(1)
  step_order!: number;

  @IsUUID()
  approver_role_id!: string;

  @IsOptional()
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined && value !== '')
  @Matches(/^\d{1,16}(?:\.\d{1,4})?$/, { message: 'min_amount_threshold harus desimal valid' })
  min_amount_threshold?: string | null;
}

export class CreateApprovalWorkflowDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @IsIn(APPROVAL_TARGET_TYPES)
  target_type!: (typeof APPROVAL_TARGET_TYPES)[number];

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ApprovalStepInputDto)
  steps!: ApprovalStepInputDto[];
}

export class UpdateApprovalWorkflowDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsIn(APPROVAL_TARGET_TYPES)
  target_type?: (typeof APPROVAL_TARGET_TYPES)[number];

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ApprovalStepInputDto)
  steps?: ApprovalStepInputDto[];
}

export class CreateApprovalRequestDto {
  @IsUUID()
  approval_workflow_id!: string;

  @IsUUID()
  target_id!: string;
}

export class ApprovalDecisionDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

export class CreateClinicalProtocolDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsIn(PROTOCOL_CATEGORIES)
  category!: (typeof PROTOCOL_CATEGORIES)[number];
}

export class UpdateClinicalProtocolDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsIn(PROTOCOL_CATEGORIES)
  category?: (typeof PROTOCOL_CATEGORIES)[number];

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateClinicalProtocolVersionDto {
  @IsObject()
  content_json!: Record<string, unknown>;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'effective_from harus format YYYY-MM-DD' })
  effective_from!: string;
}

export class CreateClinicalIncidentDto {
  @IsOptional()
  @IsUUID()
  pet_id?: string;

  @IsIn(INCIDENT_TYPES)
  incident_type!: (typeof INCIDENT_TYPES)[number];

  @IsIn(SEVERITY_LEVELS)
  severity!: (typeof SEVERITY_LEVELS)[number];

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  description!: string;

  @IsOptional()
  @IsDateString()
  occurred_at?: string;
}

export class UpdateClinicalIncidentDto {
  @IsOptional()
  @IsIn(INCIDENT_STATUSES)
  status?: (typeof INCIDENT_STATUSES)[number];

  @IsOptional()
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined)
  @IsUUID()
  pet_id?: string | null;

  @IsOptional()
  @IsIn(INCIDENT_TYPES)
  incident_type?: (typeof INCIDENT_TYPES)[number];

  @IsOptional()
  @IsIn(SEVERITY_LEVELS)
  severity?: (typeof SEVERITY_LEVELS)[number];

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsDateString()
  occurred_at?: string;
}

export class CreateCorrectiveActionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  action_plan!: string;

  @IsOptional()
  @IsUUID()
  owner_user_id?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'due_date harus format YYYY-MM-DD' })
  due_date?: string;
}

export class UpdateCorrectiveActionDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  action_plan?: string;

  @IsOptional()
  @IsUUID()
  owner_user_id?: string;

  @IsOptional()
  @ValidateIf((_, value: unknown) => value !== null && value !== undefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'due_date harus format YYYY-MM-DD' })
  due_date?: string | null;

  @IsOptional()
  @IsBoolean()
  completed?: boolean;
}
