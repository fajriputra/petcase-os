import { legacySectionsToHtml } from '@/components/rich-text/rich-text.utils';
import { ApiClientError } from '@/lib/api-client';
import { getWebEnv } from '@/lib/env';
import { resolveApiMediaUrl } from '@/lib/media-url';
import type {
  ArticleAuthorType,
  ArticleModerationStatus,
  ArticleSpeciesTag,
  CmsArticleFormState,
  PlatformCmsArticleItem,
  PlatformPlanDraft,
  PlatformPlanEntry,
} from './platform-console.types';

const VALID_SPECIES_TAGS: ReadonlySet<string> = new Set([
  'ALL',
  'CAT',
  'DOG',
  'BIRD',
  'RABBIT',
  'EXOTIC',
]);

const SAFE_COVER_URL_RE = /^(\/(?![/\\])[^\s\\]*|https:\/\/[^\s\\]+)$/i;

export function normalizeArticleSpeciesTag(raw: string | null | undefined): ArticleSpeciesTag {
  const upper = (raw ?? 'ALL').trim().toUpperCase();
  return VALID_SPECIES_TAGS.has(upper) ? (upper as ArticleSpeciesTag) : 'ALL';
}

export function normalizeArticleModerationStatus(
  raw: string | null | undefined,
  isPublished?: boolean,
): ArticleModerationStatus {
  const upper = (raw ?? '').trim().toUpperCase();
  if (
    upper === 'DRAFT' ||
    upper === 'PENDING_REVIEW' ||
    upper === 'PUBLISHED' ||
    upper === 'REJECTED'
  ) {
    return upper;
  }
  return isPublished ? 'PUBLISHED' : 'DRAFT';
}

export function normalizeArticleAuthorType(raw: string | null | undefined): ArticleAuthorType {
  const upper = (raw ?? 'PLATFORM').trim().toUpperCase();
  if (upper === 'BUSINESS' || upper === 'PET_PARENT' || upper === 'PLATFORM') {
    return upper;
  }
  return 'PLATFORM';
}

export function resolveArticleCoverPreviewUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed || !SAFE_COVER_URL_RE.test(trimmed)) return null;
  if (trimmed.startsWith('/api/')) {
    return resolveApiMediaUrl(trimmed);
  }
  return trimmed;
}

export function isMfaRequiredError(err: unknown): boolean {
  return err instanceof ApiClientError && err.subCode === 'MFA_REQUIRED';
}

export function articleToFormState(article: PlatformCmsArticleItem): CmsArticleFormState {
  const hasRichContent = Boolean(article.content_html && article.content_html.trim().length > 0);
  const resolvedHtml = hasRichContent
    ? (article.content_html ?? '')
    : article.sections.length > 0
      ? legacySectionsToHtml(
          article.sections.map((s) => ({
            heading: s.heading,
            paragraphs: s.paragraphs,
            checklist: s.checklist ?? s.bullets,
          })),
        )
      : '';

  return {
    id: article.id,
    slug: article.slug,
    title: article.title,
    summary: article.summary,
    category: article.category,
    speciesTag: normalizeArticleSpeciesTag(article.species_tag),
    readingMinutes: String(article.reading_minutes),
    coverImageUrl: article.cover_image_url ?? '',
    targetDiscoverHref: article.target_discover_href,
    targetDiscoverLabel: article.target_discover_label,
    recommendedBusinessType: article.recommended_business_type,
    keywordsCsv: article.keywords.join(', '),
    contentJson: hasRichContent ? (article.content_json ?? null) : null,
    contentHtml: resolvedHtml,
    sections: article.sections.map((sec, idx) => ({
      id: `sec-${idx}-${sec.heading.slice(0, 12)}`,
      heading: sec.heading,
      paragraphs: sec.paragraphs.length > 0 ? [...sec.paragraphs] : [''],
      checklist: [...(sec.checklist ?? sec.bullets ?? [])],
    })),
    faqs: article.faqs.map((f, idx) => ({
      id: `faq-${idx}-${f.question.slice(0, 12)}`,
      question: f.question,
      answer: f.answer,
    })),
    authorName: article.author_name ?? '',
    authorRole: article.author_role ?? '',
    authorOrgSlug: article.author_org_slug ?? '',
    authorBranchCode: article.author_branch_code ?? '',
    isPublished: article.is_published,
    notifyUsers: false,
  };
}

export function buildInitialPlansDraft(
  plans: PlatformPlanEntry[],
): Record<string, PlatformPlanDraft> {
  const init: Record<string, PlatformPlanDraft> = {};
  for (const p of plans) {
    init[p.code] = {
      name: p.name,
      description: p.description ?? '',
      price: String(Math.round(Number(p.price_amount))),
      maxBranches: p.max_branches !== null ? String(p.max_branches) : '',
      maxStaff: p.max_staff !== null ? String(p.max_staff) : '',
      unlimitedBranches: p.max_branches === null,
      unlimitedStaff: p.max_staff === null,
    };
  }
  return init;
}

export function formatRemainingCountdown(iso: string, nowMs = Date.now()): {
  label: string;
  expired: boolean;
  urgent: boolean;
} {
  const targetMs = Date.parse(iso);
  if (Number.isNaN(targetMs)) {
    return { label: 'Tanggal tidak valid', expired: true, urgent: false };
  }
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return { label: 'Kedaluwarsa', expired: true, urgent: false };
  }
  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days >= 1) {
    return {
      label: hours > 0 ? `Tersisa ${days}h ${hours}j` : `Tersisa ${days} hari`,
      expired: false,
      urgent: days <= 2,
    };
  }
  if (hours >= 1) {
    return {
      label: `Tersisa ${hours}j ${minutes}m`,
      expired: false,
      urgent: true,
    };
  }
  return {
    label: `Tersisa ${Math.max(1, minutes)}m`,
    expired: false,
    urgent: true,
  };
}

export function getTodayWibDateInput(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function moveArrayItem<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) return list;
  const copy = [...list];
  const [moved] = copy.splice(fromIndex, 1);
  if (moved !== undefined) {
    copy.splice(toIndex, 0, moved);
  }
  return copy;
}

function readBrowserCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const match = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

export async function downloadPlatformCsv(
  path: string,
  fallbackFilename: string,
): Promise<void> {
  const { NEXT_PUBLIC_API_BASE_URL } = getWebEnv();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const targetUrl = `${NEXT_PUBLIC_API_BASE_URL}${normalizedPath}`;
  const fetchCsv = () =>
    fetch(targetUrl, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'text/csv, application/json' },
    });

  let response = await fetchCsv();

  if (response.status === 401) {
    const csrfToken = readBrowserCookie('pc_csrf');
    let refreshed = false;
    try {
      const refreshHeaders: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      };
      if (csrfToken) {
        refreshHeaders['X-CSRF-Token'] = csrfToken;
      }
      const refreshRes = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: refreshHeaders,
        body: '{}',
      });
      refreshed = refreshRes.ok;
    } catch {
      refreshed = false;
    }
    if (refreshed) {
      response = await fetchCsv();
    }
  }

  if (!response.ok) {
    let message = 'Gagal mengunduh file CSV log audit.';
    try {
      const json = (await response.json()) as { error?: { message?: string } };
      if (json?.error?.message) message = json.error.message;
    } catch {
      // abaikan jika bukan JSON
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="?([^";\n]+)"?/i.exec(disposition);
  const filename = match?.[1] ?? fallbackFilename;

  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}
