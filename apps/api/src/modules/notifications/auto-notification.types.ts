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
  actionLabel?: string;
  actionUrl?: string;
}

export interface AutoNotifyCustomerContactRow {
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  pet_name: string | null;
  branch_name: string | null;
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
}
