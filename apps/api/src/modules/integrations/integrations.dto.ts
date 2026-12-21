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
  WHATSAPP_ADAPTER_TYPES,
} from './integrations.constants';

export class CreateIntegrationCredentialDto {
  @IsIn(INTEGRATION_PROVIDERS)
  provider!: (typeof INTEGRATION_PROVIDERS)[number];

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  label!: string;

  @IsObject()
  config!: Record<string, unknown>;
}

export class UpdateIntegrationCredentialDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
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
  @IsUUID()
  branch_id?: string;

  @IsOptional()
  @IsIn(WHATSAPP_ADAPTER_TYPES)
  adapter_type?: (typeof WHATSAPP_ADAPTER_TYPES)[number];

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  phone_number_display!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  sender_identifier!: string;

  @IsOptional()
  @IsUUID()
  credential_id?: string;

  @IsOptional()
  @IsIn(CHANNEL_CONNECTION_STATUSES)
  connection_status?: (typeof CHANNEL_CONNECTION_STATUSES)[number];

  @IsOptional()
  @IsBoolean()
  accept_opt_in_policy?: boolean;
}

export class UpdateWhatsappChannelDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone_number_display?: string;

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
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  recipient_phone!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  message!: string;
}

export class CreateNotificationTemplateDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  code!: string;

  @IsIn(NOTIFICATION_CHANNELS)
  channel!: (typeof NOTIFICATION_CHANNELS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(20)
  locale?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  body_template!: string;
}

export class UpdateNotificationTemplateDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  body_template?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class CreateWebhookEndpointDto {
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
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  segment_type!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  inactive_days_threshold?: number;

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
