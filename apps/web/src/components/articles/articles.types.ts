import type { CurrentUser, MyOrganizationSummary } from '@/components/workspace-shell.types';

export type BusinessArticleSpeciesTag = 'ALL' | 'CAT' | 'DOG' | 'BIRD' | 'RABBIT' | 'EXOTIC';

export type BusinessArticleModerationStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'PUBLISHED'
  | 'REJECTED';

export interface BusinessArticleBranchOption {
  id: string;
  code: string;
  name: string;
  city: string | null;
  is_listed: boolean;
}

export interface BusinessArticleWorkspaceMeta {
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  auto_publish_articles: boolean;
  branches: BusinessArticleBranchOption[];
}

export interface BusinessArticleSectionItem {
  heading: string;
  paragraphs: string[];
  checklist?: string[];
  bullets?: string[];
}

export interface BusinessArticleFaqItem {
  question: string;
  answer: string;
}

export interface BusinessArticleFaqDraft {
  id: string;
  question: string;
  answer: string;
}

export interface BusinessArticleItem {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  reading_minutes: number;
  cover_image_url: string | null;
  target_discover_href: string;
  target_discover_label: string;
  recommended_business_type: string;
  keywords: string[];
  sections: BusinessArticleSectionItem[];
  faqs: BusinessArticleFaqItem[];
  content_json: Record<string, unknown> | null;
  content_html: string | null;
  author_type: string;
  author_user_id: string | null;
  author_organization_id: string | null;
  author_branch_id: string | null;
  author_name: string | null;
  author_role: string | null;
  author_org_slug: string | null;
  author_org_name: string | null;
  author_branch_code: string | null;
  author_branch_name: string | null;
  author_branch_city: string | null;
  author_branch_is_listed: boolean;
  species_tag: BusinessArticleSpeciesTag | string;
  moderation_status: BusinessArticleModerationStatus | string;
  moderation_note: string | null;
  reviewed_at: string | null;
  views_count: number;
  likes_count: number;
  bookmarks_count: number;
  is_published: boolean;
  published_at: string;
  created_at: string;
  updated_at: string;
}

export interface BusinessArticleFormState {
  id: string | null;
  slug: string;
  title: string;
  summary: string;
  category: string;
  speciesTag: BusinessArticleSpeciesTag;
  coverImageUrl: string;
  branchId: string;
  contentJson: Record<string, unknown> | null;
  contentHtml: string;
  keywordsCsv: string;
  faqs: BusinessArticleFaqDraft[];
}

export interface BusinessArticleDrawerProps {
  open: boolean;
  editingArticle: BusinessArticleItem | null;
  org: MyOrganizationSummary;
  user: CurrentUser | undefined;
  meta: BusinessArticleWorkspaceMeta | undefined;
  activeBranchId: string | undefined;
  onClose: () => void;
  onSaved: () => void;
}

export interface BusinessArticlesViewProps {
  org: MyOrganizationSummary;
  user: CurrentUser | undefined;
  activeBranchId: string | undefined;
}
