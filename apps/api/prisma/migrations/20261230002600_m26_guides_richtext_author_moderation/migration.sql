-- =============================================================================
-- M26: Fase 2 — Rich Text Editor (Tiptap JSON + Sanitized HTML),
-- Atribusi Penulis & Bisnis/Cabang pada /guides, Moderasi Artikel,
-- Interaksi (Like/Bookmark/Report), dan Izin RBAC Konten & Komunitas.
-- =============================================================================

-- 1. Flag auto-publish artikel per organisasi (dikontrol oleh Platform Admin di /platform/tenants)
ALTER TABLE "organizations"
  ADD COLUMN IF NOT EXISTS "auto_publish_articles" BOOLEAN NOT NULL DEFAULT false;

-- 2. Upgrade platform_cms_articles untuk Rich Text, Atribusi Penulis/Bisnis/Cabang, & Moderasi
ALTER TABLE "platform_cms_articles"
  ADD COLUMN IF NOT EXISTS "content_json" JSONB,
  ADD COLUMN IF NOT EXISTS "content_html" TEXT,
  ADD COLUMN IF NOT EXISTS "author_type" TEXT NOT NULL DEFAULT 'PLATFORM',
  ADD COLUMN IF NOT EXISTS "author_user_id" UUID,
  ADD COLUMN IF NOT EXISTS "author_organization_id" UUID,
  ADD COLUMN IF NOT EXISTS "author_branch_id" UUID,
  ADD COLUMN IF NOT EXISTS "author_org_name" TEXT,
  ADD COLUMN IF NOT EXISTS "author_org_logo_url" TEXT,
  ADD COLUMN IF NOT EXISTS "author_branch_name" TEXT,
  ADD COLUMN IF NOT EXISTS "author_branch_city" TEXT,
  ADD COLUMN IF NOT EXISTS "author_avatar_url" TEXT,
  ADD COLUMN IF NOT EXISTS "author_pet_name" TEXT,
  ADD COLUMN IF NOT EXISTS "species_tag" TEXT NOT NULL DEFAULT 'ALL',
  ADD COLUMN IF NOT EXISTS "moderation_status" TEXT NOT NULL DEFAULT 'PUBLISHED',
  ADD COLUMN IF NOT EXISTS "moderation_note" TEXT,
  ADD COLUMN IF NOT EXISTS "reviewed_by_user_id" UUID,
  ADD COLUMN IF NOT EXISTS "reviewed_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "views_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "likes_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "bookmarks_count" INTEGER NOT NULL DEFAULT 0;

