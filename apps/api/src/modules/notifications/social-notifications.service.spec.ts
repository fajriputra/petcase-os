import { HttpStatus } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import type { MailService } from '../../common/mail/mail.service';
import type { PrismaService } from '../../database/prisma.service';
import type { RedisService } from '../../queue/redis.service';
import type { RealtimeService } from '../realtime/realtime.service';
import type { AutoNotificationService } from './auto-notification.service';
import type { ExpoPushService } from './expo-push.service';
import { SocialNotificationsService } from './social-notifications.service';
import {
  buildDefaultNotificationTitle,
  normalizeIndonesiaCityForMatch,
  sanitizeNotificationTargetHref,
} from './social-notifications.utils';

function makeAuth(userId = '11111111-1111-4111-8111-111111111111'): AuthContext {
  return {
    userId,
    sessionId: 'sess-1',
    email: 'user@example.com',
    fullName: 'Budi Santoso',
    principalType: 'PORTAL_CUSTOMER',
    mfaVerified: false,
    transport: 'BEARER',
    allowedBranchIds: [],
    effectivePermissions: [],
  };
}

function makeDeps() {
  const queryGlobal = jest.fn();
  const tenantClient = { query: jest.fn() };
  const withTenantTransaction = jest.fn(
    async (_orgId: string, fn: (c: typeof tenantClient) => Promise<unknown>) => fn(tenantClient),
  );
  const prisma = {
    queryGlobal,
    withTenantTransaction,
  } as unknown as PrismaService;

  const publishPortalEvent = jest.fn();
  const publishBranchEvent = jest.fn();
  const realtime = {
    publishPortalEvent,
    publishBranchEvent,
  } as unknown as RealtimeService;

  const sendToUsers = jest.fn().mockResolvedValue({ attempted: 1, sent: 1, deactivated: 0 });
  const expoPush = { sendToUsers } as unknown as ExpoPushService;

  const redisSet = jest.fn().mockResolvedValue('OK');
  const redis = {
    cacheClient: { set: redisSet },
  } as unknown as RedisService;

  const enqueueInAppInTx = jest.fn().mockResolvedValue(true);
  const sendCustomerEmailBestEffort = jest.fn();
  const sendBusinessEmailBestEffort = jest.fn();
  const autoNotification = {
    enqueueInAppInTx,
    sendCustomerEmailBestEffort,
    sendBusinessEmailBestEffort,
  } as unknown as AutoNotificationService;

  const mail = {
    webBaseUrl: 'https://pawsnora.id',
  } as unknown as MailService;

  const service = new SocialNotificationsService(
    prisma,
    realtime,
    expoPush,
    redis,
    autoNotification,
    mail,
  );

  return {
    service,
    queryGlobal,
    tenantClient,
    withTenantTransaction,
    publishPortalEvent,
    publishBranchEvent,
    sendToUsers,
    redisSet,
    enqueueInAppInTx,
    sendCustomerEmailBestEffort,
    sendBusinessEmailBestEffort,
  };
}

describe('social-notifications.utils', () => {
  it('normalizes Indonesian city/regency administrative prefixes accurately', () => {
    expect(normalizeIndonesiaCityForMatch('Kota Bandung')).toBe('bandung');
    expect(normalizeIndonesiaCityForMatch('Kabupaten Bandung')).toBe('bandung');
    expect(normalizeIndonesiaCityForMatch('Kab. Sleman')).toBe('sleman');
    expect(normalizeIndonesiaCityForMatch('Kab Sleman')).toBe('sleman');
    expect(normalizeIndonesiaCityForMatch('Kota Adm. Jakarta Selatan')).toBe('jakarta selatan');
    expect(normalizeIndonesiaCityForMatch('Kota Administrasi   Jakarta   Barat ')).toBe(
      'jakarta barat',
    );
    expect(normalizeIndonesiaCityForMatch('Kota ')).toBeNull();
    expect(normalizeIndonesiaCityForMatch('   ')).toBeNull();
    expect(normalizeIndonesiaCityForMatch(null)).toBeNull();
  });

  it('sanitizes target_href to single-slash relative paths only', () => {
    expect(sanitizeNotificationTargetHref('/community/post/abc')).toBe('/community/post/abc');
    expect(sanitizeNotificationTargetHref('/guides/cara-merawat-kucing')).toBe(
      '/guides/cara-merawat-kucing',
    );
    expect(sanitizeNotificationTargetHref('//evil.com/phish')).toBeNull();
    expect(sanitizeNotificationTargetHref('https://evil.com/phish')).toBeNull();
    expect(sanitizeNotificationTargetHref('/bad\\path')).toBeNull();
    expect(sanitizeNotificationTargetHref('/bad\npath')).toBeNull();
    expect(sanitizeNotificationTargetHref('')).toBeNull();
  });

  it('builds Indonesian notification titles for social and editorial events', () => {
    expect(buildDefaultNotificationTitle('MENTION', 'Ayu')).toContain('Ayu');
    expect(buildDefaultNotificationTitle('LOST_PET_ALERT', 'Ayu')).toContain('Hewan Hilang');
    expect(buildDefaultNotificationTitle('ARTICLE_APPROVED', 'Admin')).toContain('disetujui');
    expect(buildDefaultNotificationTitle('ARTICLE_LIKE', 'Rina')).toContain('Rina');
  });
});

