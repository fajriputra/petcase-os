import type { SocialNotificationType } from '@/lib/social-notifications.types';

export type CommunityCategory =
  | 'MOMEN_LUCU'
  | 'TANYA_DOKTER'
  | 'TIPS_REVIEW'
  | 'HEWAN_HILANG'
  | 'ADOPSI'
  | 'INFO_MITRA';

export type CommunityReactionType = 'PAW' | 'LOVE' | 'LAUGH' | 'HELPFUL' | 'PRAY';

export type CommunityCaseStatus =
  | 'MASIH_HILANG'
  | 'SUDAH_KETEMU'
  | 'TERSEDIA'
  | 'SUDAH_DIADOPSI';

export type CommunityCommentsPolicy = 'EVERYONE' | 'DISABLED';

export type CommunityAuthorIdentity = 'PERSONAL' | 'BUSINESS';

export type CommunityFeedMode =
  | 'for_you'
  | 'following'
  | 'vet_qa'
  | 'lost_found'
  | 'adoption'
  | 'bookmarks';

export type CommunityStickerPack = 'cat_cute' | 'dog_happy' | 'clinic_care' | 'rabbit_exotic';

export type CommunityReportReason =
  | 'SPAM_JUDI_PENIPUAN'
  | 'KONTEN_TIDAK_PANTAS'
  | 'KEKERASAN_HEWAN'
  | 'MISINFORMASI_MEDIS'
  | 'PELECEHAN'
  | 'LAINNYA';

export type CommunityNotificationType = SocialNotificationType;

export interface CommunityStickerDef {
  readonly id: string;
  readonly pack: CommunityStickerPack;
  readonly packLabel: string;
  readonly label: string;
  readonly emoji: string;
}

export interface CommunityTrendingTag {
  tag: string;
  posts_count: number;
}

export interface CommunityMentionOption {
  id: string;
  handle: string;
  display_name: string;
  kind: 'USER' | 'BRANCH' | string;
}

export interface CommunityPetTag {
  pet_id?: string | null;
  name: string;
  species: string;
  breed?: string | null;
  age_label?: string | null;
  photo_url?: string | null;
}

export interface CommunityStructuredMeta {
  last_seen_area?: string | null;
  last_seen_date?: string | null;
  pet_traits?: string | null;
  contact_note?: string | null;
  adoption_age?: string | null;
  adoption_gender?: string | null;
  adoption_sterilized?: boolean | null;
  adoption_vaccinated?: boolean | null;
}

export interface CommunityPostMediaView {
  id: string;
  media_type: 'IMAGE' | 'VIDEO';
  url: string;
  mime_type: string;
  alt_text: string | null;
  duration_seconds: number | null;
  sort_order: number;
}

export interface CommunityPollOptionView {
  id: string;
  label: string;
  votes_count: number;
  percentage: number;
}

export interface CommunityPollView {
  id: string;
  question: string;
  ends_at: string;
  is_expired: boolean;
  total_votes: number;
  viewer_voted_option_id: string | null;
  options: CommunityPollOptionView[];
}

export interface CommunityPostSummaryForRepost {
  id: string;
  author_identity: CommunityAuthorIdentity;
  author_name: string;
  author_handle: string;
  author_role: string | null;
  author_org_name: string | null;
  author_branch_name: string | null;
  is_verified_vet: boolean;
  is_verified_business: boolean;
  category: CommunityCategory;
  content: string;
  media: CommunityPostMediaView[];
  created_at: string;
}

export interface CommunityPostView {
  id: string;
  author_user_id: string;
  author_identity: CommunityAuthorIdentity;
  author_organization_id: string | null;
  author_branch_id: string | null;
  author_name: string;
  author_handle: string;
  author_role: string | null;
  author_avatar_url: string | null;
  author_org_name: string | null;
  author_org_slug: string | null;
  author_branch_name: string | null;
  author_branch_code: string | null;
  author_branch_city: string | null;
  author_store_href: string | null;
  is_verified_vet: boolean;
  is_verified_business: boolean;
  category: CommunityCategory;
  content: string;
  hashtags: string[];
  city_label: string | null;
  tagged_branch_id: string | null;
  tagged_branch_name: string | null;
  tagged_branch_href: string | null;
  pet_tag: CommunityPetTag | null;
  structured_meta: CommunityStructuredMeta | null;
  case_status: CommunityCaseStatus | null;
  is_sensitive_medical: boolean;
  comments_policy: CommunityCommentsPolicy;
  is_pinned: boolean;
  repost_of_post_id: string | null;
  repost_of: CommunityPostSummaryForRepost | null;
  media: CommunityPostMediaView[];
  poll: CommunityPollView | null;
  reactions_count: number;
  reaction_breakdown: Record<CommunityReactionType, number>;
  comments_count: number;
  reposts_count: number;
  bookmarks_count: number;
  viewer_reaction: CommunityReactionType | null;
  viewer_bookmarked: boolean;
  viewer_is_author: boolean;
  created_at: string;
  updated_at: string;
}

