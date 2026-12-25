export interface IntegrationCredentialItem {
  id: string;
  provider: string;
  label: string;
  key_version: string;
  is_active: boolean;
  has_encrypted_secret: boolean;
  rotated_at: string | null;
  created_at: string;
}

export interface WhatsappChannelItem {
  id: string;
  branch_id: string | null;
  adapter_type: string;
  phone_number_display: string;
  sender_identifier: string;
  connection_status: string;
  is_active: boolean;
}

export interface WebhookEndpointItem {
  id: string;
  url: string;
  subscribed_events: string[];
  is_active: boolean;
  consecutive_failures: number;
  signing_secret_once?: string;
}

export interface WebhookEventCatalogEntry {
  code: string;
  label: string;
  category: string;
  description: string;
}

export interface WebhookEndpointCreateFormProps {
  orgId: string;
  orgSlug: string;
}

export interface WebhookSecretCreatedCardProps {
  secret: string;
  backHref: string;
}

export interface AutoSchedulePayload {
  enabled: boolean;
  inactive_days_threshold: number;
  run_hour_wib: number;
  message_template: string;
  last_run_at: string | null;
}

export interface ReengagementCampaignItem {
  id: string;
  segment_type: string;
  target_count: number;
  sent_count: number;
  executed_at: string;
}

export interface ReengagementPanelProps {
  orgId: string;
  branchId: string | undefined;
}

export interface WhatsappQrPairing {
  channel_id: string;
  session_name: string;
  mode: 'LIVE' | 'SANDBOX';
  connection_status: string;
  qr_code_text: string | null;
  qr_image_data_url: string | null;
  expires_at: string;
  instructions: string[];
}

export interface WhatsappAntiBlockConfig {
  channel_id: string;
  max_messages_per_minute: number;
  random_delay_min_ms: number;
  random_delay_max_ms: number;
  daily_cap_per_number: number;
  quiet_hours_enabled: boolean;
  quiet_hours_start: number;
  quiet_hours_end: number;
}

export interface WhatsappChannelsPanelProps {
  orgId: string;
  orgSlug: string;
}
