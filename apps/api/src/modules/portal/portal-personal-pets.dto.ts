import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import type { PersonalPetCareKind, PersonalPetGender } from './portal-personal-pets.types';

const PERSONAL_PET_GENDERS: readonly PersonalPetGender[] = ['MALE', 'FEMALE', 'UNKNOWN'];
const PERSONAL_PET_CARE_KINDS: readonly PersonalPetCareKind[] = [
  'VACCINE',
  'DEWORMING',
  'FLEA_TICK',
  'GROOMING_CARE',
];

export class CreatePersonalPetDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  species_code!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  species_label?: string;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  breed_name?: string | null;

  @IsOptional()
  @IsIn(PERSONAL_PET_GENDERS)
  gender?: PersonalPetGender;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsBoolean()
  is_neutered?: boolean | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Format tanggal lahir harus YYYY-MM-DD.' })
  birth_date?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(80)
  color?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(64)
  microchip_no?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(500)
  photo_url?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(1000)
  allergies_note?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(1000)
  temperament_note?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(500)
  initial_weight_kg?: number | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsISO8601()
  initial_weight_measured_at?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(300)
  initial_weight_note?: string | null;
}

export class UpdatePersonalPetDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  species_code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  species_label?: string;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  breed_name?: string | null;

  @IsOptional()
  @IsIn(PERSONAL_PET_GENDERS)
  gender?: PersonalPetGender;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsBoolean()
  is_neutered?: boolean | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Format tanggal lahir harus YYYY-MM-DD.' })
  birth_date?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(80)
  color?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(64)
  microchip_no?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(500)
  photo_url?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(1000)
  allergies_note?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(1000)
  temperament_note?: string | null;
}

export class UploadPersonalPetPhotoDto {
  @IsOptional()
  @IsString()
  data_url?: string;

  @IsOptional()
  @IsString()
  base64?: string;

  @IsOptional()
  @IsString()
  @IsIn(['image/jpeg', 'image/png', 'image/webp'])
  mime_type?: 'image/jpeg' | 'image/png' | 'image/webp';
}

export class CreatePersonalPetWeightDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(500)
  weight_kg!: number;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsISO8601()
  measured_at?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(300)
  note?: string | null;
}

export class CreatePersonalPetVaccineDto {
  @IsOptional()
  @IsIn(PERSONAL_PET_CARE_KINDS)
  record_kind?: PersonalPetCareKind;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  vaccine_name!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Format tanggal pemberian harus YYYY-MM-DD.' })
  administered_at!: string;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Format tanggal jatuh tempo harus YYYY-MM-DD.' })
  next_due_date?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(160)
  clinic_or_vet_note?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(500)
  book_photo_url?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(600)
  notes?: string | null;
}

export class LinkClinicPetDto {
  @IsUUID()
  organization_id!: string;

  @IsUUID()
  clinic_pet_id!: string;
}

export class CreateCheckinQrDto {
  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsUUID()
  selected_user_pet_id?: string | null;

  @IsOptional()
  @IsBoolean()
  share_cross_clinic_summary?: boolean;
}

export class ResolveCheckinQrDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  token_code!: string;
}

export class RegisterCheckinQrDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  token_code!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  selected_user_pet_ids?: string[];

  @IsOptional()
  @IsBoolean()
  create_queue_ticket?: boolean;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsUUID()
  service_id?: string | null;

  @IsOptional()
  @ValidateIf((_obj, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(500)
  queue_notes?: string | null;
}