export interface CommunityCommentView {
  id: string;
  post_id: string;
  parent_comment_id: string | null;
  reply_to_user_id: string | null;
  reply_to_handle: string | null;
  author_user_id: string;
  author_identity: CommunityAuthorIdentity;
  author_name: string;
  author_handle: string;
  author_role: string | null;
  author_org_name: string | null;
  author_branch_name: string | null;
  author_store_href: string | null;
  is_vet_answer: boolean;
  is_pinned: boolean;
  content: string;
  sticker_id: string | null;
  photo_url: string | null;
  likes_count: number;
  viewer_liked: boolean;
  viewer_can_delete: boolean;
  viewer_can_edit: boolean;
  created_at: string;
  updated_at: string;
  replies?: CommunityCommentView[];
}

export interface CommunityProfileView {
  kind: 'USER' | 'BRANCH';
  id: string;
  handle: string;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  role_label: string | null;
  org_name: string | null;
  org_slug: string | null;
  branch_name: string | null;
  branch_code: string | null;
  city: string | null;
  store_href: string | null;
  is_verified_vet: boolean;
  is_verified_business: boolean;
  posts_count: number;
  followers_count: number;
  following_count: number;
  viewer_following: boolean;
  viewer_blocked: boolean;
  viewer_is_self: boolean;
}

export interface CommunityComposerIdentityOption {
  identity: CommunityAuthorIdentity;
  label: string;
  subtitle: string;
  handle: string;
  organization_id: string | null;
  branch_id: string | null;
  is_verified_vet: boolean;
  is_verified_business: boolean;
}

export interface CommunityIdentitiesResponse {
  user_handle: string;
  user_bio: string | null;
  identities: CommunityComposerIdentityOption[];
}

export interface CommunityUploadedImageResponse {
  asset_id?: string;
  media_type: 'IMAGE';
  url: string;
  mime_type: string;
  size_bytes?: number;
}

export interface CommunityUploadedVideoResponse {
  asset_id?: string;
  media_type: 'VIDEO';
  url: string;
  mime_type: string;
  size_bytes?: number;
  duration_seconds: number | null;
}

export interface CommunityPostMediaInput {
  media_type: 'IMAGE' | 'VIDEO';
  url: string;
  mime_type: string;
  alt_text?: string;
  duration_seconds?: number;
}

export interface CommunityCreatePostPayload {
  author_identity?: CommunityAuthorIdentity;
  organization_id?: string | null;
  branch_id?: string | null;
  category: CommunityCategory;
  content?: string;
  city_label?: string;
  tagged_branch_id?: string | null;
  pet_tag?: {
    pet_id?: string | null;
    name: string;
    species: string;
    breed?: string;
    age_label?: string;
    photo_url?: string;
  };
  structured_meta?: {
    last_seen_area?: string;
    last_seen_date?: string;
    pet_traits?: string;
    contact_note?: string;
    adoption_age?: string;
    adoption_gender?: string;
    adoption_sterilized?: boolean;
    adoption_vaccinated?: boolean;
  };
  is_sensitive_medical?: boolean;
  comments_policy?: CommunityCommentsPolicy;
  repost_of_post_id?: string | null;
  media?: CommunityPostMediaInput[];
  poll?: {
    question: string;
    options: string[];
    duration_days?: number;
  };
}

export interface CommunityUpdatePostPayload {
  content?: string;
  city_label?: string;
  is_sensitive_medical?: boolean;
  comments_policy?: CommunityCommentsPolicy;
  case_status?: CommunityCaseStatus;
  is_pinned?: boolean;
}

export interface CommunityCreateCommentPayload {
  parent_comment_id?: string | null;
  reply_to_user_id?: string | null;
  author_identity?: CommunityAuthorIdentity;
  organization_id?: string | null;
  branch_id?: string | null;
  content?: string;
  sticker_id?: string | null;
  photo_url?: string | null;
}

export interface CommunityReactionToggleResponse {
  viewer_reaction: CommunityReactionType | null;
  reactions_count: number;
  reaction_breakdown: Record<CommunityReactionType, number>;
}

export interface CommunityBookmarkToggleResponse {
  bookmarked: boolean;
  bookmarks_count: number;
}

export interface CommunityCommentLikeResponse {
  liked: boolean;
  likes_count: number;
}

export interface CommunityCommentPinResponse {
  id: string;
  is_pinned: boolean;
}

export interface CommunityFollowToggleResponse {
  following: boolean;
}

export interface CommunityBlockToggleResponse {
  blocked: boolean;
}

export interface CommunityNotificationItem {
  id: string;
  actor_name_snapshot: string;
  actor_handle_snapshot: string;
  type: CommunityNotificationType | string;
  title?: string | null;
  post_id: string | null;
  comment_id: string | null;
  article_id?: string | null;
  article_slug?: string | null;
  target_href?: string | null;
  excerpt: string | null;
  metadata_json?: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface CommunityReportPayload {
  post_id?: string;
  comment_id?: string;
  reason: CommunityReportReason;
  details?: string;
}

export interface CommunityUpdateProfilePayload {
  community_handle?: string;
  community_bio?: string | null;
}

export interface CommunityPortalPetOption {
  id: string;
  name: string;
  species_name: string;
  species_label?: string | null;
  breed_name: string | null;
  organization_name?: string;
  source?: 'CLINIC_LINKED' | 'PERSONAL_ONLY' | 'UNIFIED';
  user_pet_id?: string | null;
  primary_clinic_pet_id?: string | null;
  photo_url?: string | null;
}
