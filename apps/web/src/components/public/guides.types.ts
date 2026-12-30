import type { PublicDirectoryBranch } from './public.types';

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

export interface PetCareGuide {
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
  readonly authorName?: string | null;
  readonly authorRole?: string | null;
  readonly authorOrgSlug?: string | null;
  readonly authorBranchCode?: string | null;
}

export function mapCmsArticleToGuide(art: {
  slug: string;
  title: string;
  summary: string;
  category: string;
  reading_minutes: number;
  cover_image_url?: string | null;
  published_at: string;
  updated_at: string;
  target_discover_href: string;
  target_discover_label: string;
  recommended_business_type: string;
  keywords: string[];
  sections: Array<{ heading: string; paragraphs: string[]; checklist?: string[] }>;
  faqs: Array<{ question: string; answer: string }>;
  author_name?: string | null;
  author_role?: string | null;
  author_org_slug?: string | null;
  author_branch_code?: string | null;
}): PetCareGuide {
  return {
    slug: art.slug,
    title: art.title,
    summary: art.summary,
    category: art.category,
    readingMinutes: art.reading_minutes,
    coverImageUrl: art.cover_image_url ?? null,
    publishedAt: art.published_at.slice(0, 10),
    updatedAt: art.updated_at.slice(0, 10),
    targetDiscoverHref: art.target_discover_href,
    targetDiscoverLabel: art.target_discover_label,
    recommendedBusinessType: art.recommended_business_type,
    keywords: art.keywords,
    sections: art.sections,
    faqs: art.faqs,
    authorName: art.author_name ?? null,
    authorRole: art.author_role ?? null,
    authorOrgSlug: art.author_org_slug ?? null,
    authorBranchCode: art.author_branch_code ?? null,
  };
}
