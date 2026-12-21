import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MAX_BREAK_GLASS_HOURS, PLATFORM_ACCESS_SCOPES } from './platform.constants';

export class CreatePlatformAccessGrantDto {
  @IsUUID('4')
  organization_id!: string;

  @IsOptional()
  @IsIn(PLATFORM_ACCESS_SCOPES)
  scope?: (typeof PLATFORM_ACCESS_SCOPES)[number];

  @IsString()
  @MinLength(10, { message: 'Alasan akses break-glass minimal 10 karakter.' })
  @MaxLength(500)
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  ticket_ref?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_BREAK_GLASS_HOURS)
  duration_hours?: number;
}
