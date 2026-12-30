export interface IntegrationCredentialItem {
  id: string;
  provider: string;
  label: string;
  key_version: string;
  is_active: boolean;
  has_encrypted_secret: boolean;
  rotated_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface WhatsappChannelItem {
  id: string;
  branch_id: string | null;
  branch_name?: string | null;
  adapter_type: string;
  phone_number_display: string;
  sender_identifier: string;
  credential_id?: string | null;
  credential_label?: string | null;
  connection_status: string;
  last_connected_at?: string | null;
  last_error?: string | null;
  is_active: boolean;
}

export interface WhatsappDeliveryLogItem {
  id: string;
  destination: string | null;
  recipient_customer_id: string | null;
  recipient_name: string | null;
  subject: string | null;
  rendered_body: string;
  status: string;
  provider_message_id: string | null;
  error_detail: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface NotificationTemplateItem {
  id: string;
  organization_id: string | null;
  code: string;
  channel: string;
  locale: string;
  subject: string | null;
  body_template: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebhookEndpointItem {
  id: string;
  url: string;
  subscribed_events: string[];
  is_active: boolean;
  consecutive_failures: number;
  disabled_at?: string | null;
  signing_secret_once?: string;
  created_at?: string;
}

export interface WebhookDeliveryItem {
  id: string;
  webhook_endpoint_id: string;
  outbox_event_id: string | null;
  event_type: string;
  attempt_number: number;
  status: string;
  http_status_code: number | null;
  response_excerpt: string | null;
  duration_ms: number | null;
  attempted_at: string;
}

export interface WebhookTestPingResult {
  delivery_id: string;
  event_type: 'webhook.test';
  ok: boolean;
  status: 'DELIVERED' | 'FAILED';
  http_status_code: number | null;
  duration_ms: number;
  response_excerpt: string;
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

export interface ReengagementCandidateItem {
  customer_id: string;
  customer_code: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  last_appointment_at: string | null;
  last_sale_at: string | null;
  last_activity_at: string | null;
  is_inactive: boolean;
  has_vaccine_due: boolean;
  upcoming_vaccine_pet_name: string | null;
  upcoming_vaccine_name: string | null;
  upcoming_vaccine_due_date: string | null;
  reasons: string[];
  has_valid_phone: boolean;
}

export interface ReengagementCampaignItem {
  id: string;
  segment_type: string;
  inactive_days_threshold?: number;
  target_count: number;
  sent_count: number;
  executed_at: string;
}

export interface ReengagementPanelProps {
  orgId: string;
  orgSlug?: string;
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
