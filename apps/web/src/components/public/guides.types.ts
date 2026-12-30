import type { PublicDirectoryBranch } from './public.types';

export type GuideAuthorType = 'PLATFORM' | 'BUSINESS' | 'PET_PARENT';

export type GuideSpeciesTag = 'ALL' | 'CAT' | 'DOG' | 'BIRD' | 'RABBIT' | 'EXOTIC';

export type GuideModerationStatus = 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'REJECTED';

export type GuideReportReason =
  | 'MISINFORMASI_MEDIS'
  | 'SPAM_PROMOSI'
  | 'KONTEN_TIDAK_PANTAS'
  | 'PLAGIARISME'
  | 'LAINNYA';

export interface GuideDetailPageProps {
  params: Promise<{ slug: string }>;
}

export interface GuidesIndexViewProps {
  initialGuides?: readonly PetCareGuide[];
}

export interface GuideDetailViewProps {
  guide: PetCareGuide;
  recommendedBranches: PublicDirectoryBranch[];
  relatedGuides?: readonly PetCareGuide[];
}

export interface PetCareGuideSection {
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly checklist?: readonly string[];
}

export interface PetCareGuideFaq {
  readonly question: string;
  readonly answer: string;
}

/**
 * Payload respons artikel CMS publik & editorial dari backend (`/public/cms/articles`,
 * `/public/cms/articles/:slug`, `/portal/me/articles`, `/guides/me/bookmarks`).
 * Bidang tambahan bersifat opsional agar kompatibel penuh dengan data lama.
 */
export interface PublicCmsArticle {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  reading_minutes: number;
  cover_image_url?: string | null;
  target_discover_href: string;
  target_discover_label: string;
  recommended_business_type: string;
  keywords: string[];
  sections: Array<{
    heading: string;
    paragraphs: string[];
    checklist?: string[];
    bullets?: string[];
  }>;
  faqs: Array<{ question: string; answer: string }>;
  content_json?: Record<string, unknown> | null;
  content_html?: string | null;
  author_type?: GuideAuthorType | string | null;
  author_user_id?: string | null;
  author_organization_id?: string | null;
  author_branch_id?: string | null;
  author_name?: string | null;
  author_role?: string | null;
  author_org_slug?: string | null;
  author_org_name?: string | null;
  author_org_logo_url?: string | null;
  author_branch_code?: string | null;
  author_branch_name?: string | null;
  author_branch_city?: string | null;
  author_branch_is_listed?: boolean;
  author_avatar_url?: string | null;
  author_pet_name?: string | null;
  species_tag?: GuideSpeciesTag | string | null;
  moderation_status?: GuideModerationStatus | string | null;
  moderation_note?: string | null;
  reviewed_at?: string | null;
  views_count?: number;
  likes_count?: number;
  bookmarks_count?: number;
  viewer_liked?: boolean;
  viewer_bookmarked?: boolean;
  is_published?: boolean;
  published_at: string;
  created_at?: string;
  updated_at: string;
}

export interface PetCareGuide {
  readonly id?: string;
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly category: string;
  readonly readingMinutes: number;
  readonly coverImageUrl?: string | null;
  readonly publishedAt: string;
  readonly updatedAt: string;
  readonly targetDiscoverHref: string;
  readonly targetDiscoverLabel: string;
  readonly recommendedBusinessType: string;
  readonly keywords: readonly string[];
  readonly sections: readonly PetCareGuideSection[];
  readonly faqs: readonly PetCareGuideFaq[];
  readonly contentHtml?: string | null;
  readonly contentJson?: Record<string, unknown> | null;
  readonly authorType?: GuideAuthorType;
  readonly authorName?: string | null;
  readonly authorRole?: string | null;
  readonly authorOrgSlug?: string | null;
  readonly authorOrgName?: string | null;
  readonly authorOrgLogoUrl?: string | null;
  readonly authorBranchCode?: string | null;
  readonly authorBranchName?: string | null;
  readonly authorBranchCity?: string | null;
  readonly authorBranchIsListed?: boolean;
  readonly authorAvatarUrl?: string | null;
  readonly authorPetName?: string | null;
  readonly speciesTag?: GuideSpeciesTag;
  readonly viewsCount?: number;
  readonly likesCount?: number;
  readonly bookmarksCount?: number;
  readonly viewerLiked?: boolean;
  readonly viewerBookmarked?: boolean;
}

