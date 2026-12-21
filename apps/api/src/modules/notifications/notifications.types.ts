export type NotificationChannelType = 'IN_APP' | 'EMAIL' | 'WHATSAPP' | 'SMS' | 'PUSH';

export type DeliveryStatusType = 'PENDING' | 'SENT' | 'DELIVERED' | 'FAILED' | 'SUPPRESSED';

export interface NotificationDeliveryRow {
  id: string;
  organization_id: string;
  template_id: string | null;
  recipient_user_id: string | null;
  recipient_customer_id: string | null;
  channel: NotificationChannelType;
  destination: string | null;
  subject: string | null;
  rendered_body: string;
  status: DeliveryStatusType;
  idempotency_key: string | null;
  provider_message_id: string | null;
  error_detail: string | null;
  sent_at: Date | null;
  read_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface NotificationDeliveryView {
  id: string;
  organization_id: string;
  template_id: string | null;
  recipient_user_id: string | null;
  recipient_customer_id: string | null;
  channel: NotificationChannelType;
  destination: string | null;
  subject: string | null;
  rendered_body: string;
  status: DeliveryStatusType;
  idempotency_key: string | null;
  provider_message_id: string | null;
  error_detail: string | null;
  sent_at: string | null;
  read_at: string | null;
  is_read: boolean;
  created_at: string;
  updated_at: string;
}

export interface ListNotificationsResponse {
  items: NotificationDeliveryView[];
  unread_count: number;
}

export interface MarkAllReadResponse {
  updated_count: number;
  read_at: string;
}

export interface NotificationPreferenceRow {
  id: string;
  organization_id: string;
  user_id: string | null;
  customer_id: string | null;
  channel: NotificationChannelType;
  category: string;
  is_enabled: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface NotificationPreferenceView {
  id: string;
  organization_id: string;
  user_id: string | null;
  channel: NotificationChannelType;
  category: string;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface NotificationPreferencesResponse {
  items: NotificationPreferenceView[];
}

export interface CreateInAppNotificationInput {
  organizationId: string;
  recipientUserId: string;
  subject: string;
  body: string;
  category?: string;
  idempotencyKey?: string;
  templateId?: string;
  actorUserId?: string;
  correlationId?: string;
}

export interface ListInAppNotificationsQueryRow {
  count: string;
}

export interface MarkAllAsReadQueryRow {
  id: string;
}

export interface CreateInAppNotificationInTxQueryRow {
  is_enabled: boolean;
}
