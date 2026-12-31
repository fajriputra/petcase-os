export type SocialNotificationType =
  | 'MENTION'
  | 'REPLY'
  | 'COMMENT'
  | 'REACTION'
  | 'FOLLOW'
  | 'REPOST'
  | 'VET_ANSWER'
  | 'NEW_POST'
  | 'LOST_PET_ALERT'
  | 'NEW_ARTICLE'
  | 'ARTICLE_APPROVED'
  | 'ARTICLE_REJECTED'
  | 'ARTICLE_PENDING_REVIEW'
  | 'ARTICLE_LIKE';

export interface SocialNotificationItem {
  id: string;
  actor_name_snapshot: string;
  actor_handle_snapshot: string;
  type: SocialNotificationType;
  title: string | null;
  post_id: string | null;
  comment_id: string | null;
  article_id: string | null;
  article_slug: string | null;
  target_href: string | null;
  excerpt: string | null;
  metadata_json?: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface SocialNotificationsListData {
  items: SocialNotificationItem[];
  unreadCount: number;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface UserSocialNotificationPreferences {
  in_app_mentions_replies: boolean;
  push_mentions_replies: boolean;
  in_app_reactions_follows: boolean;
  push_reactions_follows: boolean;
  in_app_following_posts: boolean;
  push_following_posts: boolean;
  in_app_articles: boolean;
  push_articles: boolean;
  email_article_moderation: boolean;
  lost_pet_alerts_enabled: boolean;
  lost_pet_push_enabled: boolean;
  lost_pet_city: string | null;
  push_transactional: boolean;
  updated_at?: string;
}

export type UpdateSocialNotificationPreferencesPayload = Partial<
  Omit<UserSocialNotificationPreferences, 'updated_at'>
>;

export type SocialNotificationIconKey =
  | 'at_sign'
  | 'stethoscope'
  | 'alert_triangle'
  | 'book_open'
  | 'check_circle'
  | 'file_edit'
  | 'clock'
  | 'heart'
  | 'user_plus'
  | 'repeat'
  | 'message_circle'
  | 'sparkles';

export type SocialNotificationTone =
  | 'forest'
  | 'danger'
  | 'ok'
  | 'warn'
  | 'sky'
  | 'teal'
  | 'rose'
  | 'amber'
  | 'clay';

export interface SocialNotificationTypeMeta {
  readonly type: SocialNotificationType;
  readonly actionLabel: string;
  readonly badgeLabel: string;
  readonly icon: SocialNotificationIconKey;
  readonly tone: SocialNotificationTone;
}
