import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { NotificationChannelType } from './notifications.types';

const NOTIFICATION_CHANNELS: readonly NotificationChannelType[] = [
  'IN_APP',
  'EMAIL',
  'WHATSAPP',
  'SMS',
  'PUSH',
];

export class ListNotificationsQueryDto {
  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  unread_only?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  page_size?: string;
}

export class SendInAppNotificationDto {
  @IsOptional()
  @IsUUID()
  recipient_user_id?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  subject!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  category?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  idempotency_key?: string;
}

export class NotificationPreferenceItemDto {
  @IsIn(NOTIFICATION_CHANNELS)
  channel!: NotificationChannelType;

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  category!: string;

  @IsBoolean()
  is_enabled!: boolean;
}

export class UpdateNotificationPreferencesDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => NotificationPreferenceItemDto)
  preferences?: NotificationPreferenceItemDto[];

  @IsOptional()
  @IsIn(NOTIFICATION_CHANNELS)
  channel?: NotificationChannelType;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  category?: string;

  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}
