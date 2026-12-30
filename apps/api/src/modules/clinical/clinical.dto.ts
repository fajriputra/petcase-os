import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  AMENDMENT_TARGET_SECTIONS,
  AMENDMENT_TYPES,
  CLINICAL_PROVENANCES,
  DIAGNOSIS_CERTAINTIES,
  ENCOUNTER_STATUSES,
  REFERRAL_STATUSES,
  SIGNATURE_METHODS,
  SIGNER_ROLES,
  TREATMENT_PLAN_STATUSES,
} from './clinical.constants';

export class ListEncountersQueryDto {
  @IsOptional()
  @IsIn(ENCOUNTER_STATUSES)
  status?: string;

  @IsOptional()
  @IsUUID()
  pet_id?: string;

  @IsOptional()
  @IsUUID()
  author_user_id?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}

export class CreateEncounterDto {
  @IsUUID()
  pet_id!: string;

  @IsOptional()
  @IsUUID()
  appointment_id?: string;

  @IsOptional()
  @IsUUID()
  admission_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  chief_complaint?: string;

  @IsOptional()
  @IsDateString()
  occurred_at?: string;
}

export class UpdateEncounterDraftDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  chief_complaint?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  subjective?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  objective?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  assessment?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  plan?: string | null;

  @IsOptional()
  @IsBoolean()
  is_shared_with_customer?: boolean;
}

export class AddObservationDto {
  @IsOptional()
  @IsUUID()
  observation_type_id?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  code!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  display_name!: string;

  @IsOptional()
  @IsString()
  @Matches(/^-?\d+(\.\d{1,6})?$/, { message: 'value harus berupa string desimal valid.' })
  value?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  value_text?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  unit?: string;

  @IsOptional()
  @IsIn(CLINICAL_PROVENANCES)
  provenance?: string;

  @IsOptional()
  @IsDateString()
  observed_at?: string;
}

export class UpdateObservationDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  display_name?: string;

  @IsOptional()
  @IsString()
  @Matches(/^-?\d+(\.\d{1,6})?$/, { message: 'value harus berupa string desimal valid.' })
  value?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  value_text?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  unit?: string | null;

  @IsOptional()
  @IsDateString()
  observed_at?: string;
}

export class AddEncounterDiagnosisDto {
  @IsUUID()
  diagnosis_id!: string;

  @IsOptional()
  @IsIn(DIAGNOSIS_CERTAINTIES)
  certainty?: string;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdateEncounterDiagnosisDto {
  @IsOptional()
  @IsUUID()
  diagnosis_id?: string;

  @IsOptional()
  @IsIn(DIAGNOSIS_CERTAINTIES)
  certainty?: string;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

export class TreatmentPlanItemInputDto {
  @IsOptional()
  @IsUUID()
  procedure_id?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(300)
  description!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,6})?$/)
  quantity?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  estimated_price?: string;
}

export class CreateTreatmentPlanDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency_code?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TreatmentPlanItemInputDto)
  items?: TreatmentPlanItemInputDto[];
}

export class UpdateTreatmentPlanDto {
  @IsOptional()
  @IsIn(TREATMENT_PLAN_STATUSES)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

export class AddProcedureExecutionDto {
  @IsOptional()
  @IsUUID()
  procedure_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsDateString()
  performed_at?: string;
}

export class UpdateProcedureExecutionDto {
  @IsOptional()
  @IsUUID()
  procedure_id?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;

  @IsOptional()
  @IsDateString()
  performed_at?: string | null;
}

export class SubmitReviewDto {
  @IsInt()
  @Min(1)
  version!: number;
}

export class FinalizeEncounterDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsBoolean()
  attestation!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  finalization_note?: string;
}

export class VoidEncounterDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsString()
  @MinLength(4)
  @MaxLength(500)
  void_reason!: string;
}

export class CreateAmendmentDto {
  @IsIn(AMENDMENT_TYPES)
  amendment_type!: string;

