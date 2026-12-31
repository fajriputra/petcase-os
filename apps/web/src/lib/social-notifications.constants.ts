import type {
  SocialNotificationItem,
  SocialNotificationTone,
  SocialNotificationType,
  SocialNotificationTypeMeta,
  UserSocialNotificationPreferences,
} from './social-notifications.types';

export const SOCIAL_NOTIFICATION_TYPES: readonly SocialNotificationType[] = [
  'MENTION',
  'REPLY',
  'COMMENT',
  'REACTION',
  'FOLLOW',
  'REPOST',
  'VET_ANSWER',
  'NEW_POST',
  'LOST_PET_ALERT',
  'NEW_ARTICLE',
  'ARTICLE_APPROVED',
  'ARTICLE_REJECTED',
  'ARTICLE_PENDING_REVIEW',
  'ARTICLE_LIKE',
] as const;

export const SOCIAL_NOTIFICATION_META: Readonly<
  Record<SocialNotificationType, SocialNotificationTypeMeta>
> = {
  MENTION: {
    type: 'MENTION',
    actionLabel: 'menyebut Anda',
    badgeLabel: 'Sebutan',
    icon: 'at_sign',
    tone: 'forest',
  },
  REPLY: {
    type: 'REPLY',
    actionLabel: 'membalas komentar Anda',
    badgeLabel: 'Balasan',
    icon: 'message_circle',
    tone: 'clay',
  },
  COMMENT: {
    type: 'COMMENT',
    actionLabel: 'mengomentari postingan Anda',
    badgeLabel: 'Komentar',
    icon: 'message_circle',
    tone: 'clay',
  },
  REACTION: {
    type: 'REACTION',
    actionLabel: 'memberikan reaksi pada postingan Anda',
    badgeLabel: 'Reaksi',
    icon: 'sparkles',
    tone: 'amber',
  },
  FOLLOW: {
    type: 'FOLLOW',
    actionLabel: 'mulai mengikuti Anda',
    badgeLabel: 'Pengikut Baru',
    icon: 'user_plus',
    tone: 'sky',
  },
  REPOST: {
    type: 'REPOST',
    actionLabel: 'membagikan ulang postingan Anda',
    badgeLabel: 'Bagikan Ulang',
    icon: 'repeat',
    tone: 'teal',
  },
  VET_ANSWER: {
    type: 'VET_ANSWER',
    actionLabel: 'memberikan jawaban dokter pada postingan Anda',
    badgeLabel: 'Jawaban Dokter',
    icon: 'stethoscope',
    tone: 'forest',
  },
  NEW_POST: {
    type: 'NEW_POST',
    actionLabel: 'menerbitkan postingan baru di komunitas',
    badgeLabel: 'Postingan Baru',
    icon: 'sparkles',
    tone: 'forest',
  },
  LOST_PET_ALERT: {
    type: 'LOST_PET_ALERT',
    actionLabel: 'melaporkan hewan hilang di kota Anda',
    badgeLabel: 'Hewan Hilang',
    icon: 'alert_triangle',
    tone: 'danger',
  },
  NEW_ARTICLE: {
    type: 'NEW_ARTICLE',
    actionLabel: 'menerbitkan artikel panduan baru',
    badgeLabel: 'Artikel Baru',
    icon: 'book_open',
    tone: 'forest',
  },
  ARTICLE_APPROVED: {
    type: 'ARTICLE_APPROVED',
    actionLabel: 'menyetujui dan menayangkan artikel Anda',
    badgeLabel: 'Artikel Disetujui',
    icon: 'check_circle',
    tone: 'ok',
  },
  ARTICLE_REJECTED: {
    type: 'ARTICLE_REJECTED',
    actionLabel: 'meminta revisi pada artikel Anda',
    badgeLabel: 'Perlu Revisi',
    icon: 'file_edit',
    tone: 'warn',
  },
  ARTICLE_PENDING_REVIEW: {
    type: 'ARTICLE_PENDING_REVIEW',
    actionLabel: 'mengajukan artikel baru untuk moderasi',
    badgeLabel: 'Menunggu Moderasi',
    icon: 'clock',
    tone: 'warn',
  },
  ARTICLE_LIKE: {
    type: 'ARTICLE_LIKE',
    actionLabel: 'menyukai artikel panduan Anda',
    badgeLabel: 'Suka Artikel',
    icon: 'heart',
    tone: 'rose',
  },
};

export const SOCIAL_NOTIFICATION_LABELS: Readonly<Record<SocialNotificationType, string>> =
  Object.fromEntries(
    SOCIAL_NOTIFICATION_TYPES.map((type) => [type, SOCIAL_NOTIFICATION_META[type].actionLabel]),
  ) as Record<SocialNotificationType, string>;

const FALLBACK_NOTIFICATION_META: SocialNotificationTypeMeta = {
  type: 'COMMENT',
  actionLabel: 'berinteraksi dengan Anda',
  badgeLabel: 'Notifikasi',
  icon: 'message_circle',
  tone: 'forest',
};

