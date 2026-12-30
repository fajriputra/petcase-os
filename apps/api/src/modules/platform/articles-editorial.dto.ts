import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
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
import { CmsArticleFaqDto } from './platform-cms.dto';

export class UploadArticleMediaDto {
  @IsString()
  @MinLength(20, { message: 'Data gambar tidak valid.' })
  @MaxLength(8_000_000, { message: 'Ukuran payload gambar melebihi batas.' })
  data_url!: string;

  @IsOptional()
  @IsIn(['COVER', 'INLINE'])
  purpose?: 'COVER' | 'INLINE';
}

export class CreateBusinessArticleDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug artikel hanya boleh huruf kecil, angka, dan tanda hubung.',
  })
  slug?: string;

  @IsString()
  @MinLength(5, { message: 'Judul artikel minimal 5 karakter.' })
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(10, { message: 'Ringkasan artikel minimal 10 karakter.' })
  @MaxLength(600)
  summary!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category!: string;

  @IsOptional()
  @IsIn(['ALL', 'CAT', 'DOG', 'BIRD', 'RABBIT', 'EXOTIC'])
  species_tag?: 'ALL' | 'CAT' | 'DOG' | 'BIRD' | 'RABBIT' | 'EXOTIC';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  reading_minutes?: number;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  cover_image_url?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  branch_id?: string | null;

  @IsOptional()
  @IsObject()
  content_json?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(300_000)
  content_html?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  keywords?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CmsArticleFaqDto)
  faqs?: CmsArticleFaqDto[];

  @IsOptional()
  @IsIn(['DRAFT', 'SUBMIT'])
  submit_action?: 'DRAFT' | 'SUBMIT';
}

export class UpdateBusinessArticleDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug artikel hanya boleh huruf kecil, angka, dan tanda hubung.',
  })
  slug?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(600)
  summary?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category?: string;

  @IsOptional()
  @IsIn(['ALL', 'CAT', 'DOG', 'BIRD', 'RABBIT', 'EXOTIC'])
  species_tag?: 'ALL' | 'CAT' | 'DOG' | 'BIRD' | 'RABBIT' | 'EXOTIC';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  reading_minutes?: number;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  cover_image_url?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  branch_id?: string | null;

  @IsOptional()
  @IsObject()
  content_json?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(300_000)
  content_html?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  keywords?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CmsArticleFaqDto)
  faqs?: CmsArticleFaqDto[];

  @IsOptional()
  @IsIn(['DRAFT', 'SUBMIT'])
  submit_action?: 'DRAFT' | 'SUBMIT';
}

export class CreatePetParentArticleDto {
  @IsString()
  @MinLength(5, { message: 'Judul artikel minimal 5 karakter.' })
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(10, { message: 'Ringkasan artikel minimal 10 karakter.' })
  @MaxLength(600)
  summary!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category!: string;

  @IsOptional()
  @IsIn(['ALL', 'CAT', 'DOG', 'BIRD', 'RABBIT', 'EXOTIC'])
  species_tag?: 'ALL' | 'CAT' | 'DOG' | 'BIRD' | 'RABBIT' | 'EXOTIC';

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  cover_image_url?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(120)
  author_pet_name?: string | null;

  @IsOptional()
  @IsObject()
  content_json?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(300_000)
  content_html?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(15)
  @IsString({ each: true })
  keywords?: string[];

  @IsOptional()
  @IsIn(['DRAFT', 'SUBMIT'])
  submit_action?: 'DRAFT' | 'SUBMIT';
}

export class UpdatePetParentArticleDto {
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(600)
  summary?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category?: string;

  @IsOptional()
  @IsIn(['ALL', 'CAT', 'DOG', 'BIRD', 'RABBIT', 'EXOTIC'])
  species_tag?: 'ALL' | 'CAT' | 'DOG' | 'BIRD' | 'RABBIT' | 'EXOTIC';

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  cover_image_url?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(120)
  author_pet_name?: string | null;

  @IsOptional()
  @IsObject()
  content_json?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(300_000)
  content_html?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(15)
  @IsString({ each: true })
  keywords?: string[];

  @IsOptional()
  @IsIn(['DRAFT', 'SUBMIT'])
  submit_action?: 'DRAFT' | 'SUBMIT';
}

export class ModerateArticleDto {
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

export class ReportGuideArticleDto {
  @IsIn([
    'MISINFORMASI_MEDIS',
    'SPAM_PROMOSI',
    'KONTEN_TIDAK_PANTAS',
    'PLAGIARISME',
    'LAINNYA',
  ])
  reason!:
    | 'MISINFORMASI_MEDIS'
    | 'SPAM_PROMOSI'
    | 'KONTEN_TIDAK_PANTAS'
    | 'PLAGIARISME'
    | 'LAINNYA';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  details?: string;
}

export class ResolveArticleReportDto {
  @IsIn(['RESOLVED', 'DISMISSED'])
  status!: 'RESOLVED' | 'DISMISSED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  resolution_note?: string;

  @IsOptional()
  @IsBoolean()
  unpublish_article?: boolean;
}

export class ToggleOrgAutoPublishArticlesDto {
  @IsBoolean()
  enabled!: boolean;
}
