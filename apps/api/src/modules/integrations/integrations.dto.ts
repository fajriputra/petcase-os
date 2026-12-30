import { Transform } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  CHANNEL_CONNECTION_STATUSES,
  INTEGRATION_PROVIDERS,
  NOTIFICATION_CHANNELS,
  REENGAGEMENT_SEGMENT_TYPES,
  WHATSAPP_ADAPTER_TYPES,
} from './integrations.constants';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const trimUpper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export class CreateIntegrationCredentialDto {
  @IsIn(INTEGRATION_PROVIDERS)
  provider!: (typeof INTEGRATION_PROVIDERS)[number];

  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  label!: string;

  @IsObject()
  config!: Record<string, unknown>;
}

export class UpdateIntegrationCredentialDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  label?: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateWhatsappChannelDto {
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  branch_id?: string | null;

  @IsOptional()
  @IsIn(WHATSAPP_ADAPTER_TYPES)
  adapter_type?: (typeof WHATSAPP_ADAPTER_TYPES)[number];

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  phone_number_display!: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  sender_identifier!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  credential_id?: string | null;

  @IsOptional()
  @IsIn(CHANNEL_CONNECTION_STATUSES)
  connection_status?: (typeof CHANNEL_CONNECTION_STATUSES)[number];

  @IsOptional()
  @IsBoolean()
  accept_opt_in_policy?: boolean;
}

export class UpdateWhatsappChannelDto {
  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  branch_id?: string | null;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(40)
  phone_number_display?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  credential_id?: string | null;

  @IsOptional()
  @IsIn(CHANNEL_CONNECTION_STATUSES)
  connection_status?: (typeof CHANNEL_CONNECTION_STATUSES)[number];

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsBoolean()
  accept_opt_in_policy?: boolean;
}

export class TestWhatsappSendDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  recipient_phone!: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  message!: string;
}

export class CreateNotificationTemplateDto {
  @Transform(trimUpper)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  code!: string;

  @IsIn(NOTIFICATION_CHANNELS)
  channel!: (typeof NOTIFICATION_CHANNELS)[number];

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(20)
  locale?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(200)
  subject?: string | null;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  body_template!: string;
}

export class UpdateNotificationTemplateDto {
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(200)
  subject?: string | null;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(4000)
  body_template?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateWebhookEndpointDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  url!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  subscribed_events!: string[];
}

export class UpdateWebhookEndpointDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  url?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  subscribed_events?: string[];

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class SendReengagementCampaignDto {
  @Transform(trimUpper)
  @IsString()
  @IsIn(REENGAGEMENT_SEGMENT_TYPES)
  segment_type!: (typeof REENGAGEMENT_SEGMENT_TYPES)[number];

  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(3650)
  inactive_days_threshold?: number;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message_template!: string;

  @IsOptional()
  @IsUUID()
  branch_id?: string;
}

export class UpsertReengagementAutoScheduleDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(365)
  inactive_days_threshold?: number;

  @IsOptional()
  @IsInt()
  @Min(8)
  @Max(20)
  run_hour_wib?: number;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message_template!: string;
}

export class UpsertWhatsappAntiBlockDto {
  @IsInt()
  @Min(1)
  @Max(60)
  max_messages_per_minute!: number;

  @IsInt()
  @Min(500)
  @Max(30000)
  random_delay_min_ms!: number;

  @IsInt()
  @Min(1000)
  @Max(60000)
  random_delay_max_ms!: number;

  @IsInt()
  @Min(10)
  @Max(5000)
  daily_cap_per_number!: number;

  @IsBoolean()
  quiet_hours_enabled!: boolean;

  @IsInt()
  @Min(0)
  @Max(23)
  quiet_hours_start!: number;

  @IsInt()
  @Min(0)
  @Max(23)
  quiet_hours_end!: number;
}
