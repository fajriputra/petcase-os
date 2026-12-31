import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  parsePaginationQuery,
} from '../../common/http/pagination.util';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../queue/redis.service';
import { RealtimeService } from '../realtime/realtime.service';
import { AutoNotificationService } from './auto-notification.service';
import { ExpoPushService, type ExpoPushCategory } from './expo-push.service';
import type {
  DispatchNewPostNotificationsParams,
  DispatchPublishedArticleNotificationsParams,
  NotifyArticleModerationResultParams,
  NotifyArticleSubmittedParams,
  NotifyBranchStaffParams,
  NotifyUserParams,
  SocialNotificationType,
  SocialNotificationView,
  UpdateUserSocialNotificationPreferencesInput,
  UserSocialNotificationPreferencesView,
} from './social-notifications.types';
import {
  buildDefaultNotificationTitle,
  normalizeIndonesiaCityForMatch,
  sanitizeNotificationTargetHref,
} from './social-notifications.utils';

const NEW_POST_COOLDOWN_SECONDS = 1800;

interface SocialNotificationDbRow {
  id: string;
  actor_name_snapshot: string;
  actor_handle_snapshot: string;
  type: SocialNotificationType;
  title: string | null;
  post_id: string | null;
  comment_id: string | null;
  article_id: string | null;
  article_slug: string | null;
  target_href: string | null;
  excerpt: string | null;
  metadata_json: unknown;
  is_read: boolean;
  created_at: Date;
}

interface UserSocialNotificationPreferencesDbRow {
  user_id: string;
  in_app_mentions_replies: boolean;
  push_mentions_replies: boolean;
  in_app_reactions_follows: boolean;
  push_reactions_follows: boolean;
  in_app_following_posts: boolean;
  push_following_posts: boolean;
  in_app_articles: boolean;
  push_articles: boolean;
  email_article_moderation: boolean;
  lost_pet_alerts_enabled: boolean;
  lost_pet_push_enabled: boolean;
  lost_pet_city: string | null;
  lost_pet_city_norm: string | null;
  push_transactional: boolean;
  updated_at: Date;
}

const DEFAULT_PREFERENCES: UserSocialNotificationPreferencesView = {
  in_app_mentions_replies: true,
  push_mentions_replies: true,
  in_app_reactions_follows: true,
  push_reactions_follows: false,
  in_app_following_posts: true,
  push_following_posts: true,
  in_app_articles: true,
  push_articles: true,
  email_article_moderation: true,
  lost_pet_alerts_enabled: false,
  lost_pet_push_enabled: true,
  lost_pet_city: null,
  push_transactional: true,
  updated_at: null,
};

function resolvePushCategory(type: SocialNotificationType): ExpoPushCategory {
  switch (type) {
    case 'MENTION':
    case 'REPLY':
    case 'COMMENT':
    case 'VET_ANSWER':
      return 'mentions_replies';
    case 'REACTION':
    case 'FOLLOW':
    case 'REPOST':
    case 'ARTICLE_LIKE':
      return 'reactions_follows';
    case 'NEW_POST':
      return 'following_posts';
    case 'LOST_PET_ALERT':
      return 'lost_pet';
    case 'NEW_ARTICLE':
    case 'ARTICLE_APPROVED':
    case 'ARTICLE_REJECTED':
    case 'ARTICLE_PENDING_REVIEW':
      return 'articles';
  }
}

function resolveInAppPreferenceColumn(
  type: SocialNotificationType,
): { column: keyof UserSocialNotificationPreferencesView; defaultEnabled: boolean } | null {
  switch (type) {
    case 'MENTION':
    case 'REPLY':
    case 'COMMENT':
    case 'VET_ANSWER':
      return { column: 'in_app_mentions_replies', defaultEnabled: true };
    case 'REACTION':
    case 'FOLLOW':
    case 'REPOST':
    case 'ARTICLE_LIKE':
      return { column: 'in_app_reactions_follows', defaultEnabled: true };
    case 'NEW_POST':
      return { column: 'in_app_following_posts', defaultEnabled: true };
    case 'LOST_PET_ALERT':
      return { column: 'lost_pet_alerts_enabled', defaultEnabled: false };
    case 'NEW_ARTICLE':
      return { column: 'in_app_articles', defaultEnabled: true };
    case 'ARTICLE_APPROVED':
    case 'ARTICLE_REJECTED':
    case 'ARTICLE_PENDING_REVIEW':
      return null;
  }
}

function toMetadataObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

@Injectable()
export class SocialNotificationsService {
  private readonly logger = new Logger(SocialNotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly expoPush: ExpoPushService,
    private readonly redis: RedisService,
    private readonly autoNotification: AutoNotificationService,
    private readonly mail: MailService,
  ) {}

