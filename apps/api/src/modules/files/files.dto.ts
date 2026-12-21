import {
  IsBoolean,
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
import { FILE_OWNER_RESOURCE_TYPES, MAX_FILE_SIZE_BYTES } from './files.constants';

export class RequestUploadUrlDto {
  @IsIn(FILE_OWNER_RESOURCE_TYPES, {
    message: 'owner_resource_type tidak dikenali.',
  })
  owner_resource_type!: (typeof FILE_OWNER_RESOURCE_TYPES)[number];

  @IsUUID('4')
  owner_resource_id!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  original_file_name!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  declared_mime_type!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_FILE_SIZE_BYTES)
  size_bytes!: number;

  @IsOptional()
  @IsBoolean()
  is_shared_with_customer?: boolean;
}