const VALID_AUTHOR_TYPES: ReadonlySet<string> = new Set<GuideAuthorType>([
  'PLATFORM',
  'BUSINESS',
  'PET_PARENT',
]);

const VALID_SPECIES_TAGS: ReadonlySet<string> = new Set<GuideSpeciesTag>([
  'ALL',
  'CAT',
  'DOG',
  'BIRD',
  'RABBIT',
  'EXOTIC',
]);

function normalizeAuthorType(raw: string | null | undefined): GuideAuthorType {
  const upper = (raw ?? 'PLATFORM').trim().toUpperCase();
  return VALID_AUTHOR_TYPES.has(upper) ? (upper as GuideAuthorType) : 'PLATFORM';
}

function normalizeSpeciesTag(raw: string | null | undefined): GuideSpeciesTag {
  const upper = (raw ?? 'ALL').trim().toUpperCase();
  return VALID_SPECIES_TAGS.has(upper) ? (upper as GuideSpeciesTag) : 'ALL';
}

export function mapCmsArticleToGuide(art: PublicCmsArticle): PetCareGuide {
  const sections: PetCareGuideSection[] = Array.isArray(art.sections)
    ? art.sections.map((sec) => ({
        heading: sec.heading,
        paragraphs: Array.isArray(sec.paragraphs) ? sec.paragraphs : [],
        checklist:
          Array.isArray(sec.checklist) && sec.checklist.length > 0
            ? sec.checklist
            : Array.isArray(sec.bullets) && sec.bullets.length > 0
              ? sec.bullets
              : undefined,
      }))
    : [];

  return {
    id: art.id,
    slug: art.slug,
    title: art.title,
    summary: art.summary,
    category: art.category,
    readingMinutes: Number(art.reading_minutes) || 1,
    coverImageUrl: art.cover_image_url ?? null,
    publishedAt: (art.published_at ?? '').slice(0, 10),
    updatedAt: (art.updated_at ?? '').slice(0, 10),
    targetDiscoverHref: art.target_discover_href || '/discover',
    targetDiscoverLabel: art.target_discover_label || 'Cari Mitra Terdekat',
    recommendedBusinessType: art.recommended_business_type || 'VETERINARY_CLINIC',
    keywords: Array.isArray(art.keywords) ? art.keywords : [],
    sections,
    faqs: Array.isArray(art.faqs) ? art.faqs : [],
    contentHtml: art.content_html ?? null,
    contentJson: art.content_json ?? null,
    authorType: normalizeAuthorType(art.author_type),
    authorName: art.author_name ?? null,
    authorRole: art.author_role ?? null,
    authorOrgSlug: art.author_org_slug ?? null,
    authorOrgName: art.author_org_name ?? null,
    authorOrgLogoUrl: art.author_org_logo_url ?? null,
    authorBranchCode: art.author_branch_code ?? null,
    authorBranchName: art.author_branch_name ?? null,
    authorBranchCity: art.author_branch_city ?? null,
    authorBranchIsListed:
      art.author_branch_is_listed !== undefined
        ? Boolean(art.author_branch_is_listed)
        : Boolean(art.author_org_slug && art.author_branch_code),
    authorAvatarUrl: art.author_avatar_url ?? null,
    authorPetName: art.author_pet_name ?? null,
    speciesTag: normalizeSpeciesTag(art.species_tag),
    viewsCount: Number(art.views_count ?? 0),
    likesCount: Number(art.likes_count ?? 0),
    bookmarksCount: Number(art.bookmarks_count ?? 0),
    viewerLiked: Boolean(art.viewer_liked),
    viewerBookmarked: Boolean(art.viewer_bookmarked),
  };
}