  @IsOptional()
  @IsIn(AMENDMENT_TARGET_SECTIONS)
  target_section?: string;

  @IsOptional()
  @IsUUID()
  target_record_id?: string;

  @IsString()
  @MinLength(4)
  @MaxLength(10000)
  amended_content!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(1000)
  reason!: string;
}

export class CreateVaccinationDto {
  @IsUUID()
  pet_id!: string;

  @IsOptional()
  @IsUUID()
  encounter_id?: string;

  @IsOptional()
  @IsUUID()
  product_variant_id?: string;

  @IsOptional()
  @IsUUID()
  product_batch_id?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  vaccine_name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  manufacturer?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  batch_number?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  dose_description?: string;

  @IsOptional()
  @IsDateString()
  administered_at?: string;

  @IsOptional()
  @IsDateString()
  next_due_date?: string;

  @IsOptional()
  @IsIn(CLINICAL_PROVENANCES)
  provenance?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdateVaccinationDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  vaccine_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  manufacturer?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  batch_number?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  dose_description?: string | null;

  @IsOptional()
  @IsDateString()
  administered_at?: string;

  @IsOptional()
  @IsDateString()
  next_due_date?: string | null;

  @IsOptional()
  @IsBoolean()
  is_shared_with_customer?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

export class CreateConsentDto {
  @IsUUID()
  pet_id!: string;

  @IsUUID()
  customer_id!: string;

  @IsOptional()
  @IsUUID()
  encounter_id?: string;

  @IsOptional()
  @IsUUID()
  surgery_id?: string;

  @IsOptional()
  @IsUUID()
  admission_id?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(20000)
  rendered_content!: string;
}

export class SignConsentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  signer_name!: string;

  @IsIn(SIGNER_ROLES)
  signer_role!: string;

  @IsIn(SIGNATURE_METHODS)
  signature_method!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(500_000)
  signature_payload!: string;
}

export class CreateReferralDto {
  @IsUUID()
  pet_id!: string;

  @IsOptional()
  @IsUUID()
  encounter_id?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  referred_to_name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  referred_to_clinic?: string;

  @IsString()
  @MinLength(4)
  @MaxLength(1000)
  reason!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(10000)
  clinical_summary!: string;
}

export class UpdateReferralDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  referred_to_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  referred_to_clinic?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(1000)
  reason?: string;

  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(10000)
  clinical_summary?: string;

  @IsOptional()
  @IsIn(REFERRAL_STATUSES)
  status?: string;
}

export class CreateDischargeSummaryDto {
  @IsUUID()
  pet_id!: string;

  @IsOptional()
  @IsUUID()
  encounter_id?: string;

  @IsOptional()
  @IsUUID()
  admission_id?: string;

  @IsString()
  @MinLength(4)
  @MaxLength(5000)
  diagnosis_summary!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(10000)
  home_care_instructions!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  medication_summary?: string;

  @IsOptional()
  @IsDateString()
  follow_up_date?: string;

  @IsOptional()
  @IsBoolean()
  is_shared_with_customer?: boolean;
}

export class UpdateDischargeSummaryDto {
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(5000)
  diagnosis_summary?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(10000)
  home_care_instructions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  medication_summary?: string | null;

  @IsOptional()
  @IsDateString()
  follow_up_date?: string | null;

  @IsOptional()
  @IsBoolean()
  is_shared_with_customer?: boolean;
}

export class ListEncounterSubItemsQueryDto {
  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}

export class ListVaccinationsQueryDto {
  @IsOptional()
  @IsUUID()
  pet_id?: string;

  @IsOptional()
  @IsIn(['ALL', 'UPCOMING', 'OVERDUE'])
  due_filter?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}

export class ListReferralsQueryDto {
  @IsOptional()
  @IsUUID()
  pet_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}

export class ListDischargeSummariesQueryDto {
  @IsOptional()
  @IsUUID()
  pet_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}
