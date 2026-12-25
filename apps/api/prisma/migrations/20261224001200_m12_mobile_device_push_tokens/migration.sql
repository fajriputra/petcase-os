-- =============================================================================
-- M12: Kesiapan Aplikasi Mobile (Android & iOS) — Registrasi Push Token Perangkat
-- Tabel global terikat pengguna (`user_id`), sejajar dengan `user_sessions` & `user_passkeys`.
-- =============================================================================

CREATE TABLE IF NOT EXISTS "user_device_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "platform" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "push_token" TEXT NOT NULL,
  "device_name" TEXT,
  "app_version" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_device_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_device_tokens_user_token_key" UNIQUE ("user_id", "push_token"),
  CONSTRAINT "user_device_tokens_user_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chk_user_device_tokens_platform"
    CHECK ("platform" IN ('ANDROID', 'IOS', 'WEB')),
  CONSTRAINT "chk_user_device_tokens_provider"
    CHECK ("provider" IN ('FCM', 'APNS', 'EXPO', 'WEB_PUSH'))
);

CREATE INDEX IF NOT EXISTS "idx_user_device_tokens_user_active"
  ON "user_device_tokens" ("user_id", "is_active", "last_seen_at" DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "user_device_tokens" TO petcare_app;
