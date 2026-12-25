export interface ChatThreadRow {
  id: string;
  subject: string;
  thread_type: string;
  status: string;
  portal_user_name: string | null;
  customer_name: string | null;
  last_message_preview: string | null;
  unread_count: number;
  last_message_at: string;
}

export interface ChatMessageRow {
  id: string;
  sender_role: string;
  sender_name: string;
  body: string;
  attachment_url?: string | null;
  created_at: string;
}

export interface ChatThreadDetailResponse {
  thread: ChatThreadRow;
  messages: ChatMessageRow[];
}

export interface BranchChatInnerProps {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}
