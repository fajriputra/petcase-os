export interface OutboxJobPayload {
  event_id: string;
  organization_id: string;
  branch_id?: string | null;
  aggregate_type: string;
  aggregate_id: string;
  event_type: string;
  schema_version?: number;
  payload: Record<string, unknown>;
  correlation_id?: string | null;
}

export interface WebhookDeliveryRunSummary {
  enqueued: number;
  delivered: number;
  simulated: number;
  failed: number;
  circuit_broken: number;
}

export interface WhatsappDispatchRunSummary {
  skipped_quiet_hours: boolean;
  sent: number;
  simulated: number;
  failed: number;
  deferred: number;
}

export interface FileHygieneRunSummary {
  orphans_deleted: number;
  scanned_clean: number;
  scanned_rejected: number;
  clamav_enabled: boolean;
  expired_sessions_removed: number;
}

export interface SubscriptionLifecycleRunSummary {
  reminders_sent: number;
  marked_past_due: number;
  suspended: number;
}

export interface SubscriptionExpiryReminderCandidateRow {
  subscription_id: string;
  status: string;
  trial_ends_at: Date | null;
  current_period_end: Date;
  plan_name: string;
  owner_user_id: string;
  owner_email: string;
  owner_phone: string | null;
  owner_name: string;
  organization_name: string;
  organization_slug: string;
  timezone?: string | null;
}

export interface StorefrontOrderExpiryRunSummary {
  expired_orders: number;
  released_reservations: number;
}

export interface MaintenanceCycleSummary {
  executed_at: string;
  outbox: {
    published: number;
    failed: number;
  };
  webhooks: WebhookDeliveryRunSummary;
  whatsapp: WhatsappDispatchRunSummary;
  files: FileHygieneRunSummary;
  subscriptions: SubscriptionLifecycleRunSummary;
  storefront_orders: StorefrontOrderExpiryRunSummary;
}

export interface PendingWebhookDeliveryRow {
  delivery_id: string;
  organization_id: string;
  webhook_endpoint_id: string;
  outbox_event_id: string | null;
  event_type: string;
  attempt_number: number;
  endpoint_url: string;
  encrypted_signing_key: string;
  consecutive_failures: number;
  event_payload: Record<string, unknown> | null;
}

export interface PendingWhatsappDeliveryRow {
  id: string;
  organization_id: string;
  destination: string | null;
  subject: string | null;
  rendered_body: string;
}

export interface ActiveWhatsappChannelRow {
  id: string;
  adapter_type: string;
  sender_identifier: string;
  connection_status: string;
  encrypted_config: string | null;
  timezone?: string | null;
}

export interface QuarantinedFileRow {
  id: string;
  object_key: string;
  declared_mime_type: string;
  verified_mime_type: string | null;
}

export interface DeliverPendingWebhooksQueryRow {
  id: string;
}

export interface DeliverPendingWebhooksQueryRow2 {
  consecutive_failures: number;
  is_active: boolean;
}

export interface DispatchPendingWhatsappQueryRow {
  count: number;
}

export interface ScanPendingFilesAndCleanupOrphansQueryRow {
  id: string;
}

export interface AutoReengagementScheduleRow {
  scope_key: string;
  metadata: Record<string, unknown> | null;
}

export interface AutoReengagementCustomerRow {
  customer_id: string;
  full_name: string;
  phone: string;
}
