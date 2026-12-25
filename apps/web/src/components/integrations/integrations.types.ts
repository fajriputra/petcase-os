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
