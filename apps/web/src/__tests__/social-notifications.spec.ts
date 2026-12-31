import { describe, expect, it } from 'vitest';
import { COMMUNITY_NOTIFICATION_LABELS } from '@/components/community/community.constants';
import { normalizeSocialNotificationsEnvelope } from '@/hooks/use-social-notifications';
import {
  getSocialNotificationMeta,
  isSafeRelativeNotificationHref,
  resolveNotificationHref,
  SOCIAL_NOTIFICATION_LABELS,
  SOCIAL_NOTIFICATION_META,
  SOCIAL_NOTIFICATION_TYPES,
} from '@/lib/social-notifications.constants';
import type { SocialNotificationType } from '@/lib/social-notifications.types';

const ALL_14_NOTIFICATION_TYPES: readonly SocialNotificationType[] = [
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
];

describe('social-notifications constants & metadata', () => {
  it('mencakup seluruh 14 tipe SocialNotificationType dengan label Bahasa Indonesia tanpa underscore mentah', () => {
    expect(SOCIAL_NOTIFICATION_TYPES).toHaveLength(14);
    expect([...SOCIAL_NOTIFICATION_TYPES].sort()).toEqual([...ALL_14_NOTIFICATION_TYPES].sort());

    for (const type of ALL_14_NOTIFICATION_TYPES) {
      const meta = SOCIAL_NOTIFICATION_META[type];
      expect(meta).toBeDefined();
      expect(meta.type).toBe(type);
      expect(meta.actionLabel.trim().length).toBeGreaterThan(5);
      expect(meta.badgeLabel.trim().length).toBeGreaterThan(2);
      expect(meta.actionLabel).not.toContain('_');
      expect(meta.badgeLabel).not.toContain('_');
      expect(SOCIAL_NOTIFICATION_LABELS[type]).toBe(meta.actionLabel);
      expect(COMMUNITY_NOTIFICATION_LABELS[type]).toBe(meta.actionLabel);
      expect(getSocialNotificationMeta(type)).toEqual(meta);
    }
  });

  it('mengembalikan fallback aman Bahasa Indonesia untuk tipe tidak dikenal', () => {
    const fallback = getSocialNotificationMeta('UNKNOWN_FUTURE_EVENT');
    expect(fallback.actionLabel).toBe('berinteraksi dengan Anda');
    expect(fallback.badgeLabel).not.toContain('_');
  });
});

describe('resolveNotificationHref & keamanan URL relatif', () => {
  it('menolak skema berbahaya (XSS) dan open redirect protokol/host eksternal', () => {
    const dangerousUrls = [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(document.cookie)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      '//evil.com/phishing',
      '///evil.com/phishing',
      '/\\evil.com/phishing',
      'https://evil.com/redirect',
      'http://evil.com/redirect',
      '  javascript:alert(1)',
      '/community\njavascript:alert(1)',
      '/community/post/123?next=foo bar',
      '',
      null,
      undefined,
    ];

    for (const url of dangerousUrls) {
      expect(isSafeRelativeNotificationHref(url)).toBe(false);
    }
  });

  it('menerima target_href relatif internal yang aman termasuk query dan hash', () => {
    expect(isSafeRelativeNotificationHref('/guides/jadwal-vaksin-kucing')).toBe(true);
    expect(
      isSafeRelativeNotificationHref('/platform/cms/articles?moderation_status=PENDING_REVIEW'),
    ).toBe(true);
    expect(isSafeRelativeNotificationHref('/community/post/post-1#comment-2')).toBe(true);
  });

  it('memakai target_href jika valid dan aman', () => {
    const href = resolveNotificationHref({
      target_href: '/platform/cms/articles?moderation_status=PENDING_REVIEW',
      article_slug: 'panduan-kucing',
      post_id: 'post-99',
      actor_handle_snapshot: 'drh_rina',
    });

    expect(href).toBe('/platform/cms/articles?moderation_status=PENDING_REVIEW');
  });

  it('mengabaikan target_href berbahaya dan jatuh ke fallback article_slug -> post_id -> profil', () => {
    expect(
      resolveNotificationHref({
        target_href: 'javascript:alert(1)',
        article_slug: 'panduan-vaksin-anjing',
        post_id: 'post-10',
        actor_handle_snapshot: 'klinik_utama',
      }),
    ).toBe('/guides/panduan-vaksin-anjing');

    expect(
      resolveNotificationHref({
        target_href: '//evil.com/steal',
        article_slug: null,
        post_id: 'post-abc-123',
        actor_handle_snapshot: 'budi_paw',
      }),
    ).toBe('/community/post/post-abc-123');

    expect(
      resolveNotificationHref({
        target_href: 'https://evil.com',
        article_slug: null,
        post_id: null,
        actor_handle_snapshot: '@drh_sinta',
      }),
    ).toBe('/community/u/drh_sinta');

    expect(
      resolveNotificationHref({
        target_href: '/\\evil.com',
        article_slug: null,
        post_id: null,
        actor_handle_snapshot: '',
      }),
    ).toBe('/community');
  });
});

describe('normalizeSocialNotificationsEnvelope', () => {
  it('membaca daftar notifikasi dan meta.unread_count dari envelope API kanonis', () => {
    const normalized = normalizeSocialNotificationsEnvelope({
      data: [
        {
          id: 'n-1',
          actor_name_snapshot: 'drh. Rina',
          actor_handle_snapshot: 'drh_rina',
          type: 'LOST_PET_ALERT',
          title: 'Hewan Hilang di Jakarta Selatan',
          post_id: 'post-1',
          comment_id: null,
          article_id: null,
          article_slug: null,
          target_href: '/community/post/post-1',
          excerpt: 'Kucing oranye hilang di Kemang.',
          is_read: false,
          created_at: '2026-12-31T01:00:00.000Z',
        },
      ],
      meta: {
        page: 1,
        page_size: 25,
        total: 12,
        total_pages: 1,
        has_next: false,
        has_prev: false,
        unread_count: 5,
      },
    });

    expect(normalized.items).toHaveLength(1);
    expect(normalized.unreadCount).toBe(5);
    expect(normalized.total).toBe(12);
    expect(normalized.pageSize).toBe(25);
  });
});
