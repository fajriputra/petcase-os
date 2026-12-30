import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  ALLERGEN_CATEGORIES,
  DATA_PROVENANCES,
  PET_CONDITION_STATUSES,
  PET_GENDERS,
  PET_ID_TYPES,
  PET_OWNER_RELATIONSHIPS,
  SEVERITY_LEVELS,
} from './patients.constants';

export class ListPetsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsUUID()
  species_id?: string;

  @IsOptional()
  @IsUUID()
  customer_id?: string;

  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}

export class CreatePetDto {
  @IsUUID()
  primary_customer_id!: string;

  @IsUUID()
  species_id!: string;

  @IsOptional()
  @IsUUID()
  breed_id?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsIn(PET_GENDERS)
  gender?: string;

  @IsOptional()
  @IsBoolean()
  is_neutered?: boolean;

  @IsOptional()
  @IsDateString()
  birth_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  microchip_no?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  color?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/, {
    message: 'initial_weight_kg harus berupa angka desimal positif (maks 4 angka di belakang koma).',
  })
  initial_weight_kg?: string;
}

export class UpdatePetDto {
  @IsOptional()
  @IsUUID()
  species_id?: string;

  @IsOptional()
  @IsUUID()
  breed_id?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsIn(PET_GENDERS)
  gender?: string;

  @IsOptional()
  @IsBoolean()
  is_neutered?: boolean | null;

  @IsOptional()
  @IsDateString()
  birth_date?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  microchip_no?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  color?: string | null;

  @IsOptional()
  @IsDateString()
  deceased_at?: string | null;
}

export class AddPetOwnerDto {
  @IsUUID()
  customer_id!: string;

  @IsOptional()
  @IsIn(PET_OWNER_RELATIONSHIPS)
  relationship?: string;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;

  @IsOptional()
  @IsDateString()
  valid_from?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  transfer_reason?: string;
}

export class UpdatePetOwnerDto {
  @IsOptional()
  @IsIn(PET_OWNER_RELATIONSHIPS)
  relationship?: string;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;

  @IsOptional()
  @IsDateString()
  valid_until?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  transfer_reason?: string;
}

export class CreatePetAllergyDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  allergen_name!: string;

  @IsOptional()
  @IsIn(ALLERGEN_CATEGORIES)
  allergen_category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reaction?: string;

  @IsOptional()
  @IsIn(SEVERITY_LEVELS)
  severity?: string;

  @IsIn(DATA_PROVENANCES)
  provenance!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdatePetAllergyDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  allergen_name?: string;

  @IsOptional()
  @IsIn(ALLERGEN_CATEGORIES)
  allergen_category?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reaction?: string | null;

  @IsOptional()
  @IsIn(SEVERITY_LEVELS)
  severity?: string;

  @IsOptional()
  @IsIn(DATA_PROVENANCES)
  provenance?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

export class CreatePetConditionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsBoolean()
  is_chronic?: boolean;

  @IsOptional()
  @IsIn(PET_CONDITION_STATUSES)
  status?: string;

  @IsOptional()
  @IsDateString()
  onset_date?: string;

  @IsOptional()
  @IsDateString()
  resolved_date?: string;

  @IsIn(DATA_PROVENANCES)
  provenance!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdatePetConditionDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsBoolean()
  is_chronic?: boolean;

  @IsOptional()
  @IsIn(PET_CONDITION_STATUSES)
  status?: string;

  @IsOptional()
  @IsDateString()
  onset_date?: string | null;

  @IsOptional()
  @IsDateString()
  resolved_date?: string | null;

  @IsOptional()
  @IsIn(DATA_PROVENANCES)
  provenance?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

export class CreatePetWeightDto {
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/, {
    message: 'weight_kg harus berupa string desimal positif (maks 4 angka di belakang koma).',
  })
  weight_kg!: string;

  @IsIn(DATA_PROVENANCES)
  provenance!: string;

  @IsOptional()
  @IsUUID()
  encounter_id?: string;

  @IsOptional()
  @IsDateString()
  measured_at?: string;
}

export class CreatePetIdentificationDto {
  @IsIn(PET_ID_TYPES)
  type!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  identifier!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  issued_by?: string;

  @IsOptional()
  @IsDateString()
  issued_at?: string;
}

export class LinkPetPhotoDto {
  @IsUUID()
  file_asset_id!: string;

  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  caption?: string;
}

export class PetTimelineQueryDto {
  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  types?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}

export class ListPetSubResourceQueryDto {
  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}
