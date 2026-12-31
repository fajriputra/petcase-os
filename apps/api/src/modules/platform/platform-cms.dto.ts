import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsISO8601,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class CmsArticleSectionDto {
  @IsString()
  @MinLength(1, { message: 'Judul bagian artikel wajib diisi.' })
  @MaxLength(200)
  heading!: string;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  paragraphs!: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  checklist?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  bullets?: string[];
}

export class CmsArticleFaqDto {
  @IsString()
  @MinLength(1, { message: 'Pertanyaan FAQ artikel wajib diisi.' })
  @MaxLength(300)
  question!: string;

  @IsString()
  @MinLength(1, { message: 'Jawaban FAQ artikel wajib diisi.' })
  @MaxLength(2000)
  answer!: string;
}

export class UpsertCmsArticleDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug artikel hanya boleh huruf kecil, angka, dan tanda hubung.',
  })
  slug?: string;

  @IsString()
  @MinLength(5)
  @MaxLength(200)
  title!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(600)
  summary!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  reading_minutes?: number;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(500)
  cover_image_url?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  target_discover_href?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  target_discover_label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  recommended_business_type?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  keywords?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => CmsArticleSectionDto)
  sections?: CmsArticleSectionDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CmsArticleFaqDto)
  faqs?: CmsArticleFaqDto[];

  @IsOptional()
  @IsObject()
  content_json?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(300_000)
  content_html?: string;

  @IsOptional()
  @IsIn(['ALL', 'CAT', 'DOG', 'BIRD', 'RABBIT', 'EXOTIC'])
  species_tag?: 'ALL' | 'CAT' | 'DOG' | 'BIRD' | 'RABBIT' | 'EXOTIC';

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(120)
  author_name?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(120)
  author_role?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(80)
  author_org_slug?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(40)
  author_branch_code?: string | null;

  @IsOptional()
  @IsBoolean()
  is_published?: boolean;

  @IsOptional()
  @IsBoolean()
  notify_users?: boolean;
}

export class UpdateCmsArticleDto {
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
  @IsInt()
  @Min(1)
  @Max(60)
  reading_minutes?: number;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(500)
  cover_image_url?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  target_discover_href?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  target_discover_label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  recommended_business_type?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  keywords?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => CmsArticleSectionDto)
  sections?: CmsArticleSectionDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CmsArticleFaqDto)
  faqs?: CmsArticleFaqDto[];

  @IsOptional()
  @IsObject()
  content_json?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(300_000)
  content_html?: string;

  @IsOptional()
  @IsIn(['ALL', 'CAT', 'DOG', 'BIRD', 'RABBIT', 'EXOTIC'])
  species_tag?: 'ALL' | 'CAT' | 'DOG' | 'BIRD' | 'RABBIT' | 'EXOTIC';

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(120)
  author_name?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(120)
  author_role?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(80)
  author_org_slug?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(40)
  author_branch_code?: string | null;

  @IsOptional()
  @IsBoolean()
  is_published?: boolean;

  @IsOptional()
  @IsBoolean()
  notify_users?: boolean;
}

export class UpdatePlatformSiteSettingDto {
  @IsDefined({ message: 'Nilai pengaturan wajib diisi.' })
  value!: Record<string, unknown> | unknown[];
}

export class UpdateBranchFeaturedAdDto {
  @IsBoolean()
  is_featured!: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(180)
  featured_tagline?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @IsISO8601(
    { strict: true },
    { message: 'Tanggal masa berlaku Mitra Unggulan harus berformat ISO-8601 valid.' },
  )
  @MaxLength(40)
  featured_until?: string | null;
}

export class UpdatePlatformPlanDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(\.\d{1,4})?$/, { message: 'Harga paket harus berupa angka positif valid.' })
  price_amount?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(500)
  max_branches?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(5000)
  max_staff?: number | null;
}
