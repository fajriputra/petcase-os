import {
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
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  ACUITY_LEVELS,
  ADMISSION_ACTIVE_STATUSES,
  ADMISSION_DISCHARGE_OUTCOMES,
  EMERGENCY_STATUSES,
} from './hospital.constants';

const NON_NEG_DECIMAL_REGEX = /^\d{1,16}(?:\.\d{1,6})?$/;

export class CreateWardDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsBoolean()
  is_isolation?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(500)
  max_rooms?: number | null;
}

export class UpdateWardDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsBoolean()
  is_isolation?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(500)
  max_rooms?: number | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateRoomDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(500)
  max_beds?: number | null;
}

export class UpdateRoomDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(500)
  max_beds?: number | null;
}

export class CreateBedDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @Matches(NON_NEG_DECIMAL_REGEX, { message: 'daily_rate harus angka desimal valid' })
  daily_rate?: string;
}

export class UpdateBedDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @Matches(NON_NEG_DECIMAL_REGEX, { message: 'daily_rate harus angka desimal valid' })
  daily_rate?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateAdmissionDto {
  @IsUUID()
  pet_id!: string;

  @IsOptional()
  @IsUUID()
  attending_user_id?: string;

  @IsOptional()
  @IsIn(ACUITY_LEVELS)
  acuity_level?: (typeof ACUITY_LEVELS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;

  @IsOptional()
  @IsUUID()
  bed_id?: string;
}

export class UpdateAdmissionDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsIn(ACUITY_LEVELS)
  acuity_level?: (typeof ACUITY_LEVELS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string | null;

  @IsOptional()
  @IsUUID()
  attending_user_id?: string | null;
}

export class UpdateAdmissionStatusDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsIn(ADMISSION_ACTIVE_STATUSES)
  status?: (typeof ADMISSION_ACTIVE_STATUSES)[number];

  @IsOptional()
  @IsIn(ACUITY_LEVELS)
  acuity_level?: (typeof ACUITY_LEVELS)[number];
}

export class AssignBedDto {
  @IsUUID()
  bed_id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  transfer_reason?: string;

  @IsOptional()
  @IsBoolean()
  release_current?: boolean;
}

export class CreateMonitoringDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  observation_code!: string;

  @IsOptional()
  @Matches(/^-?\d{1,14}(?:\.\d{1,6})?$/, { message: 'numeric_value harus angka desimal valid' })
  numeric_value?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  text_value?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  unit?: string;

  @IsOptional()
  @IsDateString()
  observed_at?: string;
}

export class CreateNursingNoteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  content!: string;
}

export class CreateDoctorRoundDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  assessment!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  plan_update?: string;
}

export class CreateHandoverDto {
  @IsOptional()
  @IsUUID()
  to_user_id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  summary!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  pending_tasks?: string;
}

export class CreateFeedingScheduleDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  diet_description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  amount_notes?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  frequency_notes!: string;
}

export class CreateFluidTherapyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  fluid_type!: string;

  @IsOptional()
  @Matches(NON_NEG_DECIMAL_REGEX, { message: 'rate_ml_per_hour harus desimal valid' })
  rate_ml_per_hour?: string;

  @IsOptional()
  @Matches(NON_NEG_DECIMAL_REGEX, { message: 'volume_ml harus desimal valid' })
  volume_ml?: string;

  @IsOptional()
  @IsDateString()
  started_at?: string;

  @IsOptional()
  @IsDateString()
  ended_at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class DischargeAdmissionDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsIn(ADMISSION_DISCHARGE_OUTCOMES)
  outcome_status?: (typeof ADMISSION_DISCHARGE_OUTCOMES)[number];

  @IsOptional()
  @IsUUID()
  discharge_summary_id?: string;
}

export class CreateEmergencyCaseDto {
  @IsUUID()
  pet_id!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  chief_complaint!: string;

  @IsOptional()
  @IsIn(ACUITY_LEVELS)
  acuity_level?: (typeof ACUITY_LEVELS)[number];

  @IsOptional()
  @IsUUID()
  admission_id?: string;
}

export class UpdateEmergencyCaseDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  chief_complaint?: string;

  @IsOptional()
  @IsIn(ACUITY_LEVELS)
  acuity_level?: (typeof ACUITY_LEVELS)[number];

  @IsOptional()
  @IsIn(EMERGENCY_STATUSES)
  status?: (typeof EMERGENCY_STATUSES)[number];
}

export class CreateTriageDto {
  @IsIn(ACUITY_LEVELS)
  acuity_level!: (typeof ACUITY_LEVELS)[number];

  @IsOptional()
  @IsObject()
  vitals_summary?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
