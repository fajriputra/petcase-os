import type { ApiErrorEnvelope, ApiSuccessEnvelope } from '@petcare/types';
import { ApiClientError, refreshSession } from '@/lib/api-client';
import { getWebEnv } from '@/lib/env';
import type {
  CommunityNotificationItem,
  CommunityPostView,
  CommunityUploadedVideoResponse,
} from './community.types';

const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm']);
export const MAX_COMMUNITY_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_COMMUNITY_VIDEO_BYTES = 20 * 1024 * 1024;
export const MAX_COMMUNITY_VIDEO_DURATION_SECONDS = 30;

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('pc_csrf='));
  return match ? decodeURIComponent(match.slice('pc_csrf='.length)) : null;
}

/**
 * Validasi durasi berkas video di peramban via elemen `<video>` `loadedmetadata` sebelum diunggah.
 */
export function probeVideoDurationSeconds(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Validasi video hanya dapat dijalankan di peramban.'));
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Gagal membaca durasi video. Pastikan berkas MP4/WebM valid.'));
    }, 8000);

    video.onloadedmetadata = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      const duration = Number(video.duration);
      cleanup();
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error('Durasi video tidak dapat dibaca. Coba gunakan berkas MP4/WebM lain.'));
        return;
      }
      resolve(duration);
    };

    video.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      reject(new Error('Format video tidak didukung peramban. Gunakan MP4 atau WebM.'));
    };

    video.src = objectUrl;
  });
}

/**
 * Mengunggah raw binary video pendek (`<= 30 detik`, maks 20 MB) langsung ke
 * `POST /community/media/upload-video?duration_seconds=...` dengan cookie sesi & header `X-CSRF-Token`.
 */
export async function uploadCommunityVideoBinary(
  file: File,
  durationSeconds?: number,
): Promise<CommunityUploadedVideoResponse> {
  const mime = file.type.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!ALLOWED_VIDEO_MIMES.has(mime)) {
    throw new Error('Format video harus MP4 atau WebM.');
  }
  if (file.size > MAX_COMMUNITY_VIDEO_BYTES) {
    throw new Error('Ukuran video melebihi batas maksimum 20 MB.');
  }
  if (durationSeconds !== undefined && durationSeconds > MAX_COMMUNITY_VIDEO_DURATION_SECONDS) {
    throw new Error('Durasi video pendek maksimal 30 detik. Potong video terlebih dahulu.');
  }

  const { NEXT_PUBLIC_API_BASE_URL } = getWebEnv();
  const qs =
    durationSeconds !== undefined && Number.isFinite(durationSeconds)
      ? `?duration_seconds=${encodeURIComponent(durationSeconds.toFixed(2))}`
      : '';
  const url = `${NEXT_PUBLIC_API_BASE_URL}/community/media/upload-video${qs}`;

  const doFetch = async () => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': mime,
    };
    const csrf = readCsrfCookie();
    if (csrf) {
      headers['X-CSRF-Token'] = csrf;
    }
    return fetch(url, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: file,
    });
  };

  let response = await doFetch();
  if (response.status === 401 && (await refreshSession())) {
    response = await doFetch();
  }

  let json: ApiSuccessEnvelope<CommunityUploadedVideoResponse> | ApiErrorEnvelope;
  try {
    json = (await response.json()) as
      | ApiSuccessEnvelope<CommunityUploadedVideoResponse>
      | ApiErrorEnvelope;
  } catch {
    throw new ApiClientError(response.status, {
      code: 'INTERNAL_ERROR',
      sub_code: null,
      message: 'Server mengirim respons unggah video yang tidak dapat dibaca.',
      details: [],
      request_id: 'unknown',
    });
  }

  if (!response.ok || 'error' in json) {
    const errBody =
      'error' in json
        ? json.error
        : {
            code: 'INTERNAL_ERROR' as const,
            sub_code: null,
            message: 'Gagal mengunggah video pendek.',
            details: [],
            request_id: 'unknown',
          };
    throw new ApiClientError(response.status, errBody);
  }

  return json.data;
}

