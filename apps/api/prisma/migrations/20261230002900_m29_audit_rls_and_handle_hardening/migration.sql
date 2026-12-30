-- =============================================================================
-- M29: Hardening Keamanan & Isolasi Data Fase 2–4 (Audit Deep Security)
-- 1. RLS ketat untuk `branch_bridge_tokens` (ADR-0002 tenant isolation)
-- 2. Sinkronisasi `community_handle` ke `branch_public_profiles` + policy publik
--    ketat pada `branches` agar fitur cabang Komunitas berjalan di `petcare_app`
-- 3. Tabel `community_handle_registry` untuk menjamin keunikan handle lintas
--    akun personal (`users`) dan akun resmi cabang (`branches`) anti-hijack.
-- =============================================================================

-- 1. Enforce RLS pada tabel kredensial bridge tenant (`branch_bridge_tokens`)
ALTER TABLE "branch_bridge_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branch_bridge_tokens" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenant_isolation_policy" ON "branch_bridge_tokens";
CREATE POLICY "tenant_isolation_policy" ON "branch_bridge_tokens" FOR ALL
  USING ("organization_id" = petcare_current_org_id())
  WITH CHECK ("organization_id" = petcare_current_org_id());

-- 2. Sinkronisasi community_handle ke branch_public_profiles & policy publik ketat pada branches
ALTER TABLE "branch_public_profiles"
  ADD COLUMN IF NOT EXISTS "community_handle" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_branch_public_profiles_community_handle"
  ON "branch_public_profiles" (lower("community_handle"))
  WHERE "community_handle" IS NOT NULL;

UPDATE "branch_public_profiles" bpp
SET "community_handle" = b."community_handle",
    "updated_at" = NOW()
FROM "branches" b
WHERE b."id" = bpp."branch_id"
  AND b."organization_id" = bpp."organization_id"
  AND b."community_handle" IS NOT NULL
  AND bpp."community_handle" IS NULL;

DROP POLICY IF EXISTS "public_directory_branches_read_policy" ON "branches";
CREATE POLICY "public_directory_branches_read_policy" ON "branches" FOR SELECT
  USING (
    "is_public_listed" = true
    AND "is_active" = true
    AND "deleted_at" IS NULL
    AND current_setting('app.public_directory', true) = 'ENABLED'
  );

-- 3. Tabel Registry Keunikan Handle Lintas User & Cabang (Anti-Hijack Handle Cabang)
CREATE TABLE IF NOT EXISTS "community_handle_registry" (
  "handle_lower" TEXT NOT NULL,
  "owner_type" TEXT NOT NULL,
  "owner_user_id" UUID,
  "owner_branch_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_handle_registry_pkey" PRIMARY KEY ("handle_lower"),
  CONSTRAINT "chk_community_handle_owner" CHECK (
    ("owner_type" = 'USER' AND "owner_user_id" IS NOT NULL AND "owner_branch_id" IS NULL)
    OR ("owner_type" = 'BRANCH' AND "owner_branch_id" IS NOT NULL AND "owner_user_id" IS NULL)
  ),
  CONSTRAINT "community_handle_registry_user_fkey"
    FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_handle_registry_branch_fkey"
    FOREIGN KEY ("owner_branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_community_handle_registry_user"
  ON "community_handle_registry" ("owner_user_id")
  WHERE "owner_user_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_community_handle_registry_branch"
  ON "community_handle_registry" ("owner_branch_id")
  WHERE "owner_branch_id" IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "community_handle_registry" TO petcare_app;

-- Backfill handle cabang resmi lebih dahulu (prioritas mitra resmi)
INSERT INTO "community_handle_registry" ("handle_lower", "owner_type", "owner_branch_id")
SELECT lower("community_handle"), 'BRANCH', "id"
FROM "branches"
WHERE "community_handle" IS NOT NULL AND "deleted_at" IS NULL
ON CONFLICT ("handle_lower") DO NOTHING;

-- Jika ada user existing yang kebetulan bertabrakan dengan handle cabang resmi, pindahkan ke suffix aman
UPDATE "users" u
SET "community_handle" = left(lower(u."community_handle"), 22) || '_' || substr(md5(u."id"::text), 1, 4),
    "updated_at" = NOW()
WHERE u."community_handle" IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM "community_handle_registry" r
    WHERE r."handle_lower" = lower(u."community_handle")
      AND r."owner_type" = 'BRANCH'
  );

-- Backfill handle akun personal
INSERT INTO "community_handle_registry" ("handle_lower", "owner_type", "owner_user_id")
SELECT lower("community_handle"), 'USER', "id"
FROM "users"
WHERE "community_handle" IS NOT NULL
ON CONFLICT ("handle_lower") DO NOTHING;