  private mapNotificationRow(row: SocialNotificationDbRow): SocialNotificationView {
    return {
      id: row.id,
      actor_name_snapshot: row.actor_name_snapshot,
      actor_handle_snapshot: row.actor_handle_snapshot,
      type: row.type,
      title: row.title,
      post_id: row.post_id,
      comment_id: row.comment_id,
      article_id: row.article_id,
      article_slug: row.article_slug,
      target_href: row.target_href,
      excerpt: row.excerpt,
      metadata_json: toMetadataObject(row.metadata_json),
      is_read: Boolean(row.is_read),
      created_at:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    };
  }

  private mapPreferenceRow(
    row: UserSocialNotificationPreferencesDbRow | undefined,
  ): UserSocialNotificationPreferencesView {
    if (!row) {
      return { ...DEFAULT_PREFERENCES };
    }
    return {
      in_app_mentions_replies: Boolean(row.in_app_mentions_replies),
      push_mentions_replies: Boolean(row.push_mentions_replies),
      in_app_reactions_follows: Boolean(row.in_app_reactions_follows),
      push_reactions_follows: Boolean(row.push_reactions_follows),
      in_app_following_posts: Boolean(row.in_app_following_posts),
      push_following_posts: Boolean(row.push_following_posts),
      in_app_articles: Boolean(row.in_app_articles),
      push_articles: Boolean(row.push_articles),
      email_article_moderation: Boolean(row.email_article_moderation),
      lost_pet_alerts_enabled: Boolean(row.lost_pet_alerts_enabled),
      lost_pet_push_enabled: Boolean(row.lost_pet_push_enabled),
      lost_pet_city: row.lost_pet_city ?? null,
      push_transactional: Boolean(row.push_transactional),
      updated_at:
        row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
    };
  }

  // ==================== USER INBOX & PREFERENCES ====================