export function formatDurationSeconds(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const rounded = Math.max(1, Math.round(seconds));
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatRemainingPollTime(endsAtIso: string, isExpired: boolean): string {
  if (isExpired) return 'Polling telah berakhir';
  const diffMs = new Date(endsAtIso).getTime() - Date.now();
  if (diffMs <= 0) return 'Polling telah berakhir';
  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 60) return `Tersisa ${Math.max(1, totalMinutes)} menit`;
  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 24) return `Tersisa ${totalHours} jam`;
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `Tersisa ${days} hari ${remHours} jam` : `Tersisa ${days} hari`;
}

export function buildCommunityPostAbsoluteUrl(postId: string): string {
  if (typeof window !== 'undefined' && window.location.origin) {
    return `${window.location.origin}/community/post/${postId}`;
  }
  return `/community/post/${postId}`;
}

export function buildWhatsAppPostShareUrl(post: CommunityPostView): string {
  const url = buildCommunityPostAbsoluteUrl(post.id);
  const snippet = post.content.trim().slice(0, 120);
  const text = snippet
    ? `Lihat cerita ${post.author_name} (@${post.author_handle}) di Komunitas Pawsnora:\n"${snippet}${post.content.length > 120 ? '…' : ''}"\n${url}`
    : `Lihat postingan ${post.author_name} di Komunitas Pawsnora: ${url}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export interface RichTextToken {
  readonly kind: 'text' | 'hashtag' | 'mention';
  readonly raw: string;
  readonly value: string;
}

/**
 * Memecah teks postingan/komentar menjadi token teks biasa, `#hashtag`, dan `@mention` secara aman.
 */
export function tokenizeCommunityText(text: string): RichTextToken[] {
  if (!text) return [];
  const tokens: RichTextToken[] = [];
  const regex = /(^|[\s([{"'])(#[a-zA-Z0-9_]{2,40}|@[a-zA-Z0-9_]{3,24})/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const prefix = match[1] ?? '';
    const tokenText = match[2] ?? '';
    const matchStart = match.index + prefix.length;

    if (matchStart > lastIndex) {
      tokens.push({
        kind: 'text',
        raw: text.slice(lastIndex, matchStart),
        value: text.slice(lastIndex, matchStart),
      });
    }

    if (tokenText.startsWith('#')) {
      tokens.push({
        kind: 'hashtag',
        raw: tokenText,
        value: tokenText.slice(1).toLowerCase(),
      });
    } else if (tokenText.startsWith('@')) {
      tokens.push({
        kind: 'mention',
        raw: tokenText,
        value: tokenText.slice(1).toLowerCase(),
      });
    }

    lastIndex = matchStart + tokenText.length;
  }

  if (lastIndex < text.length) {
    tokens.push({
      kind: 'text',
      raw: text.slice(lastIndex),
      value: text.slice(lastIndex),
    });
  }

  return tokens;
}

/**
 * Membaca payload notifikasi komunitas secara defensif baik bila `unread_count` berada di
 * root, di dalam `data`, maupun ketika dibungkus oleh `ResponseEnvelopeInterceptor`.
 */
export function normalizeNotificationsEnvelope(raw: unknown): {
  items: CommunityNotificationItem[];
  unreadCount: number;
} {
  if (!raw || typeof raw !== 'object') {
    return { items: [], unreadCount: 0 };
  }
  const envelope = raw as Record<string, unknown>;
  let items: CommunityNotificationItem[] = [];
  let explicitUnread: number | null = null;

  if (typeof envelope['unread_count'] === 'number') {
    explicitUnread = envelope['unread_count'];
  }
  const metaField = envelope['meta'];
  if (metaField && typeof metaField === 'object' && typeof (metaField as Record<string, unknown>)['unread_count'] === 'number') {
    explicitUnread = (metaField as Record<string, unknown>)['unread_count'] as number;
  }

  const dataField = envelope['data'];
  if (Array.isArray(dataField)) {
    items = dataField as CommunityNotificationItem[];
  } else if (dataField && typeof dataField === 'object') {
    const inner = dataField as Record<string, unknown>;
    if (Array.isArray(inner['data'])) {
      items = inner['data'] as CommunityNotificationItem[];
    }
    if (typeof inner['unread_count'] === 'number') {
      explicitUnread = inner['unread_count'];
    }
  }

  const computedUnread = items.filter((item) => !item.is_read).length;
  return {
    items,
    unreadCount: explicitUnread !== null ? explicitUnread : computedUnread,
  };
}
