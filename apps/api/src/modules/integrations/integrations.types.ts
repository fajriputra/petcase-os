export interface IntegrationCredentialView {
  id: string;
  organization_id: string;
  provider: string;
  label: string;
  key_version: string;
  is_active: boolean;
  has_encrypted_secret: boolean;
  rotated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantWhatsappChannelView {
  id: string;
  organization_id: string;
  branch_id: string | null;
  branch_name?: string | null;
  adapter_type: string;
  phone_number_display: string;
  sender_identifier: string;
  credential_id: string | null;
  credential_label?: string | null;
  connection_status: string;
  last_connected_at: string | null;
  last_error: string | null;
  opt_in_policy_accepted_at: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WhatsappDeliveryLogView {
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
  updated_at: string;
}

export interface NotificationTemplateView {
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

export interface WebhookEndpointView {
  id: string;
  organization_id: string;
  url: string;
  subscribed_events: string[];
  is_active: boolean;
  consecutive_failures: number;
  disabled_at: string | null;
  signing_secret_once?: string;
  created_at: string;
  updated_at: string;
}

export interface WebhookTestPingResultView {
  delivery_id: string;
  event_type: 'webhook.test';
  ok: boolean;
  status: 'DELIVERED' | 'FAILED';
  http_status_code: number | null;
  duration_ms: number;
  response_excerpt: string;
}

export interface WebhookDeliveryView {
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

export interface ReengagementCandidateView {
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

export interface ReengagementCampaignView {
  id: string;
  organization_id: string;
  branch_id: string;
  segment_type: string;
  inactive_days_threshold: number;
  message_template: string;
  target_count: number;
  sent_count: number;
  created_by_user_id: string;
  executed_at: string;
}

export interface ReengagementSendResultView {
  campaign: ReengagementCampaignView;
  queued_delivery_ids: string[];
}

export interface ListCredentialsQueryRow {
  id: string;
  organization_id: string;
  provider: string;
  label: string;
  key_version: string;
  is_active: boolean;
  rotated_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface DeleteCredentialQueryRow {
  id: string;
}

export interface ActiveStatusRow {
  id: string;
  is_active: boolean;
}

export interface ListWhatsappChannelsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string | null;
  branch_name?: string | null;
  adapter_type: string;
  phone_number_display: string;
  sender_identifier: string;
  credential_id: string | null;
  credential_label?: string | null;
  connection_status: string;
  last_connected_at: Date | null;
  last_error: string | null;
  opt_in_policy_accepted_at: Date | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface ListWhatsappDeliveriesQueryRow {
  id: string;
  destination: string | null;
  recipient_customer_id: string | null;
  recipient_name: string | null;
  subject: string | null;
  rendered_body: string;
  status: string;
  provider_message_id: string | null;
  error_detail: string | null;
  sent_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface TestWhatsappChannelQueryRow {
  id: string;
  branch_id: string | null;
  adapter_type: string;
  sender_identifier: string;
  connection_status: string;
  is_active: boolean;
  encrypted_config: string | null;
}

export interface ListNotificationTemplatesQueryRow {
  id: string;
  organization_id: string | null;
  code: string;
  channel: string;
  locale: string;
  subject: string | null;
  body_template: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface UpdateNotificationTemplateQueryRow {
  channel: string;
}

export interface TemplateOwnerRow {
  id: string;
  organization_id: string | null;
}

export interface ListWebhookEndpointsQueryRow {
  id: string;
  organization_id: string;
  url: string;
  subscribed_events: string[];
  is_active: boolean;
  consecutive_failures: number;
  disabled_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface WebhookEndpointForTestRow {
  id: string;
  organization_id: string;
  url: string;
  encrypted_signing_key: string;
  is_active: boolean;
}

export interface ListWebhookDeliveriesQueryRow {
  id: string;
  webhook_endpoint_id: string;
  outbox_event_id: string | null;
  event_type: string;
  attempt_number: number;
  status: string;
  http_status_code: number | null;
  response_excerpt: string | null;
  duration_ms: number | null;
  attempted_at: Date;
}

export interface ListReengagementCampaignsQueryRow {
  id: string;
  organization_id: string;
  branch_id: string;
  segment_type: string;
  inactive_days_threshold: number;
  message_template: string;
  target_count: number;
  sent_count: number;
  created_by_user_id: string;
  executed_at: Date;
}

export interface QueryReengagementCandidatesInTxQueryRow {
  customer_id: string;
  customer_code: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  last_appointment_at: Date | null;
  last_sale_at: Date | null;
  last_activity_at: Date | null;
  is_inactive: boolean;
  has_vaccine_due: boolean;
  upcoming_vaccine_pet_name: string | null;
  upcoming_vaccine_name: string | null;
  upcoming_vaccine_due_date: Date | null;
}

export interface ReengagementAutoScheduleView {
  enabled: boolean;
  inactive_days_threshold: number;
  run_hour_wib: number;
  message_template: string;
  last_run_at: string | null;
}

export interface WhatsappAntiBlockConfigView {
  channel_id: string;
  max_messages_per_minute: number;
  random_delay_min_ms: number;
  random_delay_max_ms: number;
  daily_cap_per_number: number;
  quiet_hours_enabled: boolean;
  quiet_hours_start: number;
  quiet_hours_end: number;
}

export interface WhatsappQrPairingView {
  channel_id: string;
  session_name: string;
  mode: 'LIVE' | 'SANDBOX';
  connection_status: string;
  qr_code_text: string | null;
  qr_image_data_url: string | null;
  expires_at: string;
  instructions: string[];
}

export interface ExternalRefMetadataRow {
  entity_id: string;
  metadata: Record<string, unknown> | null;
}

export interface WhatsappChannelLookupRow {
  id: string;
  branch_id: string | null;
  credential_id: string | null;
  adapter_type: string;
  phone_number_display: string;
  sender_identifier: string;
  connection_status: string;
}

export interface UsageCheckRow {
  used: number;
}
