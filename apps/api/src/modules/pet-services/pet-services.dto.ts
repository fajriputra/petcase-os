import {
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { GROOMING_CHECKLIST_PHASES } from './pet-services.constants';

export * from './boarding.dto';

export class CreateGroomingBookingDto {
  @IsUUID()
  customer_id!: string;

  @IsUUID()
  pet_id!: string;

  @IsUUID()
  service_id!: string;

  @IsOptional()
  @IsUUID()
  station_resource_id?: string;

  @IsOptional()
  @IsUUID()
  groomer_user_id?: string;

  @IsDateString()
  scheduled_starts_at!: string;

  @IsDateString()
  scheduled_ends_at!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  intake_condition_note?: string;
}

export class UpdateGroomingBookingDto {
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsUUID()
  service_id?: string;

  @IsOptional()
  @IsUUID()
  station_resource_id?: string | null;

  @IsOptional()
  @IsUUID()
  groomer_user_id?: string | null;

  @IsOptional()
  @IsDateString()
  scheduled_starts_at?: string;

  @IsOptional()
  @IsDateString()
  scheduled_ends_at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  intake_condition_note?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  completion_notes?: string | null;
}

export class TransitionGroomingStatusDto {
  @IsIn(['CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])
  status!: 'CHECKED_IN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  intake_condition_note?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  completion_notes?: string;

  @IsOptional()
  @IsUUID()
  photo_file_asset_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  photo_caption?: string;
}

export class CreateGroomingChecklistDto {
  @IsIn(GROOMING_CHECKLIST_PHASES)
  phase!: (typeof GROOMING_CHECKLIST_PHASES)[number];

  @IsObject()
  items_json!: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsUUID()
  photo_file_asset_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  photo_caption?: string;
}
