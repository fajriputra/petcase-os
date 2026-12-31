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

export interface SocialNotificationView {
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
  metadata_json: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface UserSocialNotificationPreferencesView {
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
  updated_at: string | null;
}

export interface UpdateUserSocialNotificationPreferencesInput {
  in_app_mentions_replies?: boolean;
  push_mentions_replies?: boolean;
  in_app_reactions_follows?: boolean;
  push_reactions_follows?: boolean;
  in_app_following_posts?: boolean;
  push_following_posts?: boolean;
  in_app_articles?: boolean;
  push_articles?: boolean;
  email_article_moderation?: boolean;
  lost_pet_alerts_enabled?: boolean;
  lost_pet_push_enabled?: boolean;
  lost_pet_city?: string | null;
  push_transactional?: boolean;
}

export interface NotifyUserParams {
  recipientUserId: string;
  actorUserId?: string | null;
  actorName: string;
  actorHandle: string;
  type: SocialNotificationType;
  title?: string | null;
  postId?: string | null;
  commentId?: string | null;
  articleId?: string | null;
  articleSlug?: string | null;
  targetHref?: string | null;
  excerpt?: string | null;
  metadata?: Record<string, unknown>;
  bypassPreferenceCheck?: boolean;
}

export interface NotifyBranchStaffParams {
  organizationId: string;
  branchId?: string | null;
  actorUserId?: string | null;
  subject: string;
  body: string;
  idempotencyKey?: string;
  eventTitle?: string;
  eventMessage?: string;
}

export interface DispatchNewPostNotificationsParams {
  postId: string;
  category: string;
  content: string;
  cityLabel?: string | null;
  authorUserId: string;
  authorIdentity: 'PERSONAL' | 'BUSINESS';
  authorBranchId?: string | null;
  authorName: string;
  authorHandle: string;
  mentionedUserIds: string[];
}

export interface NotifyArticleSubmittedParams {
  articleId: string;
  slug: string;
  title: string;
  authorUserId: string;
  authorName: string;
  authorHandle: string;
  authorType: 'PLATFORM' | 'BUSINESS' | 'PET_PARENT' | string;
}

export interface NotifyArticleModerationResultParams {
  articleId: string;
  slug: string;
  title: string;
  decision: 'APPROVE' | 'REJECT';
  moderationNote?: string | null;
  authorUserId: string;
  authorType: 'PLATFORM' | 'BUSINESS' | 'PET_PARENT' | string;
  authorOrgId?: string | null;
  authorOrgSlug?: string | null;
  authorBranchId?: string | null;
  actorUserId: string;
}

export interface DispatchPublishedArticleNotificationsParams {
  articleId: string;
  slug: string;
  title: string;
  summary: string;
  authorUserId: string;
  authorName: string;
  authorHandle: string;
  authorType: 'PLATFORM' | 'BUSINESS' | 'PET_PARENT' | string;
  authorBranchId?: string | null;
  notifyUsers?: boolean;
}
