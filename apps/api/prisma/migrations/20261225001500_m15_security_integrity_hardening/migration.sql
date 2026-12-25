-- =============================================================================
-- M15: Hardening Keamanan, MFA Session, Portal RLS, Cash Session & Evolution DB Role
-- =============================================================================

-- 1) Lacak status verifikasi MFA per sesi secara persisten (cegah eskalasi mfa:true via /auth/refresh)
ALTER TABLE "user_sessions"
  ADD COLUMN IF NOT EXISTS "mfa_verified" BOOLEAN NOT NULL DEFAULT false;

-- 2) Satu sesi kasir OPEN per cabang pada satu waktu (cegah race buka 2 laci kasir paralel)
CREATE UNIQUE INDEX IF NOT EXISTS "idx_cash_sessions_one_open_per_branch"
  ON "cash_sessions" ("organization_id", "branch_id")
  WHERE "status" = 'OPEN';

-- 3) Perketat kebijakan RLS Portal Pelanggan agar tidak pernah dapat membaca data pelanggan
--    yang sudah ditautkan ke portal_user_id milik orang lain
DROP POLICY IF EXISTS "portal_customer_self_link_policy" ON "customers";
CREATE POLICY "portal_customer_self_link_policy" ON "customers" FOR SELECT
  USING (
    current_setting('app.current_portal_user_id', true) <> ''
    AND (
      "portal_user_id"::text = current_setting('app.current_portal_user_id', true)
      OR (
        "portal_user_id" IS NULL
        AND (
          (
            current_setting('app.current_portal_phone', true) <> ''
            AND "phone" = current_setting('app.current_portal_phone', true)
          )
          OR (
            current_setting('app.current_portal_email', true) <> ''
            AND lower("email") = lower(current_setting('app.current_portal_email', true))
          )
        )
      )
    )
  );

-- 4) Best-effort role non-superuser khusus Evolution API terbatas pada schema evolution_api
--    (tidak bisa membaca tabel public / tenant / rekam medis)
DO $$
BEGIN
  CREATE SCHEMA IF NOT EXISTS "evolution_api";
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'evolution_api_user') THEN
    CREATE ROLE "evolution_api_user" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD 'evolution_change_me_prod';
  END IF;
  REVOKE ALL ON SCHEMA "public" FROM "evolution_api_user";
  GRANT USAGE, CREATE ON SCHEMA "evolution_api" TO "evolution_api_user";
  ALTER DEFAULT PRIVILEGES IN SCHEMA "evolution_api"
    GRANT ALL ON TABLES TO "evolution_api_user";
  ALTER DEFAULT PRIVILEGES IN SCHEMA "evolution_api"
    GRANT ALL ON SEQUENCES TO "evolution_api_user";
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Lewati pembuatan role evolution_api_user (hak role terbatas): %', SQLERRM;
END $$;
