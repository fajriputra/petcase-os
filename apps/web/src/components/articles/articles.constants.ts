import { legacySectionsToHtml } from '@/components/rich-text/rich-text.utils';
import type { BadgeTone } from '@/components/ui/panel';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { resolveApiMediaUrl } from '@/lib/media-url';
import type {
  BusinessArticleFormState,
  BusinessArticleItem,
  BusinessArticleModerationStatus,
  BusinessArticleSpeciesTag,
} from './articles.types';

export const BUSINESS_ARTICLE_CATEGORY_OPTIONS = [
  { value: 'Kesehatan & Vaksin', label: 'Kesehatan & Vaksin' },
  { value: 'Darurat IGD', label: 'Darurat IGD' },
  { value: 'Penyakit & Medis', label: 'Penyakit & Medis' },
  { value: 'Nutrisi', label: 'Nutrisi' },
  { value: 'Grooming', label: 'Grooming' },
  { value: 'Pet Hotel', label: 'Pet Hotel' },
  { value: 'Tips Harian', label: 'Tips Harian' },
  { value: 'Cerita & Pengalaman', label: 'Cerita & Pengalaman' },
  { value: 'Review & Rekomendasi', label: 'Review & Rekomendasi' },
] as const;

export const BUSINESS_ARTICLE_SPECIES_OPTIONS: ReadonlyArray<{
  value: BusinessArticleSpeciesTag;
  label: string;
}> = [
  { value: 'ALL', label: 'Semua Hewan' },
  { value: 'CAT', label: 'Kucing' },
  { value: 'DOG', label: 'Anjing' },
  { value: 'BIRD', label: 'Burung' },
  { value: 'RABBIT', label: 'Kelinci' },
  { value: 'EXOTIC', label: 'Eksotis' },
] as const;

export const BUSINESS_ARTICLE_SPECIES_LABELS: Readonly<
  Record<BusinessArticleSpeciesTag, string>
> = {
  ALL: 'Semua Hewan',
  CAT: 'Kucing',
  DOG: 'Anjing',
  BIRD: 'Burung',
  RABBIT: 'Kelinci',
  EXOTIC: 'Eksotis',
};

export const BUSINESS_ARTICLE_MODERATION_META: Readonly<
  Record<BusinessArticleModerationStatus, { label: string; tone: BadgeTone }>
> = {
  PUBLISHED: { label: 'Terbit', tone: 'ok' },
  PENDING_REVIEW: { label: 'Menunggu Moderasi', tone: 'warn' },
  DRAFT: { label: 'Draf', tone: 'neutral' },
  REJECTED: { label: 'Perlu Revisi', tone: 'danger' },
};

export const BUSINESS_ARTICLE_MODERATION_FILTERS: ReadonlyArray<{
  value: 'all' | BusinessArticleModerationStatus;
  label: string;
}> = [
  { value: 'all', label: 'Semua' },
  { value: 'PUBLISHED', label: 'Terbit' },
  { value: 'PENDING_REVIEW', label: 'Menunggu Moderasi' },
  { value: 'DRAFT', label: 'Draf' },
  { value: 'REJECTED', label: 'Perlu Revisi' },
] as const;

const ROLE_LABELS_ID: Readonly<Record<string, string>> = {
  VETERINARIAN: 'Dokter Hewan',
  ORG_OWNER: 'Pemilik Bisnis',
  BRANCH_MANAGER: 'Manajer Cabang',
  PHARMACIST: 'Apoteker Veteriner',
  VET_NURSE: 'Paramedis Veteriner',
  GROOMER: 'Groomer Profesional',
  RECEPTIONIST: 'Layanan Pelanggan',
  INVENTORY_MANAGER: 'Manajer Inventaris',
  CASHIER: 'Kasir',
};

const ROLE_PRIORITY: Readonly<Record<string, number>> = {
  VETERINARIAN: 1,
  ORG_OWNER: 2,
  BRANCH_MANAGER: 3,
  PHARMACIST: 4,
  VET_NURSE: 5,
  GROOMER: 6,
};

const VALID_SPECIES_SET: ReadonlySet<string> = new Set([
  'ALL',
  'CAT',
  'DOG',
  'BIRD',
  'RABBIT',
  'EXOTIC',
]);

const SAFE_COVER_URL_RE = /^(\/(?![/\\])[^\s\\]*|https:\/\/[^\s\\]+)$/i;

export function normalizeBusinessSpeciesTag(
  raw: string | null | undefined,
): BusinessArticleSpeciesTag {
  const upper = (raw ?? 'ALL').trim().toUpperCase();
  return VALID_SPECIES_SET.has(upper) ? (upper as BusinessArticleSpeciesTag) : 'ALL';
}

export function normalizeBusinessModerationStatus(
  raw: string | null | undefined,
  isPublished?: boolean,
): BusinessArticleModerationStatus {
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

export function resolveBusinessCoverPreviewUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed || !SAFE_COVER_URL_RE.test(trimmed)) return null;
  if (trimmed.startsWith('/api/')) {
    return resolveApiMediaUrl(trimmed);
  }
  return trimmed;
}

export function resolveAuthorRoleLabel(org: MyOrganizationSummary): string {
  if (!org.roles || org.roles.length === 0) {
    return 'Praktisi Mitra Pawsnora';
  }
  const sorted = [...org.roles].sort(
    (a, b) => (ROLE_PRIORITY[a.role_code] ?? 10) - (ROLE_PRIORITY[b.role_code] ?? 10),
  );
  const top = sorted[0];
  if (!top) return 'Praktisi Mitra Pawsnora';
  return ROLE_LABELS_ID[top.role_code] ?? top.role_name ?? 'Praktisi Mitra Pawsnora';
}

export function createEmptyBusinessArticleForm(
  defaultBranchId = '',
): BusinessArticleFormState {
  return {
    id: null,
    slug: '',
    title: '',
    summary: '',
    category: 'Kesehatan & Vaksin',
    speciesTag: 'ALL',
    coverImageUrl: '',
    branchId: defaultBranchId,
    contentJson: null,
    contentHtml: '',
    keywordsCsv: '',
    faqs: [],
  };
}

export function businessArticleToFormState(
  article: BusinessArticleItem,
): BusinessArticleFormState {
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
    speciesTag: normalizeBusinessSpeciesTag(article.species_tag),
    coverImageUrl: article.cover_image_url ?? '',
    branchId: article.author_branch_id ?? '',
    contentJson: hasRichContent ? (article.content_json ?? null) : null,
    contentHtml: resolvedHtml,
    keywordsCsv: article.keywords.join(', '),
    faqs: article.faqs.map((f, idx) => ({
      id: `bfaq-${idx}-${f.question.slice(0, 12)}`,
      question: f.question,
      answer: f.answer,
    })),
  };
}
