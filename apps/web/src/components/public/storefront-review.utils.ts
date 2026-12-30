import type { BranchReviewItem } from './public.types';

export type ReviewFilterKey = 'all' | 'verified' | 'star_5' | 'star_4' | 'replied';

export interface ReviewFilterOption {
  readonly id: ReviewFilterKey;
  readonly label: string;
}

export const REVIEW_FILTER_OPTIONS: readonly ReviewFilterOption[] = [
  { id: 'all', label: 'Semua' },
  { id: 'verified', label: 'Terverifikasi' },
  { id: 'star_5', label: '5 ★' },
  { id: 'star_4', label: '4 ★' },
  { id: 'replied', label: 'Ada Balasan Cabang' },
];

export const REVIEW_STAR_LABELS: Readonly<Record<number, string>> = {
  1: 'Sangat Kurang',
  2: 'Kurang',
  3: 'Cukup Baik',
  4: 'Memuaskan',
  5: 'Sangat Memuaskan',
};

export const REVIEW_QUICK_PRAISE_TAGS: readonly string[] = [
  'Pelayanan Ramah',
  'Klinik Bersih',
  'Dokter Komunikatif',
  'Pengiriman Cepat',
  'Anabul Nyaman',
  'Harga Transparan',
];

const VERIFIED_SOURCES = new Set([
  'ONLINE_ORDER',
  'ONLINE_BOOKING',
  'CLINIC_VISIT',
  'POS_SALE',
  'GOOGLE_REVIEWS',
]);

export function isVerifiedReview(rev: BranchReviewItem): boolean {
  return VERIFIED_SOURCES.has(rev.verified_source_type);
}

export interface RatingHistogramRow {
  star: number;
  count: number;
  percent: number;
}

/** Hitung distribusi histogram rating dari 5 bintang turun ke 1 bintang secara bersih. */
export function computeRatingHistogram(
  reviews: readonly BranchReviewItem[],
): RatingHistogramRow[] {
  const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const rev of reviews) {
    const rounded = Math.min(5, Math.max(1, Math.round(rev.rating)));
    counts[rounded] = (counts[rounded] ?? 0) + 1;
  }
  const total = reviews.length;
  return [5, 4, 3, 2, 1].map((star) => {
    const count = counts[star] ?? 0;
    return {
      star,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
    };
  });
}

/** Saring daftar ulasan berdasarkan pil filter aktif. */
export function filterReviewsByChip(
  reviews: readonly BranchReviewItem[],
  filter: ReviewFilterKey,
): BranchReviewItem[] {
  switch (filter) {
    case 'verified':
      return reviews.filter(isVerifiedReview);
    case 'star_5':
      return reviews.filter((r) => Math.round(r.rating) === 5);
    case 'star_4':
      return reviews.filter((r) => Math.round(r.rating) === 4);
    case 'replied':
      return reviews.filter((r) => Boolean(r.reply_text && r.reply_text.trim()));
    case 'all':
    default:
      return [...reviews];
  }
}

const AVATAR_STYLES = [
  { bgClass: 'bg-forest-100', textClass: 'text-forest-800', ringClass: 'ring-forest-200' },
  { bgClass: 'bg-amber-100', textClass: 'text-amber-800', ringClass: 'ring-amber-200' },
  { bgClass: 'bg-emerald-100', textClass: 'text-emerald-800', ringClass: 'ring-emerald-200' },
  { bgClass: 'bg-rose-100', textClass: 'text-rose-800', ringClass: 'ring-rose-200' },
  { bgClass: 'bg-teal-100', textClass: 'text-teal-800', ringClass: 'ring-teal-200' },
] as const;

export function getReviewerAvatarStyle(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_STYLES.length;
  }
  return AVATAR_STYLES[Math.abs(hash) % AVATAR_STYLES.length]!;
}

/** Tambah atau hapus tag pujian cepat secara rapi pada kolom komentar ulasan. */
export function togglePraiseTagInComment(comment: string, tag: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?:^|,\\s*|\\.\\s*)${escaped}(?=$|,|\\.)`, 'i');
  if (pattern.test(comment)) {
    return comment
      .replace(pattern, '')
      .replace(/^\s*[,.\s]+/, '')
      .replace(/[,.\s]+$/, '')
      .replace(/,\s*,/g, ',')
      .trim();
  }
  const trimmed = comment.trim();
  if (!trimmed) return tag;
  const separator = /[.!?,]$/.test(trimmed) ? ' ' : ', ';
  return `${trimmed}${separator}${tag}`;
}
