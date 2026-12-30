export type ChatThreadType = 'GENERAL' | 'TELE_TRIAGE' | 'BOOKING' | 'ORDER';

export type ChatThreadStatus = 'OPEN' | 'RESOLVED' | 'ARCHIVED';

export type ChatSenderRole = 'CUSTOMER' | 'STAFF' | 'VETERINARIAN' | 'SYSTEM';

export interface ChatThreadView {
  id: string;
  organization_id: string;
  organization_name: string | null;
  organization_slug: string | null;
  branch_id: string;
  branch_code: string | null;
  branch_name: string | null;
  portal_user_id: string | null;
  portal_user_name: string | null;
  customer_id: string | null;
  customer_name: string | null;
  pet_id: string | null;
  pet_name: string | null;
  thread_type: ChatThreadType;
  subject: string;
  status: ChatThreadStatus;
  last_message_preview: string | null;
  unread_count: number;
  last_message_at: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageView {
  id: string;
  organization_id: string;
  thread_id: string;
  sender_user_id: string | null;
  sender_role: ChatSenderRole;
  sender_name: string;
  body: string;
  attachment_url: string | null;
  read_at: string | null;
  created_at: string;
}

export interface ChatThreadDetailView {
  thread: ChatThreadView;
  messages: ChatMessageView[];
}

export interface CreatePortalThreadQueryRow {
  organization_id: string;
  branch_id: string;
  org_slug: string;
  org_name: string;
  branch_code: string;
  branch_name: string;
}

export interface CreatePortalThreadQueryRow2 {
  id: string;
  full_name: string;
}

export interface UpdateStaffThreadStatusQueryRow {
  id: string;
}

export interface LoadBranchLookupQueryRow {
  id: string;
  code: string;
  name: string;
}

export interface LoadUserContactQueryRow {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  email_verified_at: Date | null;
  phone_verified_at: Date | null;
}
