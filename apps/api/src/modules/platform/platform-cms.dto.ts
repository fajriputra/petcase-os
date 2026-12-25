import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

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
  keywords?: string[];

  @IsOptional()
  @IsArray()
  sections?: Array<{ heading: string; paragraphs: string[]; checklist?: string[] }>;

  @IsOptional()
  @IsArray()
  faqs?: Array<{ question: string; answer: string }>;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  author_name?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  author_role?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  author_org_slug?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  author_branch_code?: string | null;

  @IsOptional()
  @IsBoolean()
  is_published?: boolean;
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
  keywords?: string[];

  @IsOptional()
  @IsArray()
  sections?: Array<{ heading: string; paragraphs: string[]; checklist?: string[] }>;

  @IsOptional()
  @IsArray()
  faqs?: Array<{ question: string; answer: string }>;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  author_name?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  author_role?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  author_org_slug?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  author_branch_code?: string | null;

  @IsOptional()
  @IsBoolean()
  is_published?: boolean;
}

export class UpdatePlatformSiteSettingDto {
  @IsDefined({ message: 'Nilai pengaturan wajib diisi.' })
  value!: Record<string, unknown> | unknown[];
}

export class UpdateBranchFeaturedAdDto {
  @IsBoolean()
  is_featured!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  featured_tagline?: string | null;

  @IsOptional()
  @IsString()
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
  @IsInt()
  @Min(1)
  @Max(500)
  max_branches?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5000)
  max_staff?: number;
}
