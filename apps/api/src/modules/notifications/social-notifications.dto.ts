import { IsBoolean, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

export class ListMeNotificationsQueryDto {
  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;

  @IsOptional()
  @IsString()
  unread_only?: string;
}

export class UpdateSocialNotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  in_app_mentions_replies?: boolean;

  @IsOptional()
  @IsBoolean()
  push_mentions_replies?: boolean;

  @IsOptional()
  @IsBoolean()
  in_app_reactions_follows?: boolean;

  @IsOptional()
  @IsBoolean()
  push_reactions_follows?: boolean;

  @IsOptional()
  @IsBoolean()
  in_app_following_posts?: boolean;

  @IsOptional()
  @IsBoolean()
  push_following_posts?: boolean;

  @IsOptional()
  @IsBoolean()
  in_app_articles?: boolean;

  @IsOptional()
  @IsBoolean()
  push_articles?: boolean;

  @IsOptional()
  @IsBoolean()
  email_article_moderation?: boolean;

  @IsOptional()
  @IsBoolean()
  lost_pet_alerts_enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  lost_pet_push_enabled?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(120)
  lost_pet_city?: string | null;

  @IsOptional()
  @IsBoolean()
  push_transactional?: boolean;
}
