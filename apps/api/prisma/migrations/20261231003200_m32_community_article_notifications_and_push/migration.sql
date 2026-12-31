-- =============================================================================
-- M32: Unified Social & Editorial Notifications + Expo Push Preferences +
--      Lost Pet Same-City Opt-In Alerts
-- =============================================================================

-- 1. Extend community_notifications for unified mentions, posts, lost-pet alerts & articles
ALTER TABLE "community_notifications"
  ADD COLUMN IF NOT EXISTS "article_id" UUID,
  ADD COLUMN IF NOT EXISTS "article_slug" TEXT,
  ADD COLUMN IF NOT EXISTS "title" TEXT,
  ADD COLUMN IF NOT EXISTS "target_href" TEXT,
  ADD COLUMN IF NOT EXISTS "metadata_json" JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'community_notifications_article_fkey'
  ) THEN
    ALTER TABLE "community_notifications"
      ADD CONSTRAINT "community_notifications_article_fkey"
      FOREIGN KEY ("article_id") REFERENCES "platform_cms_articles"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "community_notifications"
  DROP CONSTRAINT IF EXISTS "chk_community_notifications_type";

ALTER TABLE "community_notifications"
  ADD CONSTRAINT "chk_community_notifications_type"
  CHECK (
    "type" IN (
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
      'ARTICLE_LIKE'
    )
  );

CREATE INDEX IF NOT EXISTS "idx_community_notifications_article"
  ON "community_notifications" ("article_id")
  WHERE "article_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_community_notifications_recipient_created"
  ON "community_notifications" ("recipient_user_id", "created_at" DESC);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_community_notifications_recipient_article_new"
  ON "community_notifications" ("recipient_user_id", "article_id")
  WHERE "article_id" IS NOT NULL AND "type" = 'NEW_ARTICLE';

-- 2. Global per-user notification & mobile push preferences + Lost Pet same-city opt-in
CREATE TABLE IF NOT EXISTS "user_social_notification_preferences" (
  "user_id" UUID NOT NULL,
  "in_app_mentions_replies" BOOLEAN NOT NULL DEFAULT true,
  "push_mentions_replies" BOOLEAN NOT NULL DEFAULT true,
  "in_app_reactions_follows" BOOLEAN NOT NULL DEFAULT true,
  "push_reactions_follows" BOOLEAN NOT NULL DEFAULT false,
  "in_app_following_posts" BOOLEAN NOT NULL DEFAULT true,
  "push_following_posts" BOOLEAN NOT NULL DEFAULT true,
  "in_app_articles" BOOLEAN NOT NULL DEFAULT true,
  "push_articles" BOOLEAN NOT NULL DEFAULT true,
  "email_article_moderation" BOOLEAN NOT NULL DEFAULT true,
  "lost_pet_alerts_enabled" BOOLEAN NOT NULL DEFAULT false,
  "lost_pet_push_enabled" BOOLEAN NOT NULL DEFAULT true,
  "lost_pet_city" TEXT,
  "lost_pet_city_norm" TEXT,
  "push_transactional" BOOLEAN NOT NULL DEFAULT true,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_social_notification_preferences_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "user_social_notification_preferences_user_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_user_social_notif_prefs_lost_pet_city"
  ON "user_social_notification_preferences" ("lost_pet_city_norm")
  WHERE "lost_pet_alerts_enabled" = true AND "lost_pet_city_norm" IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "user_social_notification_preferences" TO petcare_app;
