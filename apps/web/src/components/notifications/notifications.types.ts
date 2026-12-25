export type NotificationChannelType = 'IN_APP' | 'EMAIL' | 'WHATSAPP' | 'SMS' | 'PUSH';

export interface NotificationItem {
  id: string;
  channel: NotificationChannelType;
  subject: string | null;
  rendered_body: string;
  status: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationsListResponse {
  items: NotificationItem[];
  unread_count: number;
}

export interface NotificationPreferenceItem {
  id: string;
  channel: NotificationChannelType;
  category: string;
  is_enabled: boolean;
}

export interface NotificationsInnerProps {
  orgId: string;
  branchId: string | undefined;
  canSendTest?: boolean;
  onRefresh: () => void;
}