describe('SocialNotificationsService', () => {
  it('throws 422 when enabling lost_pet_alerts_enabled without a city', async () => {
    const { service, queryGlobal } = makeDeps();
    queryGlobal.mockResolvedValueOnce({ rows: [] }); // getPreferences returns default (city=null)

    await expect(
      service.updatePreferences(makeAuth(), { lost_pet_alerts_enabled: true }),
    ).rejects.toMatchObject({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
    });
  });

  it('upserts preferences with normalized lost_pet_city_norm', async () => {
    const { service, queryGlobal } = makeDeps();
    const now = new Date('2026-12-31T04:00:00.000Z');
    queryGlobal
      .mockResolvedValueOnce({ rows: [] }) // current preferences
      .mockResolvedValueOnce({
        rows: [
          {
            user_id: '11111111-1111-4111-8111-111111111111',
            in_app_mentions_replies: true,
            push_mentions_replies: true,
            in_app_reactions_follows: true,
            push_reactions_follows: false,
            in_app_following_posts: true,
            push_following_posts: true,
            in_app_articles: true,
            push_articles: true,
            email_article_moderation: true,
            lost_pet_alerts_enabled: true,
            lost_pet_push_enabled: true,
            lost_pet_city: 'Kota Adm. Jakarta Selatan',
            lost_pet_city_norm: 'jakarta selatan',
            push_transactional: true,
            updated_at: now,
          },
        ],
      });

    const updated = await service.updatePreferences(makeAuth(), {
      lost_pet_alerts_enabled: true,
      lost_pet_city: 'Kota Adm. Jakarta Selatan',
    });

    expect(updated.lost_pet_alerts_enabled).toBe(true);
    expect(updated.lost_pet_city).toBe('Kota Adm. Jakarta Selatan');
    expect(queryGlobal.mock.calls[1]?.[1]?.[13]).toBe('jakarta selatan');
  });

  it('markOneRead scopes strictly to recipient_user_id and throws 404 if not owned', async () => {
    const { service, queryGlobal } = makeDeps();
    queryGlobal.mockResolvedValueOnce({ rows: [] });

    await expect(
      service.markOneRead(makeAuth('u-owner'), 'notif-other'),
    ).rejects.toBeInstanceOf(DomainException);
    expect(queryGlobal.mock.calls[0]?.[1]).toEqual(['notif-other', 'u-owner']);
  });

  it('notifyUser skips self, blocked users, and disabled preferences; delivers SSE + push otherwise', async () => {
    const { service, queryGlobal, publishPortalEvent, sendToUsers } = makeDeps();

    // Self-skip
    expect(
      await service.notifyUser({
        recipientUserId: 'u-1',
        actorUserId: 'u-1',
        actorName: 'Budi',
        actorHandle: 'budi',
        type: 'REACTION',
      }),
    ).toBe(false);
    expect(queryGlobal).not.toHaveBeenCalled();

    // Blocked skip
    queryGlobal.mockResolvedValueOnce({ rows: [{ blocked: true }] });
    expect(
      await service.notifyUser({
        recipientUserId: 'u-2',
        actorUserId: 'u-1',
        actorName: 'Budi',
        actorHandle: 'budi',
        type: 'MENTION',
      }),
    ).toBe(false);
    expect(publishPortalEvent).not.toHaveBeenCalled();

    // Preference disabled skip (in_app_reactions_follows = false)
    queryGlobal
      .mockResolvedValueOnce({ rows: [{ blocked: false }] })
      .mockResolvedValueOnce({
        rows: [
          {
            user_id: 'u-2',
            in_app_mentions_replies: true,
            push_mentions_replies: true,
            in_app_reactions_follows: false,
            push_reactions_follows: false,
            in_app_following_posts: true,
            push_following_posts: true,
            in_app_articles: true,
            push_articles: true,
            email_article_moderation: true,
            lost_pet_alerts_enabled: false,
            lost_pet_push_enabled: true,
            lost_pet_city: null,
            lost_pet_city_norm: null,
            push_transactional: true,
            updated_at: new Date(),
          },
        ],
      });
    expect(
      await service.notifyUser({
        recipientUserId: 'u-2',
        actorUserId: 'u-1',
        actorName: 'Budi',
        actorHandle: 'budi',
        type: 'ARTICLE_LIKE',
        articleId: 'art-1',
        articleSlug: 'tips-kucing',
        targetHref: '/guides/tips-kucing',
      }),
    ).toBe(false);

    // Allowed delivery
    queryGlobal
      .mockResolvedValueOnce({ rows: [{ blocked: false }] })
      .mockResolvedValueOnce({ rows: [] }) // default prefs
      .mockResolvedValueOnce({ rows: [{ id: 'notif-1' }] });
    expect(
      await service.notifyUser({
        recipientUserId: 'u-2',
        actorUserId: 'u-1',
        actorName: 'Budi',
        actorHandle: 'budi',
        type: 'COMMENT',
        postId: 'post-1',
        targetHref: '/community/post/post-1',
        excerpt: 'Wah lucu sekali!',
      }),
    ).toBe(true);

    expect(publishPortalEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-2',
        eventType: 'social.notification.received',
        invalidateKeys: ['me-notifications', 'community-notifications'],
      }),
    );
    expect(sendToUsers).toHaveBeenCalledWith(
      expect.objectContaining({
        userIds: ['u-2'],
        category: 'mentions_replies',
      }),
    );
  });

  it('dispatchNewPostNotifications enforces Redis cooldown for normal posts, bypasses for HEWAN_HILANG, and deduplicates city alerts vs followers', async () => {
    // 1. Normal post when Redis cooldown is already active
    const deps1 = makeDeps();
    deps1.redisSet.mockResolvedValueOnce(null);
    const resCooldown = await deps1.service.dispatchNewPostNotifications({
      postId: 'post-normal',
      category: 'MOMEN_LUCU',
      content: 'Mochi tidur siang',
      cityLabel: 'Kota Bandung',
      authorUserId: 'u-author',
      authorIdentity: 'PERSONAL',
      authorName: 'Ayu',
      authorHandle: 'ayu',
      mentionedUserIds: [],
    });
    expect(resCooldown).toEqual({ followersNotified: 0, lostPetCityNotified: 0 });
    expect(deps1.queryGlobal).not.toHaveBeenCalled();

    // 2. HEWAN_HILANG bypasses cooldown & sends both NEW_POST (followers) and LOST_PET_ALERT (same-city non-followers)
    const deps2 = makeDeps();
    deps2.queryGlobal
      .mockResolvedValueOnce({ rows: [{ user_id: 'u-follower-1' }] }) // followers
      .mockResolvedValueOnce({ rows: [] }) // insert NEW_POST
      .mockResolvedValueOnce({ rows: [{ user_id: 'u-city-1' }, { user_id: 'u-city-2' }] }) // opt-in city users
      .mockResolvedValueOnce({ rows: [] }); // insert LOST_PET_ALERT

    const resLost = await deps2.service.dispatchNewPostNotifications({
      postId: 'post-lost',
      category: 'HEWAN_HILANG',
      content: 'Kucing oren hilang di sekitar Dago',
      cityLabel: 'Kota Bandung',
      authorUserId: 'u-author',
      authorIdentity: 'PERSONAL',
      authorName: 'Ayu',
      authorHandle: 'ayu',
      mentionedUserIds: ['u-mentioned'],
    });

    expect(resLost).toEqual({ followersNotified: 1, lostPetCityNotified: 2 });
    // Redis cooldown MUST be bypassed for HEWAN_HILANG
    expect(deps2.redisSet).not.toHaveBeenCalled();
    // City query excludes author, mentioned user, AND already-notified follower!
    expect(deps2.queryGlobal.mock.calls[2]?.[1]?.[0]).toBe('bandung');
    expect(deps2.queryGlobal.mock.calls[2]?.[1]?.[1]).toEqual(
      expect.arrayContaining(['u-author', 'u-mentioned', 'u-follower-1']),
    );
    // SSE + Push fired for both categories
    expect(deps2.sendToUsers).toHaveBeenCalledWith(
      expect.objectContaining({
        userIds: ['u-follower-1'],
        category: 'following_posts',
      }),
    );
    expect(deps2.sendToUsers).toHaveBeenCalledWith(
      expect.objectContaining({
        userIds: ['u-city-1', 'u-city-2'],
        category: 'lost_pet',
        title: '🚨 Hewan Hilang di Kota Bandung',
      }),
    );
  });

  it('notifyArticleModerationResult sends in-app + email + branch staff notification for BUSINESS articles', async () => {
    const {
      service,
      queryGlobal,
      tenantClient,
      enqueueInAppInTx,
      sendBusinessEmailBestEffort,
      publishBranchEvent,
      publishPortalEvent,
    } = makeDeps();

    // notifyUser (bypassPreferenceCheck: true): block check -> insert notification
    queryGlobal
      .mockResolvedValueOnce({ rows: [{ blocked: false }] })
      .mockResolvedValueOnce({ rows: [{ id: 'notif-mod-1' }] })
      // email lookup
      .mockResolvedValueOnce({
        rows: [
          {
            email: 'drh.nadia@klinik.id',
            full_name: 'Drh. Nadia',
            email_article_moderation: true,
          },
        ],
      });

    // notifyBranchStaff staff query inside tenant tx
    tenantClient.query.mockResolvedValueOnce({
      rows: [{ user_id: 'staff-1' }, { user_id: 'staff-2' }],
    });

    await service.notifyArticleModerationResult({
      articleId: 'art-1',
      slug: 'vaksin-kucing-lengkap',
      title: 'Panduan Vaksin Kucing Lengkap',
      decision: 'APPROVE',
      authorUserId: 'u-author',
      authorType: 'BUSINESS',
      authorOrgId: 'org-1',
      authorOrgSlug: 'klinik-sehat',
      authorBranchId: 'br-1',
      actorUserId: 'u-admin',
    });

    expect(publishPortalEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-author',
        eventType: 'social.notification.received',
      }),
    );
    expect(sendBusinessEmailBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'drh.nadia@klinik.id',
        actionUrl: 'https://pawsnora.id/guides/vaksin-kucing-lengkap',
      }),
    );
    expect(enqueueInAppInTx).toHaveBeenCalledTimes(2);
    expect(publishBranchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        branchId: 'br-1',
        eventType: 'community.branch.activity',
        invalidateKeys: ['notifications'],
      }),
    );
  });

  it('dispatchPublishedArticleNotifications respects notifyUsers for PLATFORM and deduplicates via ON CONFLICT DO NOTHING', async () => {
    const { service, queryGlobal, publishPortalEvent, sendToUsers } = makeDeps();

    // PLATFORM with notifyUsers = false does nothing
    expect(
      await service.dispatchPublishedArticleNotifications({
        articleId: 'art-p1',
        slug: 'panduan-pawsnora',
        title: 'Panduan Resmi',
        summary: 'Ringkasan',
        authorUserId: 'u-admin',
        authorName: 'Tim Editorial Pawsnora',
        authorHandle: 'pawsnora',
        authorType: 'PLATFORM',
        notifyUsers: false,
      }),
    ).toBe(0);
    expect(queryGlobal).not.toHaveBeenCalled();

    // PLATFORM with notifyUsers = true notifies active verified users
    queryGlobal
      .mockResolvedValueOnce({ rows: [{ user_id: 'u-a' }, { user_id: 'u-b' }] })
      .mockResolvedValueOnce({ rows: [{ recipient_user_id: 'u-a' }] }); // u-b skipped by ON CONFLICT DO NOTHING

    const sentCount = await service.dispatchPublishedArticleNotifications({
      articleId: 'art-p2',
      slug: 'panduan-pawsnora-2',
      title: 'Panduan Vaksinasi 2026',
      summary: 'Ringkasan lengkap vaksinasi',
      authorUserId: 'u-admin',
      authorName: 'Tim Editorial Pawsnora',
      authorHandle: 'pawsnora',
      authorType: 'PLATFORM',
      notifyUsers: true,
    });

    expect(sentCount).toBe(1);
    expect(publishPortalEvent).toHaveBeenCalledTimes(1);
    expect(publishPortalEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-a',
        title: 'Artikel Pilihan Pawsnora',
      }),
    );
    expect(sendToUsers).toHaveBeenCalledWith(
      expect.objectContaining({
        userIds: ['u-a'],
        category: 'articles',
      }),
    );
  });
});