export function getSocialNotificationMeta(type: string | null | undefined): SocialNotificationTypeMeta {
  if (!type) return FALLBACK_NOTIFICATION_META;
  const key = type.trim().toUpperCase() as SocialNotificationType;
  return SOCIAL_NOTIFICATION_META[key] ?? FALLBACK_NOTIFICATION_META;
}

export const SOCIAL_NOTIFICATION_TONE_CLASSES: Readonly<
  Record<
    SocialNotificationTone,
    { readonly iconBg: string; readonly iconText: string; readonly dot: string }
  >
> = {
  forest: {
    iconBg: 'bg-forest-50 ring-forest-200/80',
    iconText: 'text-forest-700',
    dot: 'bg-forest-600',
  },
  danger: {
    iconBg: 'bg-danger-50 ring-danger-500/25',
    iconText: 'text-danger-600',
    dot: 'bg-danger-600',
  },
  ok: {
    iconBg: 'bg-ok-50 ring-ok-600/20',
    iconText: 'text-ok-600',
    dot: 'bg-ok-600',
  },
  warn: {
    iconBg: 'bg-warn-50 ring-warn-600/25',
    iconText: 'text-warn-600',
    dot: 'bg-warn-600',
  },
  sky: {
    iconBg: 'bg-sky-50 ring-sky-200',
    iconText: 'text-sky-700',
    dot: 'bg-sky-600',
  },
  teal: {
    iconBg: 'bg-teal-50 ring-teal-200',
    iconText: 'text-teal-700',
    dot: 'bg-teal-600',
  },
  rose: {
    iconBg: 'bg-rose-50 ring-rose-200',
    iconText: 'text-rose-600',
    dot: 'bg-rose-600',
  },
  amber: {
    iconBg: 'bg-amber-50 ring-amber-200',
    iconText: 'text-amber-600',
    dot: 'bg-amber-600',
  },
  clay: {
    iconBg: 'bg-clay-50 ring-orange-200',
    iconText: 'text-clay-600',
    dot: 'bg-clay-600',
  },
};

export const DEFAULT_SOCIAL_NOTIFICATION_PREFERENCES: UserSocialNotificationPreferences = {
  in_app_mentions_replies: true,
  push_mentions_replies: true,
  in_app_reactions_follows: true,
  push_reactions_follows: false,
  in_app_following_posts: true,
  push_following_posts: false,
  in_app_articles: true,
  push_articles: false,
  email_article_moderation: true,
  lost_pet_alerts_enabled: false,
  lost_pet_push_enabled: false,
  lost_pet_city: null,
  push_transactional: true,
};

export const POPULAR_LOST_PET_CITIES: readonly string[] = [
  'Jakarta Selatan',
  'Jakarta Pusat',
  'Jakarta Barat',
  'Jakarta Timur',
  'Jakarta Utara',
  'Bandung',
  'Surabaya',
  'Tangerang Selatan',
  'Bekasi',
  'Depok',
  'Bogor',
  'Yogyakarta',
  'Semarang',
  'Denpasar',
  'Medan',
  'Makassar',
];

const WHITESPACE_OR_BACKSLASH_RE = /[\s\\]/;

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Validasi ketat agar tautan notifikasi hanya berupa path relatif internal yang aman
 * (diawali satu `/`, bukan `//`, bukan `/\`, bukan `javascript:`, bukan URL eksternal).
 */
export function isSafeRelativeNotificationHref(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return false;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return false;
  if (WHITESPACE_OR_BACKSLASH_RE.test(trimmed) || hasControlCharacter(trimmed)) return false;

  try {
    const sentinelOrigin = 'https://pawsnora.local';
    const parsed = new URL(trimmed, sentinelOrigin);
    if (parsed.origin !== sentinelOrigin || parsed.protocol !== 'https:') {
      return false;
    }
    return parsed.pathname.startsWith('/');
  } catch {
    return false;
  }
}

/**
 * Menentukan tujuan navigasi notifikasi yang aman secara berjenjang:
 * `target_href` (relatif aman) → `article_slug` → `post_id` → `actor_handle_snapshot` → `/community`.
 */
export function resolveNotificationHref(
  item: Pick<
    SocialNotificationItem,
    'target_href' | 'article_slug' | 'post_id' | 'actor_handle_snapshot'
  >,
): string {
  if (isSafeRelativeNotificationHref(item.target_href)) {
    return item.target_href!.trim();
  }

  const slug = item.article_slug?.trim();
  if (slug) {
    return `/guides/${encodeURIComponent(slug)}`;
  }

  const postId = item.post_id?.trim();
  if (postId) {
    return `/community/post/${encodeURIComponent(postId)}`;
  }

  const handle = item.actor_handle_snapshot?.trim().replace(/^@+/, '');
  if (handle) {
    return `/community/u/${encodeURIComponent(handle)}`;
  }

  return '/community';
}
