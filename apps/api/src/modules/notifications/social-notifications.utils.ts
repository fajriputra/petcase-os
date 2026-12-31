import type { SocialNotificationType } from './social-notifications.types';

const CITY_ADMIN_PREFIX_REGEX =
  /^(?:kota\s+administrasi|kota\s+adm\.?|kabupaten|kab\.?|kota)(?:\s+|$)/i;

/**
 * Menormalkan nama kota/kabupaten Indonesia agar pencocokan Lost Pet Same-City Alert
 * konsisten (mis. "Kota Bandung", "Kabupaten Bandung", "Kab. Bandung" -> "bandung";
 * "Kota Adm. Jakarta Selatan" -> "jakarta selatan").
 */
export function normalizeIndonesiaCityForMatch(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  let cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) {
    return null;
  }
  while (CITY_ADMIN_PREFIX_REGEX.test(cleaned)) {
    cleaned = cleaned.replace(CITY_ADMIN_PREFIX_REGEX, '').trim();
  }
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Memastikan `target_href` notifikasi hanya berupa path relatif internal yang diawali
 * tepat satu `/` (menolak URL eksternal, protocol-relative `//`, backslash, atau kontrol).
 */
export function sanitizeNotificationTargetHref(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300) {
    return null;
  }
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return null;
  }
  if (trimmed.includes('\\') || /[\r\n\0]/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Menghasilkan judul notifikasi ringkas berbahasa Indonesia berdasarkan tipe & nama pelaku.
 */
export function buildDefaultNotificationTitle(
  type: SocialNotificationType,
  actorName: string,
): string {
  const actor = actorName?.trim() || 'Pengguna Pawsnora';
  switch (type) {
    case 'MENTION':
      return `${actor} menyebut Anda`;
    case 'REPLY':
      return `${actor} membalas komentar Anda`;
    case 'COMMENT':
      return `${actor} mengomentari postingan Anda`;
    case 'REACTION':
      return `${actor} bereaksi pada postingan Anda`;
    case 'FOLLOW':
      return `${actor} mulai mengikuti Anda`;
    case 'REPOST':
      return `${actor} membagikan ulang postingan Anda`;
    case 'VET_ANSWER':
      return `${actor} memberikan jawaban dokter`;
    case 'NEW_POST':
      return `Postingan baru dari ${actor}`;
    case 'LOST_PET_ALERT':
      return '🚨 Peringatan Hewan Hilang';
    case 'NEW_ARTICLE':
      return `Artikel baru dari ${actor}`;
    case 'ARTICLE_APPROVED':
      return 'Artikel Anda disetujui & tayang';
    case 'ARTICLE_REJECTED':
      return 'Artikel Anda perlu perbaikan';
    case 'ARTICLE_PENDING_REVIEW':
      return 'Artikel baru menunggu moderasi';
    case 'ARTICLE_LIKE':
      return `${actor} menyukai artikel Anda`;
  }
}