-- Backfill moderation_status sesuai is_published untuk artikel lama
UPDATE "platform_cms_articles"
SET "moderation_status" = CASE WHEN "is_published" = true THEN 'PUBLISHED' ELSE 'DRAFT' END
WHERE ("is_published" = false AND "moderation_status" = 'PUBLISHED');

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'platform_cms_articles_author_user_fkey') THEN
    ALTER TABLE "platform_cms_articles"
      ADD CONSTRAINT "platform_cms_articles_author_user_fkey"
      FOREIGN KEY ("author_user_id") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'platform_cms_articles_author_org_fkey') THEN
    ALTER TABLE "platform_cms_articles"
      ADD CONSTRAINT "platform_cms_articles_author_org_fkey"
      FOREIGN KEY ("author_organization_id") REFERENCES "organizations"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'platform_cms_articles_author_branch_fkey') THEN
    ALTER TABLE "platform_cms_articles"
      ADD CONSTRAINT "platform_cms_articles_author_branch_fkey"
      FOREIGN KEY ("author_branch_id") REFERENCES "branches"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'platform_cms_articles_reviewed_by_fkey') THEN
    ALTER TABLE "platform_cms_articles"
      ADD CONSTRAINT "platform_cms_articles_reviewed_by_fkey"
      FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_cms_articles_author_type') THEN
    ALTER TABLE "platform_cms_articles"
      ADD CONSTRAINT "chk_cms_articles_author_type"
      CHECK ("author_type" IN ('PLATFORM', 'BUSINESS', 'PET_PARENT'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_cms_articles_mod_status') THEN
    ALTER TABLE "platform_cms_articles"
      ADD CONSTRAINT "chk_cms_articles_mod_status"
      CHECK ("moderation_status" IN ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_cms_articles_species_tag') THEN
    ALTER TABLE "platform_cms_articles"
      ADD CONSTRAINT "chk_cms_articles_species_tag"
      CHECK ("species_tag" IN ('ALL', 'CAT', 'DOG', 'BIRD', 'RABBIT', 'EXOTIC'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_cms_articles_counts_nonneg') THEN
    ALTER TABLE "platform_cms_articles"
      ADD CONSTRAINT "chk_cms_articles_counts_nonneg"
      CHECK ("views_count" >= 0 AND "likes_count" >= 0 AND "bookmarks_count" >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_cms_articles_public_filter"
  ON "platform_cms_articles" ("is_published", "moderation_status", "author_type", "species_tag", "published_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_cms_articles_author_user"
  ON "platform_cms_articles" ("author_user_id", "created_at" DESC)
  WHERE "author_user_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_cms_articles_author_org"
  ON "platform_cms_articles" ("author_organization_id", "created_at" DESC)
  WHERE "author_organization_id" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_cms_articles_mod_queue"
  ON "platform_cms_articles" ("moderation_status", "updated_at" DESC);

-- 3. Tabel Interaksi Pembaca Artikel (Like, Bookmark, Laporan Konten)
CREATE TABLE IF NOT EXISTS "platform_cms_article_likes" (
  "article_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_cms_article_likes_pkey" PRIMARY KEY ("article_id", "user_id"),
  CONSTRAINT "platform_cms_article_likes_article_fkey"
    FOREIGN KEY ("article_id") REFERENCES "platform_cms_articles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "platform_cms_article_likes_user_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_cms_article_likes_user"
  ON "platform_cms_article_likes" ("user_id", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "platform_cms_article_bookmarks" (
  "article_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_cms_article_bookmarks_pkey" PRIMARY KEY ("article_id", "user_id"),
  CONSTRAINT "platform_cms_article_bookmarks_article_fkey"
    FOREIGN KEY ("article_id") REFERENCES "platform_cms_articles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "platform_cms_article_bookmarks_user_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_cms_article_bookmarks_user"
  ON "platform_cms_article_bookmarks" ("user_id", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "platform_cms_article_reports" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "article_id" UUID NOT NULL,
  "reporter_user_id" UUID NOT NULL,
  "reason" TEXT NOT NULL,
  "details" TEXT,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "resolution_note" TEXT,
  "resolved_by_user_id" UUID,
  "resolved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_cms_article_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_cms_article_reports_article_fkey"
    FOREIGN KEY ("article_id") REFERENCES "platform_cms_articles"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "platform_cms_article_reports_reporter_fkey"
    FOREIGN KEY ("reporter_user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "platform_cms_article_reports_resolver_fkey"
    FOREIGN KEY ("resolved_by_user_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "chk_cms_article_reports_status"
    CHECK ("status" IN ('OPEN', 'RESOLVED', 'DISMISSED'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_cms_article_reports_open_per_user"
  ON "platform_cms_article_reports" ("article_id", "reporter_user_id")
  WHERE "status" = 'OPEN';

CREATE INDEX IF NOT EXISTS "idx_cms_article_reports_status"
  ON "platform_cms_article_reports" ("status", "created_at" DESC);

-- 4. Grant akses ke petcare_app
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "platform_cms_article_likes" TO petcare_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "platform_cms_article_bookmarks" TO petcare_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "platform_cms_article_reports" TO petcare_app;

-- 5. Seed izin RBAC kanonis baru (content.article.write & community.post.as_business)
-- dan tautkan otomatis ke peran sistem ORG_OWNER, BRANCH_MANAGER, & VETERINARIAN yang sudah ada
INSERT INTO "permissions" ("id", "code", "module_code", "description", "created_at")
VALUES
  (gen_random_uuid(), 'content.article.write', 'content', 'Menulis dan mengelola artikel panduan edukasi atas nama bisnis/cabang', NOW()),
  (gen_random_uuid(), 'community.post.as_business', 'community', 'Mempublikasikan momen atau info komunitas atas nama akun resmi bisnis/cabang', NOW())
ON CONFLICT ("code") DO UPDATE SET
  "module_code" = EXCLUDED."module_code",
  "description" = EXCLUDED."description";

INSERT INTO "role_permissions" ("id", "organization_id", "role_id", "permission_id", "created_at")
SELECT gen_random_uuid(), r."organization_id", r."id", p."id", NOW()
FROM "roles" r
JOIN "permissions" p ON p."code" IN ('content.article.write', 'community.post.as_business')
WHERE r."is_system" = true
  AND r."code" IN ('ORG_OWNER', 'BRANCH_MANAGER', 'VETERINARIAN')
ON CONFLICT DO NOTHING;
