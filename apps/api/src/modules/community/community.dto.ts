import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { COMMUNITY_CATEGORIES, COMMUNITY_REACTIONS } from './community.constants';

export class CommunityPostMediaInputDto {
  @IsIn(['IMAGE', 'VIDEO'])
  media_type!: 'IMAGE' | 'VIDEO';

  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  url!: string;

  @IsString()
  @MaxLength(60)
  mime_type!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  alt_text?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(30)
  duration_seconds?: number;
}

export class CommunityPetTagInputDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsUUID()
  pet_id?: string | null;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  species!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  breed?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  age_label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  photo_url?: string;
}

export class CommunityStructuredMetaInputDto {
  @IsOptional()
  @IsString()
  @MaxLength(180)
  last_seen_area?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  last_seen_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  pet_traits?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  contact_note?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  adoption_age?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  adoption_gender?: string;

  @IsOptional()
  @IsBoolean()
  adoption_sterilized?: boolean;

  @IsOptional()
  @IsBoolean()
  adoption_vaccinated?: boolean;
}

export class CommunityPollInputDto {
  @IsString()
  @MinLength(4, { message: 'Pertanyaan polling minimal 4 karakter.' })
  @MaxLength(200)
  question!: string;

  @IsArray()
  @ArrayMinSize(2, { message: 'Polling membutuhkan minimal 2 pilihan.' })
  @ArrayMaxSize(4, { message: 'Polling maksimal 4 pilihan.' })
  @IsString({ each: true })
  options!: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(7)
  duration_days?: number;
}

export class CreateCommunityPostDto {
  @IsOptional()
  @IsIn(['PERSONAL', 'BUSINESS'])
  author_identity?: 'PERSONAL' | 'BUSINESS';

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  organization_id?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  branch_id?: string | null;

  @IsOptional()
  @IsIn([...COMMUNITY_CATEGORIES])
  category?: (typeof COMMUNITY_CATEGORIES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  content?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city_label?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  tagged_branch_id?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => CommunityPetTagInputDto)
  pet_tag?: CommunityPetTagInputDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => CommunityStructuredMetaInputDto)
  structured_meta?: CommunityStructuredMetaInputDto;

  @IsOptional()
  @IsBoolean()
  is_sensitive_medical?: boolean;

  @IsOptional()
  @IsIn(['EVERYONE', 'DISABLED'])
  comments_policy?: 'EVERYONE' | 'DISABLED';

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  repost_of_post_id?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6, { message: 'Maksimal 6 media (foto/video) per postingan.' })
  @ValidateNested({ each: true })
  @Type(() => CommunityPostMediaInputDto)
  media?: CommunityPostMediaInputDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => CommunityPollInputDto)
  poll?: CommunityPollInputDto;
}

export class UpdateCommunityPostDto {
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  content?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city_label?: string;

  @IsOptional()
  @IsBoolean()
  is_sensitive_medical?: boolean;

  @IsOptional()
  @IsIn(['EVERYONE', 'DISABLED'])
  comments_policy?: 'EVERYONE' | 'DISABLED';

  @IsOptional()
  @IsIn(['MASIH_HILANG', 'SUDAH_KETEMU', 'TERSEDIA', 'SUDAH_DIADOPSI'])
  case_status?: 'MASIH_HILANG' | 'SUDAH_KETEMU' | 'TERSEDIA' | 'SUDAH_DIADOPSI';

  @IsOptional()
  @IsBoolean()
  is_pinned?: boolean;
}

export class ReactCommunityPostDto {
  @IsIn([...COMMUNITY_REACTIONS])
  reaction_type!: (typeof COMMUNITY_REACTIONS)[number];
}

export class VoteCommunityPollDto {
  @IsUUID()
  option_id!: string;
}

export class CreateCommunityCommentDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  parent_comment_id?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  reply_to_user_id?: string | null;

  @IsOptional()
  @IsIn(['PERSONAL', 'BUSINESS'])
  author_identity?: 'PERSONAL' | 'BUSINESS';

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  organization_id?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  branch_id?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  content?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsString()
  @MaxLength(60)
  sticker_id?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsString()
  @MaxLength(1000)
  photo_url?: string | null;
}

export class UpdateCommunityCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1500)
  content!: string;
}

export class UploadCommunityImageDto {
  @IsString()
  @MinLength(20)
  @MaxLength(8_000_000)
  data_url!: string;

  @IsOptional()
  @IsIn(['POST', 'COMMENT'])
  purpose?: 'POST' | 'COMMENT';
}

export class UpdateMyCommunityProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(24)
  @Matches(/^[a-z0-9_]+$/i, {
    message: 'Handle hanya boleh berisi huruf, angka, dan garis bawah (_).',
  })
  community_handle?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(240)
  community_bio?: string | null;
}

export class FollowCommunityTargetDto {
  @IsIn(['USER', 'BRANCH'])
  target_type!: 'USER' | 'BRANCH';

  @IsUUID()
  target_id!: string;
}

export class ReportCommunityContentDto {
  @IsOptional()
  @IsUUID()
  post_id?: string;

  @IsOptional()
  @IsUUID()
  comment_id?: string;

  @IsIn([
    'SPAM_JUDI_PENIPUAN',
    'KONTEN_TIDAK_PANTAS',
    'KEKERASAN_HEWAN',
    'MISINFORMASI_MEDIS',
    'PELECEHAN',
    'LAINNYA',
  ])
  reason!:
    | 'SPAM_JUDI_PENIPUAN'
    | 'KONTEN_TIDAK_PANTAS'
    | 'KEKERASAN_HEWAN'
    | 'MISINFORMASI_MEDIS'
    | 'PELECEHAN'
    | 'LAINNYA';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  details?: string;
}

export class ResolveCommunityReportDto {
  @IsIn(['RESOLVED', 'DISMISSED'])
  status!: 'RESOLVED' | 'DISMISSED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  resolution_note?: string;

  @IsOptional()
  @IsBoolean()
  hide_target?: boolean;
}