  async listMyNotifications(
    auth: AuthContext,
    query: { page?: string; page_size?: string; unread_only?: string } = {},
  ) {
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 15,
      maxPageSize: 50,
    });
    const unreadOnly = query.unread_only === 'true' || query.unread_only === '1';

    const [countRes, unreadRes] = await Promise.all([
      this.prisma.queryGlobal<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM community_notifications
         WHERE recipient_user_id = $1::uuid
           AND ($2::boolean = false OR is_read = false)`,
        [auth.userId, unreadOnly],
      ),
      this.prisma.queryGlobal<{ unread: number }>(
        `SELECT COUNT(*)::int AS unread
         FROM community_notifications
         WHERE recipient_user_id = $1::uuid
           AND is_read = false`,
        [auth.userId],
      ),
    ]);

    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
    const safePage = Math.min(pag.page, totalPages);

    const rowsRes = await this.prisma.queryGlobal<SocialNotificationDbRow>(
      `SELECT id, actor_name_snapshot, actor_handle_snapshot, type, title,
              post_id, comment_id, article_id, article_slug, target_href,
              excerpt, metadata_json, is_read, created_at
       FROM community_notifications
       WHERE recipient_user_id = $1::uuid
         AND ($2::boolean = false OR is_read = false)
       ORDER BY created_at DESC
       LIMIT $3 OFFSET $4`,
      [auth.userId, unreadOnly, pag.pageSize, (safePage - 1) * pag.pageSize],
    );

    const paged = envelopedPaginated(
      rowsRes.rows.map((r) => this.mapNotificationRow(r)),
      safePage,
      pag.pageSize,
      total,
    );

    return {
      data: paged.data,
      meta: {
        ...paged.meta,
        unread_count: Number(unreadRes.rows[0]?.unread ?? 0),
      },
    };
  }

  async markOneRead(auth: AuthContext, id: string) {
    const res = await this.prisma.queryGlobal<{ id: string; is_read: boolean }>(
      `UPDATE community_notifications
       SET is_read = true
       WHERE id = $1::uuid AND recipient_user_id = $2::uuid
       RETURNING id, is_read`,
      [id, auth.userId],
    );
    const row = res.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Notifikasi tidak ditemukan.',
      });
    }
    return {
      id: row.id,
      is_read: true,
    };
  }

  async markAllRead(auth: AuthContext) {
    const res = await this.prisma.queryGlobal(
      `UPDATE community_notifications
       SET is_read = true
       WHERE recipient_user_id = $1::uuid AND is_read = false`,
      [auth.userId],
    );
    return {
      marked_read: true,
      updated_count: res.rowCount ?? 0,
    };
  }

  async getPreferences(auth: AuthContext): Promise<UserSocialNotificationPreferencesView> {
    const res = await this.prisma.queryGlobal<UserSocialNotificationPreferencesDbRow>(
      `SELECT user_id, in_app_mentions_replies, push_mentions_replies,
              in_app_reactions_follows, push_reactions_follows,
              in_app_following_posts, push_following_posts,
              in_app_articles, push_articles, email_article_moderation,
              lost_pet_alerts_enabled, lost_pet_push_enabled,
              lost_pet_city, lost_pet_city_norm, push_transactional, updated_at
       FROM user_social_notification_preferences
       WHERE user_id = $1::uuid
       LIMIT 1`,
      [auth.userId],
    );
    return this.mapPreferenceRow(res.rows[0]);
  }

  async updatePreferences(
    auth: AuthContext,
    dto: UpdateUserSocialNotificationPreferencesInput,
  ): Promise<UserSocialNotificationPreferencesView> {
    const current = await this.getPreferences(auth);

    const nextInAppMentions = dto.in_app_mentions_replies ?? current.in_app_mentions_replies;
    const nextPushMentions = dto.push_mentions_replies ?? current.push_mentions_replies;
    const nextInAppReactions = dto.in_app_reactions_follows ?? current.in_app_reactions_follows;
    const nextPushReactions = dto.push_reactions_follows ?? current.push_reactions_follows;
    const nextInAppFollowing = dto.in_app_following_posts ?? current.in_app_following_posts;
    const nextPushFollowing = dto.push_following_posts ?? current.push_following_posts;
    const nextInAppArticles = dto.in_app_articles ?? current.in_app_articles;
    const nextPushArticles = dto.push_articles ?? current.push_articles;
    const nextEmailArticleMod = dto.email_article_moderation ?? current.email_article_moderation;
    const nextLostPetEnabled = dto.lost_pet_alerts_enabled ?? current.lost_pet_alerts_enabled;
    const nextLostPetPush = dto.lost_pet_push_enabled ?? current.lost_pet_push_enabled;
    const nextPushTransactional = dto.push_transactional ?? current.push_transactional;

    const rawCity =
      dto.lost_pet_city !== undefined ? dto.lost_pet_city?.trim() || null : current.lost_pet_city;
    const normalizedCity = normalizeIndonesiaCityForMatch(rawCity);

    if (nextLostPetEnabled && !normalizedCity) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message:
          'Silakan pilih kota terlebih dahulu sebelum mengaktifkan peringatan Hewan Hilang di sekitar Anda.',
      });
    }

    const res = await this.prisma.queryGlobal<UserSocialNotificationPreferencesDbRow>(
      `INSERT INTO user_social_notification_preferences (
         user_id,
         in_app_mentions_replies, push_mentions_replies,
         in_app_reactions_follows, push_reactions_follows,
         in_app_following_posts, push_following_posts,
         in_app_articles, push_articles, email_article_moderation,
         lost_pet_alerts_enabled, lost_pet_push_enabled,
         lost_pet_city, lost_pet_city_norm, push_transactional,
         updated_at
       )
       VALUES (
         $1::uuid,
         $2, $3,
         $4, $5,
         $6, $7,
         $8, $9, $10,
         $11, $12,
         $13, $14, $15,
         NOW()
       )
       ON CONFLICT (user_id) DO UPDATE SET
         in_app_mentions_replies = EXCLUDED.in_app_mentions_replies,
         push_mentions_replies = EXCLUDED.push_mentions_replies,
         in_app_reactions_follows = EXCLUDED.in_app_reactions_follows,
         push_reactions_follows = EXCLUDED.push_reactions_follows,
         in_app_following_posts = EXCLUDED.in_app_following_posts,
         push_following_posts = EXCLUDED.push_following_posts,
         in_app_articles = EXCLUDED.in_app_articles,
         push_articles = EXCLUDED.push_articles,
         email_article_moderation = EXCLUDED.email_article_moderation,
         lost_pet_alerts_enabled = EXCLUDED.lost_pet_alerts_enabled,
         lost_pet_push_enabled = EXCLUDED.lost_pet_push_enabled,
         lost_pet_city = EXCLUDED.lost_pet_city,
         lost_pet_city_norm = EXCLUDED.lost_pet_city_norm,
         push_transactional = EXCLUDED.push_transactional,
         updated_at = NOW()
       RETURNING user_id, in_app_mentions_replies, push_mentions_replies,
                 in_app_reactions_follows, push_reactions_follows,
                 in_app_following_posts, push_following_posts,
                 in_app_articles, push_articles, email_article_moderation,
                 lost_pet_alerts_enabled, lost_pet_push_enabled,
                 lost_pet_city, lost_pet_city_norm, push_transactional, updated_at`,
      [
        auth.userId,
        nextInAppMentions,
        nextPushMentions,
        nextInAppReactions,
        nextPushReactions,
        nextInAppFollowing,
        nextPushFollowing,
        nextInAppArticles,
        nextPushArticles,
        nextEmailArticleMod,
        nextLostPetEnabled,
        nextLostPetPush,
        rawCity,
        normalizedCity,
        nextPushTransactional,
      ],
    );

    return this.mapPreferenceRow(res.rows[0]);
  }

  // ==================== DISPATCHERS ====================

  async notifyUser(params: NotifyUserParams): Promise<boolean> {
    if (!params.recipientUserId) return false;
    if (params.actorUserId && params.recipientUserId === params.actorUserId) {
      return false;
    }

    try {
      if (params.actorUserId) {
        const blockRes = await this.prisma.queryGlobal<{ blocked: boolean }>(
          `SELECT EXISTS(
             SELECT 1 FROM community_blocks
             WHERE (blocker_user_id = $1::uuid AND blocked_user_id = $2::uuid)
                OR (blocker_user_id = $2::uuid AND blocked_user_id = $1::uuid)
           ) AS blocked`,
          [params.recipientUserId, params.actorUserId],
        );
        if (blockRes.rows[0]?.blocked) {
          return false;
        }
      }

      if (!params.bypassPreferenceCheck) {
        const prefRule = resolveInAppPreferenceColumn(params.type);
        if (prefRule) {
          const prefRes = await this.prisma.queryGlobal<UserSocialNotificationPreferencesDbRow>(
            `SELECT user_id, in_app_mentions_replies, push_mentions_replies,
                    in_app_reactions_follows, push_reactions_follows,
                    in_app_following_posts, push_following_posts,
                    in_app_articles, push_articles, email_article_moderation,
                    lost_pet_alerts_enabled, lost_pet_push_enabled,
                    lost_pet_city, lost_pet_city_norm, push_transactional, updated_at
             FROM user_social_notification_preferences
             WHERE user_id = $1::uuid
             LIMIT 1`,
            [params.recipientUserId],
          );
          const pref = this.mapPreferenceRow(prefRes.rows[0]);
          const allowed = pref[prefRule.column];
          if (allowed === false) {
            return false;
          }
        }
      }

      const actorName = params.actorName.trim() || 'Pengguna Pawsnora';
      const actorHandle = params.actorHandle.trim() || 'pawsnora';
      const title = (
        params.title?.trim() || buildDefaultNotificationTitle(params.type, actorName)
      ).slice(0, 140);
      const excerpt = params.excerpt?.trim().slice(0, 220) || null;
      const targetHref = sanitizeNotificationTargetHref(params.targetHref);
      const metadata = params.metadata ?? {};

      const ins = await this.prisma.queryGlobal<{ id: string }>(
        `INSERT INTO community_notifications (
           id, recipient_user_id, actor_user_id, actor_name_snapshot, actor_handle_snapshot,
           type, title, post_id, comment_id, article_id, article_slug, target_href,
           excerpt, metadata_json, is_read, created_at
         )
         VALUES (
           gen_random_uuid(), $1::uuid, $2::uuid, $3, $4,
           $5, $6, $7::uuid, $8::uuid, $9::uuid, $10, $11,
           $12, $13::jsonb, false, NOW()
         )
         ON CONFLICT DO NOTHING
         RETURNING id`,
        [
          params.recipientUserId,
          params.actorUserId ?? null,
          actorName,
          actorHandle,
          params.type,
          title,
          params.postId ?? null,
          params.commentId ?? null,
          params.articleId ?? null,
          params.articleSlug ?? null,
          targetHref,
          excerpt,
          JSON.stringify(metadata),
        ],
      );

      if (!ins.rows[0]) {
        return false;
      }

      this.realtime.publishPortalEvent({
        userId: params.recipientUserId,
        eventType: 'social.notification.received',
        title,
        message: excerpt ?? title,
        toastTone: params.type === 'LOST_PET_ALERT' ? 'danger' : 'info',
        invalidateKeys: ['me-notifications', 'community-notifications'],
      });

      void this.expoPush
        .sendToUsers({
          userIds: [params.recipientUserId],
          title,
          body: excerpt ?? title,
          category: resolvePushCategory(params.type),
          data: {
            type: params.type,
            ...(params.postId ? { post_id: params.postId } : {}),
            ...(params.commentId ? { comment_id: params.commentId } : {}),
            ...(params.articleSlug ? { article_slug: params.articleSlug } : {}),
            ...(targetHref ? { target_href: targetHref } : {}),
          },
        })
        .catch(() => undefined);

      return true;
    } catch (err) {
      this.logger.warn(
        {
          err: err instanceof Error ? err.message : String(err),
          type: params.type,
          recipientUserId: params.recipientUserId,
        },
        'Gagal mengirim notifikasi pengguna (fail-open)',
      );
      return false;
    }
  }

  async notifyBranchStaff(params: NotifyBranchStaffParams): Promise<number> {
    if (!params.organizationId) return 0;

    try {
      const notifiedCount = await this.prisma.withTenantTransaction(
        params.organizationId,
        async (client) => {
          const staffRes = await client.query<{ user_id: string }>(
            `SELECT DISTINCT m.user_id
             FROM memberships m
             JOIN users u ON u.id = m.user_id AND u.is_active = true
             WHERE m.organization_id = $1::uuid
               AND m.status = 'ACTIVE'::"MembershipStatus"
               AND ($3::uuid IS NULL OR m.user_id <> $3::uuid)
               AND (
                 m.branch_scope_mode = 'ALL_BRANCHES'::"BranchScopeMode"
                 OR $2::uuid IS NULL
                 OR EXISTS (
                   SELECT 1
                   FROM membership_branches mb
                   WHERE mb.organization_id = m.organization_id
                     AND mb.membership_id = m.id
                     AND mb.branch_id = $2::uuid
                 )
               )
               AND (
                 EXISTS (
                   SELECT 1
                   FROM membership_roles mr
                   JOIN roles r ON r.id = mr.role_id AND r.organization_id = mr.organization_id
                   WHERE mr.organization_id = m.organization_id
                     AND mr.membership_id = m.id
                     AND r.code IN ('ORG_OWNER', 'BRANCH_MANAGER')
                     AND (mr.branch_id IS NULL OR ($2::uuid IS NOT NULL AND mr.branch_id = $2::uuid))
                 )
                 OR EXISTS (
                   SELECT 1
                   FROM membership_roles mr
                   JOIN role_permissions rp
                     ON rp.role_id = mr.role_id AND rp.organization_id = mr.organization_id
                   JOIN permissions p ON p.id = rp.permission_id
                   WHERE mr.organization_id = m.organization_id
                     AND mr.membership_id = m.id
                     AND p.code IN ('community.post.as_business', 'content.article.write')
                     AND (mr.branch_id IS NULL OR ($2::uuid IS NOT NULL AND mr.branch_id = $2::uuid))
                 )
               )
             LIMIT 25`,
            [params.organizationId, params.branchId ?? null, params.actorUserId ?? null],
          );

          let inserted = 0;
          for (const row of staffRes.rows) {
            const perStaffKey = params.idempotencyKey
              ? `${params.idempotencyKey.slice(0, 80)}:${row.user_id}`
              : undefined;
            const ok = await this.autoNotification.enqueueInAppInTx(client, {
              organizationId: params.organizationId,
              recipientUserId: row.user_id,
              subject: params.subject,
              body: params.body,
              idempotencyKey: perStaffKey,
            });
            if (ok) {
              inserted += 1;
            }
          }
          return inserted;
        },
      );

      this.realtime.publishBranchEvent({
        organizationId: params.organizationId,
        branchId: params.branchId ?? undefined,
        eventType: 'community.branch.activity',
        title: params.eventTitle ?? params.subject,
        message: params.eventMessage ?? params.body,
        toastTone: 'info',
        invalidateKeys: ['notifications'],
      });

      return notifiedCount;
    } catch (err) {
      this.logger.warn(
        {
          err: err instanceof Error ? err.message : String(err),
          organizationId: params.organizationId,
          branchId: params.branchId ?? null,
        },
        'Gagal mengirim notifikasi staf cabang (fail-open)',
      );
      return 0;
    }
  }

  async dispatchNewPostNotifications(
    params: DispatchNewPostNotificationsParams,
  ): Promise<{ followersNotified: number; lostPetCityNotified: number }> {
    let followersNotified = 0;
    let lostPetCityNotified = 0;

    try {
      const isLostPet = params.category === 'HEWAN_HILANG';
      const targetHref = sanitizeNotificationTargetHref(`/community/post/${params.postId}`);
      const excerpt = (params.content || '').trim().slice(0, 180) || 'Membuat postingan baru';
      const excludeSet = new Set<string>([
        params.authorUserId,
        ...params.mentionedUserIds.filter(Boolean),
      ]);

      // (a) Followers fan-out (NEW_POST) dengan cooldown Redis 30 menit (bypass saat HEWAN_HILANG)
      let allowFollowerFanout = true;
      if (!isLostPet) {
        const cooldownKey = `notif:cooldown:new_post:${
          params.authorIdentity === 'BUSINESS' && params.authorBranchId
            ? `branch:${params.authorBranchId}`
            : `user:${params.authorUserId}`
        }`;
        try {
          const acquired = await this.redis.cacheClient.set(
            cooldownKey,
            '1',
            'EX',
            NEW_POST_COOLDOWN_SECONDS,
            'NX',
          );
          if (acquired !== 'OK') {
            allowFollowerFanout = false;
          }
        } catch {
          // Fail-open jika Redis sementara tidak terjangkau
        }
      }

      if (allowFollowerFanout) {
        const isBusinessAuthor =
          params.authorIdentity === 'BUSINESS' && Boolean(params.authorBranchId);
        const targetId = isBusinessAuthor ? params.authorBranchId! : params.authorUserId;
        const followTargetClause = isBusinessAuthor
          ? 'f.target_branch_id = $1::uuid'
          : 'f.target_user_id = $1::uuid';

        const followerRes = await this.prisma.queryGlobal<{ user_id: string }>(
          `SELECT f.follower_user_id AS user_id
           FROM community_follows f
           JOIN users u ON u.id = f.follower_user_id AND u.is_active = true
           LEFT JOIN user_social_notification_preferences p
             ON p.user_id = f.follower_user_id
           WHERE ${followTargetClause}
             AND NOT (f.follower_user_id = ANY($2::uuid[]))
             AND COALESCE(p.in_app_following_posts, true) = true
             AND NOT EXISTS (
               SELECT 1 FROM community_blocks b
               WHERE (b.blocker_user_id = f.follower_user_id AND b.blocked_user_id = $3::uuid)
                  OR (b.blocker_user_id = $3::uuid AND b.blocked_user_id = f.follower_user_id)
             )
           LIMIT 500`,
          [targetId, [...excludeSet], params.authorUserId],
        );

        const followerIds = followerRes.rows.map((r) => r.user_id);
        if (followerIds.length > 0) {
          const newPostTitle = buildDefaultNotificationTitle('NEW_POST', params.authorName);
          await this.prisma.queryGlobal(
            `INSERT INTO community_notifications (
               id, recipient_user_id, actor_user_id, actor_name_snapshot, actor_handle_snapshot,
               type, title, post_id, target_href, excerpt, metadata_json, is_read, created_at
             )
             SELECT
               gen_random_uuid(), recipient_id, $2::uuid, $3, $4,
               'NEW_POST', $5, $6::uuid, $7, $8, $9::jsonb, false, NOW()
             FROM UNNEST($1::uuid[]) AS recipient_id`,
            [
              followerIds,
              params.authorUserId,
              params.authorName,
              params.authorHandle,
              newPostTitle,
              params.postId,
              targetHref,
              excerpt,
              JSON.stringify({ category: params.category }),
            ],
          );

          followersNotified = followerIds.length;
          for (const uid of followerIds) {
            excludeSet.add(uid);
            this.realtime.publishPortalEvent({
              userId: uid,
              eventType: 'social.notification.received',
              title: newPostTitle,
              message: excerpt,
              toastTone: 'info',
              invalidateKeys: ['me-notifications', 'community-notifications'],
            });
          }

          void this.expoPush
            .sendToUsers({
              userIds: followerIds,
              title: newPostTitle,
              body: excerpt,
              category: 'following_posts',
              data: {
                type: 'NEW_POST',
                post_id: params.postId,
                ...(targetHref ? { target_href: targetHref } : {}),
              },
            })
            .catch(() => undefined);
        }
      }

      // (b) Same-City Opt-In Lost Pet Alert (LOST_PET_ALERT)
      if (isLostPet) {
        const cityNorm = normalizeIndonesiaCityForMatch(params.cityLabel);
        if (cityNorm) {
          const displayCity = params.cityLabel!.trim();
          const cityUsersRes = await this.prisma.queryGlobal<{ user_id: string }>(
            `SELECT p.user_id
             FROM user_social_notification_preferences p
             JOIN users u ON u.id = p.user_id AND u.is_active = true
             WHERE p.lost_pet_alerts_enabled = true
               AND p.lost_pet_city_norm = $1
               AND NOT (p.user_id = ANY($2::uuid[]))
               AND NOT EXISTS (
                 SELECT 1 FROM community_blocks b
                 WHERE (b.blocker_user_id = p.user_id AND b.blocked_user_id = $3::uuid)
                    OR (b.blocker_user_id = $3::uuid AND b.blocked_user_id = p.user_id)
               )
             LIMIT 1000`,
            [cityNorm, [...excludeSet], params.authorUserId],
          );

          const cityUserIds = cityUsersRes.rows.map((r) => r.user_id);
          if (cityUserIds.length > 0) {
            const alertTitle = `🚨 Hewan Hilang di ${displayCity}`.slice(0, 140);
            await this.prisma.queryGlobal(
              `INSERT INTO community_notifications (
                 id, recipient_user_id, actor_user_id, actor_name_snapshot, actor_handle_snapshot,
                 type, title, post_id, target_href, excerpt, metadata_json, is_read, created_at
               )
               SELECT
                 gen_random_uuid(), recipient_id, $2::uuid, $3, $4,
                 'LOST_PET_ALERT', $5, $6::uuid, $7, $8, $9::jsonb, false, NOW()
               FROM UNNEST($1::uuid[]) AS recipient_id`,
              [
                cityUserIds,
                params.authorUserId,
                params.authorName,
                params.authorHandle,
                alertTitle,
                params.postId,
                targetHref,
                excerpt,
                JSON.stringify({ category: 'HEWAN_HILANG', city_label: displayCity }),
              ],
            );

            lostPetCityNotified = cityUserIds.length;
            for (const uid of cityUserIds) {
              this.realtime.publishPortalEvent({
                userId: uid,
                eventType: 'social.notification.received',
                title: alertTitle,
                message: excerpt,
                toastTone: 'danger',
                invalidateKeys: ['me-notifications', 'community-notifications'],
              });
            }

            void this.expoPush
              .sendToUsers({
                userIds: cityUserIds,
                title: alertTitle,
                body: excerpt,
                category: 'lost_pet',
                data: {
                  type: 'LOST_PET_ALERT',
                  post_id: params.postId,
                  city: displayCity,
                  ...(targetHref ? { target_href: targetHref } : {}),
                },
              })
              .catch(() => undefined);
          }
        }
      }
    } catch (err) {
      this.logger.warn(
        {
          err: err instanceof Error ? err.message : String(err),
          postId: params.postId,
          category: params.category,
        },
        'Gagal menyebarkan notifikasi postingan baru (fail-open)',
      );
    }

    return { followersNotified, lostPetCityNotified };
  }

  async notifyArticleSubmittedForModeration(params: NotifyArticleSubmittedParams): Promise<number> {
    try {
      const adminsRes = await this.prisma.queryGlobal<{ id: string }>(
        `SELECT id
         FROM users
         WHERE principal_type = 'PLATFORM_ADMIN'::"PrincipalType"
           AND is_active = true
           AND id <> $1::uuid
         LIMIT 50`,
        [params.authorUserId],
      );

      let notified = 0;
      for (const admin of adminsRes.rows) {
        const sent = await this.notifyUser({
          recipientUserId: admin.id,
          actorUserId: params.authorUserId,
          actorName: params.authorName,
          actorHandle: params.authorHandle || 'penulis',
          type: 'ARTICLE_PENDING_REVIEW',
          title: 'Artikel baru menunggu moderasi',
          articleId: params.articleId,
          articleSlug: params.slug,
          targetHref: '/platform/cms/articles',
          excerpt: `${params.authorName} mengajukan artikel "${params.title}" untuk ditinjau.`,
          metadata: { author_type: params.authorType },
          bypassPreferenceCheck: true,
        });
        if (sent) notified += 1;
      }
      return notified;
    } catch (err) {
      this.logger.warn(
        {
          err: err instanceof Error ? err.message : String(err),
          articleId: params.articleId,
        },
        'Gagal memberi notifikasi moderasi artikel ke Platform Admin (fail-open)',
      );
      return 0;
    }
  }

  async notifyArticleModerationResult(params: NotifyArticleModerationResultParams): Promise<void> {
    try {
      const isApproved = params.decision === 'APPROVE';
      const type: SocialNotificationType = isApproved ? 'ARTICLE_APPROVED' : 'ARTICLE_REJECTED';
      const targetHref = isApproved
        ? `/guides/${params.slug}`
        : params.authorType === 'BUSINESS' && params.authorOrgSlug
          ? `/org/${params.authorOrgSlug}/articles`
          : '/portal?tab=articles';
      const title = isApproved
        ? 'Artikel Anda disetujui & tayang'
        : 'Artikel Anda perlu perbaikan';
      const note = params.moderationNote?.trim() || null;
      const excerpt = isApproved
        ? `Artikel "${params.title}" telah disetujui dan kini tayang di Panduan Pawsnora.`
        : `Artikel "${params.title}" ditolak moderator${note ? `: ${note}` : '. Silakan perbarui sesuai catatan moderasi.'}`;

      await this.notifyUser({
        recipientUserId: params.authorUserId,
        actorUserId: params.actorUserId,
        actorName: 'Tim Moderasi Pawsnora',
        actorHandle: 'pawsnora',
        type,
        title,
        articleId: params.articleId,
        articleSlug: params.slug,
        targetHref,
        excerpt,
        metadata: {
          decision: params.decision,
          moderation_note: note,
        },
        bypassPreferenceCheck: true,
      });

      // Kirim email transaksional moderasi artikel bila preferensi email aktif
      const userRes = await this.prisma.queryGlobal<{
        email: string | null;
        full_name: string | null;
        email_article_moderation: boolean;
      }>(
        `SELECT u.email, u.full_name,
                COALESCE(p.email_article_moderation, true) AS email_article_moderation
         FROM users u
         LEFT JOIN user_social_notification_preferences p ON p.user_id = u.id
         WHERE u.id = $1::uuid AND u.is_active = true
         LIMIT 1`,
        [params.authorUserId],
      );
      const authorUser = userRes.rows[0];
      if (authorUser?.email && authorUser.email_article_moderation !== false) {
        const actionUrl = `${this.mail.webBaseUrl}${targetHref}`;
        const emailPayload = {
          to: authorUser.email,
          subject: isApproved
            ? `Artikel Disetujui: ${params.title}`
            : `Perlu Perbaikan Artikel: ${params.title}`,
          heading: title,
          body: excerpt,
          badge: isApproved
            ? { text: 'ARTIKEL TAYANG', tone: 'forest' as const }
            : { text: 'PERLU PERBAIKAN', tone: 'warning' as const },
          details: [
            { label: 'Judul Artikel', value: params.title },
            { label: 'Status Moderasi', value: isApproved ? 'Disetujui & Tayang' : 'Ditolak' },
            ...(note ? [{ label: 'Catatan Moderator', value: note }] : []),
          ],
          actionLabel: isApproved ? 'Baca Artikel Tayang' : 'Perbaiki Artikel',
          actionUrl,
        };

        if (params.authorType === 'BUSINESS') {
          this.autoNotification.sendBusinessEmailBestEffort(emailPayload);
        } else {
          this.autoNotification.sendCustomerEmailBestEffort(emailPayload);
        }
      }

      // Untuk artikel bisnis, catat juga ke inbox /notifications cabang + SSE branch
      if (params.authorType === 'BUSINESS' && params.authorOrgId && params.authorBranchId) {
        await this.notifyBranchStaff({
          organizationId: params.authorOrgId,
          branchId: params.authorBranchId,
          actorUserId: params.actorUserId,
          subject: title,
          body: excerpt,
          idempotencyKey: `article-mod:${params.articleId}:${params.decision}`,
          eventTitle: title,
          eventMessage: excerpt,
        });
      }
    } catch (err) {
      this.logger.warn(
        {
          err: err instanceof Error ? err.message : String(err),
          articleId: params.articleId,
          decision: params.decision,
        },
        'Gagal mengirim notifikasi hasil moderasi artikel (fail-open)',
      );
    }
  }

  async dispatchPublishedArticleNotifications(
    params: DispatchPublishedArticleNotificationsParams,
  ): Promise<number> {
    try {
      const targetHref = sanitizeNotificationTargetHref(`/guides/${params.slug}`);
      const excerpt = (params.summary || params.title).trim().slice(0, 180);

      let recipientIds: string[] = [];
      let title = buildDefaultNotificationTitle('NEW_ARTICLE', params.authorName);
      let actorName = params.authorName.trim() || 'Mitra Pawsnora';
      let actorHandle = params.authorHandle.trim() || 'pawsnora';

      if (params.authorType === 'BUSINESS' && params.authorBranchId) {
        const followerRes = await this.prisma.queryGlobal<{ user_id: string }>(
          `SELECT f.follower_user_id AS user_id
           FROM community_follows f
           JOIN users u ON u.id = f.follower_user_id AND u.is_active = true
           LEFT JOIN user_social_notification_preferences p
             ON p.user_id = f.follower_user_id
           WHERE f.target_branch_id = $1::uuid
             AND ($2::uuid IS NULL OR f.follower_user_id <> $2::uuid)
             AND COALESCE(p.in_app_articles, true) = true
           LIMIT 500`,
          [params.authorBranchId, params.authorUserId || null],
        );
        recipientIds = followerRes.rows.map((r) => r.user_id);
      } else if (params.authorType === 'PLATFORM' && params.notifyUsers === true) {
        title = 'Artikel Pilihan Pawsnora';
        actorName = params.authorName.trim() || 'Tim Editorial Pawsnora';
        actorHandle = params.authorHandle.trim() || 'pawsnora';
        const usersRes = await this.prisma.queryGlobal<{ user_id: string }>(
          `SELECT u.id AS user_id
           FROM users u
           LEFT JOIN user_social_notification_preferences p ON p.user_id = u.id
           WHERE u.is_active = true
             AND u.email_verified_at IS NOT NULL
             AND ($1::uuid IS NULL OR u.id <> $1::uuid)
             AND COALESCE(p.in_app_articles, true) = true
           ORDER BY u.last_login_at DESC NULLS LAST, u.created_at DESC
           LIMIT 1000`,
          [params.authorUserId || null],
        );
        recipientIds = usersRes.rows.map((r) => r.user_id);
      } else {
        return 0;
      }

      if (recipientIds.length === 0) {
        return 0;
      }

      const ins = await this.prisma.queryGlobal<{ recipient_user_id: string }>(
        `INSERT INTO community_notifications (
           id, recipient_user_id, actor_user_id, actor_name_snapshot, actor_handle_snapshot,
           type, title, article_id, article_slug, target_href, excerpt, metadata_json, is_read, created_at
         )
         SELECT
           gen_random_uuid(), recipient_id, $2::uuid, $3, $4,
           'NEW_ARTICLE', $5, $6::uuid, $7, $8, $9, $10::jsonb, false, NOW()
         FROM UNNEST($1::uuid[]) AS recipient_id
         ON CONFLICT DO NOTHING
         RETURNING recipient_user_id`,
        [
          recipientIds,
          params.authorUserId || null,
          actorName,
          actorHandle,
          title,
          params.articleId,
          params.slug,
          targetHref,
          excerpt,
          JSON.stringify({ author_type: params.authorType, article_title: params.title }),
        ],
      );

      const insertedUserIds = ins.rows.map((r) => r.recipient_user_id);
      if (insertedUserIds.length === 0) {
        return 0;
      }

      for (const uid of insertedUserIds) {
        this.realtime.publishPortalEvent({
          userId: uid,
          eventType: 'social.notification.received',
          title,
          message: params.title,
          toastTone: 'info',
          invalidateKeys: ['me-notifications', 'community-notifications'],
        });
      }

      void this.expoPush
        .sendToUsers({
          userIds: insertedUserIds,
          title,
          body: params.title,
          category: 'articles',
          data: {
            type: 'NEW_ARTICLE',
            article_id: params.articleId,
            article_slug: params.slug,
            ...(targetHref ? { target_href: targetHref } : {}),
          },
        })
        .catch(() => undefined);

      return insertedUserIds.length;
    } catch (err) {
      this.logger.warn(
        {
          err: err instanceof Error ? err.message : String(err),
          articleId: params.articleId,
          authorType: params.authorType,
        },
        'Gagal menyebarkan notifikasi artikel baru (fail-open)',
      );
      return 0;
    }
  }
}
