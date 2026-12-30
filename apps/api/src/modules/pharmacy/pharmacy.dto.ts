import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ADMINISTRATION_ROUTES, DOSAGE_FORMS, INTERACTION_SEVERITIES } from './pharmacy.constants';

const DEC_POS = /^\d+(\.\d{1,6})?$/;

export class CreateDrugProfileDto {
  @IsUUID()
  product_id!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  generic_name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  active_ingredient?: string;

  @IsIn(DOSAGE_FORMS)
  dosage_form!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  strength_description?: string;

  @IsOptional()
  @IsBoolean()
  is_prescription_required?: boolean;

  @IsOptional()
  @IsBoolean()
  is_controlled_substance?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  controlled_schedule_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  storage_requirements?: string;
}

export class UpdateDrugProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  generic_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  active_ingredient?: string | null;

  @IsOptional()
  @IsIn(DOSAGE_FORMS)
  dosage_form?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  strength_description?: string | null;

  @IsOptional()
  @IsBoolean()
  is_prescription_required?: boolean;

  @IsOptional()
  @IsBoolean()
  is_controlled_substance?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  controlled_schedule_code?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  storage_requirements?: string | null;
}

export class CreateDrugInteractionDto {
  @IsUUID()
  drug_profile_a_id!: string;

  @IsUUID()
  drug_profile_b_id!: string;

  @IsIn(INTERACTION_SEVERITIES)
  severity!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(1000)
  clinical_guidance!: string;

  @IsOptional()
  @IsBoolean()
  requires_override?: boolean;
}

export class UpdateDrugInteractionDto {
  @IsOptional()
  @IsIn(INTERACTION_SEVERITIES)
  severity?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(1000)
  clinical_guidance?: string;

  @IsOptional()
  @IsBoolean()
  requires_override?: boolean;
}

export class PrescriptionItemInputDto {
  @IsUUID()
  product_id!: string;

  @IsOptional()
  @IsUUID()
  product_variant_id?: string;

  @IsOptional()
  @IsUUID()
  unit_of_measure_id?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(500)
  instructions!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  dosage_notes?: string;

  @IsString()
  @Matches(DEC_POS)
  quantity_prescribed!: string;
}

export class CreatePrescriptionDto {
  @IsUUID()
  pet_id!: string;

  @IsUUID()
  encounter_id!: string;

  @IsOptional()
  @IsDateString()
  expires_at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PrescriptionItemInputDto)
  items!: PrescriptionItemInputDto[];
}

export class UpdatePrescriptionDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsDateString()
  expires_at?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PrescriptionItemInputDto)
  items?: PrescriptionItemInputDto[];
}

export class PharmacyVersionDto {
  @IsInt()
  @Min(1)
  version!: number;
}

export class CancelPrescriptionDto extends PharmacyVersionDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  cancel_reason!: string;
}

export class DispensingItemInputDto {
  @IsUUID()
  prescription_item_id!: string;

  @IsUUID()
  product_variant_id!: string;

  @IsOptional()
  @IsUUID()
  product_batch_id?: string;

  @IsString()
  @Matches(DEC_POS)
  quantity!: string;
}

export class CreateDispensingDto {
  @IsUUID()
  warehouse_id!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => DispensingItemInputDto)
  items!: DispensingItemInputDto[];
}

export class CreateMedicationAdministrationDto {
  @IsUUID()
  pet_id!: string;

  @IsOptional()
  @IsUUID()
  admission_id?: string;

  @IsOptional()
  @IsUUID()
  prescription_id?: string;

  @IsOptional()
  @IsUUID()
  prescription_item_id?: string;

  @IsUUID()
  product_variant_id!: string;

  @IsOptional()
  @IsUUID()
  product_batch_id?: string;

  @IsOptional()
  @IsUUID()
  source_warehouse_id?: string;

  @IsString()
  @Matches(DEC_POS)
  dose_quantity!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(32)
  dose_unit!: string;

  @IsIn(ADMINISTRATION_ROUTES)
  route!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdateMedicationAdministrationDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : value))
  @IsString()
  @Matches(DEC_POS)
  dose_quantity?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  dose_unit?: string;

  @IsOptional()
  @IsIn(ADMINISTRATION_ROUTES)
  route?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

export class CreateMedicationRecallDto {
  @IsUUID()
  product_variant_id!: string;

  @IsOptional()
  @IsUUID()
  product_batch_id?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  batch_number!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(1000)
  recall_reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  authority_ref?: string;
}

export class CreateCompoundingFormulaDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value))
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  dosage_form!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  strength_label!: string;

  @IsDefined()
  ingredients_json!: unknown;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  beyond_use_days?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  instructions?: string;
}

export class UpdateCompoundingFormulaDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  dosage_form?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  strength_label?: string;

  @IsOptional()
  @IsDefined()
  ingredients_json?: unknown;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  beyond_use_days?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  instructions?: string | null;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateCompoundingRecordDto {
  @IsUUID()
  formula_id!: string;

  @IsOptional()
  @IsUUID()
  pet_id?: string;

  @IsOptional()
  @IsUUID()
  prescription_id?: string;

  @Transform(({ value }) => (typeof value === 'number' ? String(value) : value))
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  prepared_quantity!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  unit_label!: string;

  @IsOptional()
  @IsUUID()
  verified_by_user_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdateCompoundingRecordDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'number' ? String(value) : value))
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/)
  prepared_quantity?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  unit_label?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'beyond_use_date harus berformat YYYY-MM-DD.',
  })
  beyond_use_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}
