import type {
  MailBadge,
  MailDetailRow,
  MailHighlightBox,
  MailIcalEvent,
  MailItemsTable,
  MailNoticeBox,
} from '../../common/mail/mail.service';

export interface EnqueueDeliveryRow {
  id: string;
}

export interface EnqueueWhatsappParams {
  organizationId: string;
  recipientCustomerId?: string | null;
  recipientUserId?: string | null;
  recipientPhone: string | null | undefined;
  subject: string;
  body: string;
  idempotencyKey?: string;
}

export interface TransactionalEmailParams {
  to: string | null | undefined;
  subject: string;
  heading: string;
  body: string;
  brandName?: string | null;
  brandSubtitle?: string | null;
  badge?: MailBadge;
  highlightBox?: MailHighlightBox;
  details?: MailDetailRow[];
  itemsTable?: MailItemsTable;
  noticeBox?: MailNoticeBox;
  footnote?: string | null;
  actionLabel?: string;
  actionUrl?: string;
  secondaryActionLabel?: string;
  secondaryActionUrl?: string;
  icalEvent?: MailIcalEvent;
}

export interface AutoNotifyCustomerContactRow {
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  pet_name: string | null;
  branch_name: string | null;
  organization_name?: string | null;
  timezone?: string | null;
}

export interface AutoNotifyBranchTargetRow {
  organization_name: string;
  organization_slug: string;
  branch_name: string;
  branch_phone: string | null;
  timezone?: string | null;
  admin_user_id: string | null;
  admin_name: string | null;
  admin_email: string | null;
  admin_phone: string | null;
}

export interface ScheduledReminderCandidateRow {
  ref_id: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string;
  pet_name: string;
  branch_name: string;
  label: string;
  target_date: string;
  timezone?: string | null;
}
