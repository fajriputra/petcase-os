-- =============================================================================
-- M27: Fase 3 — Media Sosial Khusus Hewan Pawsnora (/community & Mobile App)
-- Mendukung Dual Identity (Personal & Akun Resmi Bisnis/Cabang), maks 6 foto
-- & video pendek < 30 detik, 5 reaksi, komentar 2-level (Reply, @mention,
-- Stiker hewan, Foto, Jawaban Dokter, Pin Komentar), Polling, Repost/Quote,
-- Kartu Hewan Hilang & Adopsi, Follow, Bookmark, Block, Notifikasi & Moderasi.
-- =============================================================================

-- 1. Handle & profil komunitas pada users dan branches
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "community_handle" TEXT,
  ADD COLUMN IF NOT EXISTS "community_bio" TEXT,
  ADD COLUMN IF NOT EXISTS "community_avatar_url" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_users_community_handle"
  ON "users" (lower("community_handle"))
  WHERE "community_handle" IS NOT NULL;

ALTER TABLE "branches"
  ADD COLUMN IF NOT EXISTS "community_handle" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_branches_community_handle"
  ON "branches" (lower("community_handle"))
  WHERE "community_handle" IS NOT NULL;

-- 2. Tabel Utama Postingan Komunitas
CREATE TABLE IF NOT EXISTS "community_posts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "author_user_id" UUID NOT NULL,
  "author_identity" TEXT NOT NULL DEFAULT 'PERSONAL',
  "author_organization_id" UUID,
  "author_branch_id" UUID,
  "author_name_snapshot" TEXT NOT NULL,
  "author_handle_snapshot" TEXT NOT NULL,
  "author_role_snapshot" TEXT,
  "author_avatar_url" TEXT,
  "author_org_name_snapshot" TEXT,
  "author_org_slug_snapshot" TEXT,
  "author_branch_name_snapshot" TEXT,
  "author_branch_code_snapshot" TEXT,
  "author_branch_city_snapshot" TEXT,
  "is_verified_vet" BOOLEAN NOT NULL DEFAULT false,
  "is_verified_business" BOOLEAN NOT NULL DEFAULT false,
  "category" TEXT NOT NULL DEFAULT 'MOMEN_LUCU',
  "content" TEXT NOT NULL DEFAULT '',
  "city_label" TEXT,
  "tagged_branch_id" UUID,
  "tagged_branch_name" TEXT,
  "tagged_branch_href" TEXT,
  "pet_tag_json" JSONB,
  "structured_meta_json" JSONB,
  "case_status" TEXT,
  "is_sensitive_medical" BOOLEAN NOT NULL DEFAULT false,
  "comments_policy" TEXT NOT NULL DEFAULT 'EVERYONE',
  "is_pinned" BOOLEAN NOT NULL DEFAULT false,
  "repost_of_post_id" UUID,
  "visibility_status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "moderation_reason" TEXT,
  "reactions_count" INTEGER NOT NULL DEFAULT 0,
  "comments_count" INTEGER NOT NULL DEFAULT 0,
  "reposts_count" INTEGER NOT NULL DEFAULT 0,
  "bookmarks_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_posts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_posts_author_user_fkey"
    FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_posts_author_org_fkey"
    FOREIGN KEY ("author_organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "community_posts_author_branch_fkey"
    FOREIGN KEY ("author_branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "community_posts_repost_fkey"
    FOREIGN KEY ("repost_of_post_id") REFERENCES "community_posts"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "chk_community_posts_identity"
    CHECK ("author_identity" IN ('PERSONAL', 'BUSINESS')),
  CONSTRAINT "chk_community_posts_category"
    CHECK ("category" IN ('MOMEN_LUCU', 'TANYA_DOKTER', 'TIPS_REVIEW', 'HEWAN_HILANG', 'ADOPSI', 'INFO_MITRA')),
  CONSTRAINT "chk_community_posts_comments_policy"
    CHECK ("comments_policy" IN ('EVERYONE', 'DISABLED')),
  CONSTRAINT "chk_community_posts_visibility"
    CHECK ("visibility_status" IN ('ACTIVE', 'HIDDEN_BY_MOD', 'DELETED')),
  CONSTRAINT "chk_community_posts_case_status"
    CHECK ("case_status" IS NULL OR "case_status" IN ('MASIH_HILANG', 'SUDAH_KETEMU', 'TERSEDIA', 'SUDAH_DIADOPSI')),
  CONSTRAINT "chk_community_posts_counts_nonneg"
    CHECK ("reactions_count" >= 0 AND "comments_count" >= 0 AND "reposts_count" >= 0 AND "bookmarks_count" >= 0)
);

CREATE INDEX IF NOT EXISTS "idx_community_posts_feed"
  ON "community_posts" ("visibility_status", "category", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_community_posts_author"
  ON "community_posts" ("author_user_id", "visibility_status", "is_pinned" DESC, "created_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_community_posts_branch"
  ON "community_posts" ("author_branch_id", "visibility_status", "is_pinned" DESC, "created_at" DESC)
  WHERE "author_branch_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_community_posts_city"
  ON "community_posts" (lower("city_label"), "created_at" DESC)
  WHERE "city_label" IS NOT NULL AND "visibility_status" = 'ACTIVE';

-- 3. Media Postingan (maks 6 foto & video pendek < 30 detik)
CREATE TABLE IF NOT EXISTS "community_post_media" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "post_id" UUID NOT NULL,
  "media_type" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "alt_text" TEXT,
  "duration_seconds" NUMERIC(6, 2),
  "width" INTEGER,
  "height" INTEGER,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_post_media_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_post_media_post_fkey"
    FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_community_post_media_type"
    CHECK ("media_type" IN ('IMAGE', 'VIDEO')),
  CONSTRAINT "chk_community_post_media_duration"
    CHECK ("duration_seconds" IS NULL OR ("duration_seconds" > 0 AND "duration_seconds" <= 30))
);

CREATE INDEX IF NOT EXISTS "idx_community_post_media_post"
  ON "community_post_media" ("post_id", "sort_order" ASC);

-- 4. Hashtag Postingan (untuk Trending & Pencarian)
CREATE TABLE IF NOT EXISTS "community_post_hashtags" (
  "post_id" UUID NOT NULL,
  "tag" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_post_hashtags_pkey" PRIMARY KEY ("post_id", "tag"),
  CONSTRAINT "community_post_hashtags_post_fkey"
    FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_community_hashtags_trending"
  ON "community_post_hashtags" ("tag", "created_at" DESC);

-- 5. Polling Interaktif (2–4 opsi, durasi 1–7 hari)
CREATE TABLE IF NOT EXISTS "community_polls" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "post_id" UUID NOT NULL,
  "question" TEXT NOT NULL,
  "ends_at" TIMESTAMPTZ(6) NOT NULL,
  "total_votes" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_polls_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "uq_community_polls_post" UNIQUE ("post_id"),
  CONSTRAINT "community_polls_post_fkey"
    FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "community_poll_options" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "poll_id" UUID NOT NULL,
  "label" TEXT NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "votes_count" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "community_poll_options_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_poll_options_poll_fkey"
    FOREIGN KEY ("poll_id") REFERENCES "community_polls"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_community_poll_options_poll"
  ON "community_poll_options" ("poll_id", "sort_order" ASC);

CREATE TABLE IF NOT EXISTS "community_poll_votes" (
  "poll_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "option_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_poll_votes_pkey" PRIMARY KEY ("poll_id", "user_id"),
  CONSTRAINT "community_poll_votes_poll_fkey"
    FOREIGN KEY ("poll_id") REFERENCES "community_polls"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_poll_votes_option_fkey"
    FOREIGN KEY ("option_id") REFERENCES "community_poll_options"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_poll_votes_user_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 6. 5 Reaksi Cepat Postingan (PAW, LOVE, LAUGH, HELPFUL, PRAY)
CREATE TABLE IF NOT EXISTS "community_reactions" (
  "post_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "reaction_type" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_reactions_pkey" PRIMARY KEY ("post_id", "user_id"),
  CONSTRAINT "community_reactions_post_fkey"
    FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_reactions_user_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_community_reactions_type"
    CHECK ("reaction_type" IN ('PAW', 'LOVE', 'LAUGH', 'HELPFUL', 'PRAY'))
);

CREATE INDEX IF NOT EXISTS "idx_community_reactions_post_type"
  ON "community_reactions" ("post_id", "reaction_type");

-- 7. Komentar 2-Level (Reply, @mention, Stiker Hewan, Foto, Jawaban Dokter, Pin Komentar)
CREATE TABLE IF NOT EXISTS "community_comments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "post_id" UUID NOT NULL,
  "parent_comment_id" UUID,
  "reply_to_user_id" UUID,
  "reply_to_handle_snapshot" TEXT,
  "author_user_id" UUID NOT NULL,
  "author_identity" TEXT NOT NULL DEFAULT 'PERSONAL',
  "author_organization_id" UUID,
  "author_branch_id" UUID,
  "author_name_snapshot" TEXT NOT NULL,
  "author_handle_snapshot" TEXT NOT NULL,
  "author_role_snapshot" TEXT,
  "author_org_name_snapshot" TEXT,
  "author_branch_name_snapshot" TEXT,
  "author_org_slug_snapshot" TEXT,
  "author_branch_code_snapshot" TEXT,
  "is_vet_answer" BOOLEAN NOT NULL DEFAULT false,
  "is_pinned" BOOLEAN NOT NULL DEFAULT false,
  "content" TEXT NOT NULL DEFAULT '',
  "sticker_id" TEXT,
  "photo_url" TEXT,
  "likes_count" INTEGER NOT NULL DEFAULT 0,
  "visibility_status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_comments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_comments_post_fkey"
    FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_comments_parent_fkey"
    FOREIGN KEY ("parent_comment_id") REFERENCES "community_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_comments_reply_user_fkey"
    FOREIGN KEY ("reply_to_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "community_comments_author_fkey"
    FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_community_comments_visibility"
    CHECK ("visibility_status" IN ('ACTIVE', 'HIDDEN_BY_MOD', 'DELETED'))
);

CREATE INDEX IF NOT EXISTS "idx_community_comments_post_thread"
  ON "community_comments" ("post_id", "visibility_status", "parent_comment_id", "is_pinned" DESC, "is_vet_answer" DESC, "created_at" ASC);

CREATE TABLE IF NOT EXISTS "community_comment_likes" (
  "comment_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_comment_likes_pkey" PRIMARY KEY ("comment_id", "user_id"),
  CONSTRAINT "community_comment_likes_comment_fkey"
    FOREIGN KEY ("comment_id") REFERENCES "community_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_comment_likes_user_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 8. Social Graph: Follow, Bookmark, Block, Notifikasi Komunitas & Moderasi Laporan
CREATE TABLE IF NOT EXISTS "community_follows" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "follower_user_id" UUID NOT NULL,
  "target_user_id" UUID,
  "target_branch_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_follows_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_follows_follower_fkey"
    FOREIGN KEY ("follower_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_follows_target_user_fkey"
    FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_follows_target_branch_fkey"
    FOREIGN KEY ("target_branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_community_follows_single_target"
    CHECK (("target_user_id" IS NOT NULL AND "target_branch_id" IS NULL) OR ("target_user_id" IS NULL AND "target_branch_id" IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_community_follows_user"
  ON "community_follows" ("follower_user_id", "target_user_id")
  WHERE "target_user_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_community_follows_branch"
  ON "community_follows" ("follower_user_id", "target_branch_id")
  WHERE "target_branch_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_community_follows_target_user"
  ON "community_follows" ("target_user_id") WHERE "target_user_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_community_follows_target_branch"
  ON "community_follows" ("target_branch_id") WHERE "target_branch_id" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "community_bookmarks" (
  "post_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_bookmarks_pkey" PRIMARY KEY ("post_id", "user_id"),
  CONSTRAINT "community_bookmarks_post_fkey"
    FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_bookmarks_user_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_community_bookmarks_user"
  ON "community_bookmarks" ("user_id", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "community_blocks" (
  "blocker_user_id" UUID NOT NULL,
  "blocked_user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_blocks_pkey" PRIMARY KEY ("blocker_user_id", "blocked_user_id"),
  CONSTRAINT "community_blocks_blocker_fkey"
    FOREIGN KEY ("blocker_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_blocks_blocked_fkey"
    FOREIGN KEY ("blocked_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_community_blocks_not_self"
    CHECK ("blocker_user_id" <> "blocked_user_id")
);

CREATE TABLE IF NOT EXISTS "community_notifications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "recipient_user_id" UUID NOT NULL,
  "actor_user_id" UUID,
  "actor_name_snapshot" TEXT NOT NULL,
  "actor_handle_snapshot" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "post_id" UUID,
  "comment_id" UUID,
  "excerpt" TEXT,
  "is_read" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_notifications_recipient_fkey"
    FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_notifications_actor_fkey"
    FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "community_notifications_post_fkey"
    FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_notifications_comment_fkey"
    FOREIGN KEY ("comment_id") REFERENCES "community_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_community_notifications_type"
    CHECK ("type" IN ('MENTION', 'REPLY', 'COMMENT', 'REACTION', 'FOLLOW', 'REPOST', 'VET_ANSWER'))
);

CREATE INDEX IF NOT EXISTS "idx_community_notifications_recipient"
  ON "community_notifications" ("recipient_user_id", "is_read", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "community_reports" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "reporter_user_id" UUID NOT NULL,
  "post_id" UUID,
  "comment_id" UUID,
  "reason" TEXT NOT NULL,
  "details" TEXT,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "resolution_note" TEXT,
  "resolved_by_user_id" UUID,
  "resolved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_reports_reporter_fkey"
    FOREIGN KEY ("reporter_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_reports_post_fkey"
    FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_reports_comment_fkey"
    FOREIGN KEY ("comment_id") REFERENCES "community_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_reports_resolver_fkey"
    FOREIGN KEY ("resolved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "chk_community_reports_target"
    CHECK (("post_id" IS NOT NULL AND "comment_id" IS NULL) OR ("post_id" IS NULL AND "comment_id" IS NOT NULL)),
  CONSTRAINT "chk_community_reports_status"
    CHECK ("status" IN ('OPEN', 'RESOLVED', 'DISMISSED'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_community_reports_open_post"
  ON "community_reports" ("reporter_user_id", "post_id")
  WHERE "post_id" IS NOT NULL AND "status" = 'OPEN';

CREATE UNIQUE INDEX IF NOT EXISTS "uq_community_reports_open_comment"
  ON "community_reports" ("reporter_user_id", "comment_id")
  WHERE "comment_id" IS NOT NULL AND "status" = 'OPEN';

CREATE INDEX IF NOT EXISTS "idx_community_reports_status"
  ON "community_reports" ("status", "created_at" DESC);

-- 9. Grant akses runtime ke petcare_app
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  "community_posts",
  "community_post_media",
  "community_post_hashtags",
  "community_polls",
  "community_poll_options",
  "community_poll_votes",
  "community_reactions",
  "community_comments",
  "community_comment_likes",
  "community_follows",
  "community_bookmarks",
  "community_blocks",
  "community_notifications",
  "community_reports"
TO petcare_app;
