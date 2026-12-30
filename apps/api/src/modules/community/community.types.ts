import type { CommunityCategory, CommunityReactionType } from './community.constants';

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
  author_identity: 'PERSONAL' | 'BUSINESS';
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
  author_identity: 'PERSONAL' | 'BUSINESS';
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
  case_status: 'MASIH_HILANG' | 'SUDAH_KETEMU' | 'TERSEDIA' | 'SUDAH_DIADOPSI' | null;
  is_sensitive_medical: boolean;
  comments_policy: 'EVERYONE' | 'DISABLED';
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
  author_identity: 'PERSONAL' | 'BUSINESS';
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
  identity: 'PERSONAL' | 'BUSINESS';
  label: string;
  subtitle: string;
  handle: string;
  organization_id: string | null;
  branch_id: string | null;
  is_verified_vet: boolean;
  is_verified_business: boolean;
}
