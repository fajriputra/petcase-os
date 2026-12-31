export type RealtimeEventType =
  | 'appointment.created'
  | 'queue.updated'
  | 'chat.message.received'
  | 'chat.reply.received'
  | 'grooming.updated'
  | 'boarding.updated'
  | 'ecommerce.order.created'
  | 'ecommerce.booking.created'
  | 'ecommerce.updated'
  | 'storefront.order.payment_updated'
  | 'subscription.updated'
  | 'social.notification.received'
  | 'community.branch.activity';

export type RealtimeToastTone = 'ok' | 'danger' | 'info';

export interface RealtimeEventPayload {
  event_type: RealtimeEventType;
  organization_id?: string;
  branch_id?: string;
  user_id?: string;
  order_number?: string;
  order_status?: string;
  payment_status?: string;
  title?: string;
  message?: string;
  toast_tone?: RealtimeToastTone;
  invalidate_keys: string[];
  occurred_at: string;
}

export interface VerifyBranchStreamAccessRow {
  membership_id: string;
  branch_scope_mode: 'EXPLICIT' | 'ALL_BRANCHES';
  has_branch_access: boolean;
}
