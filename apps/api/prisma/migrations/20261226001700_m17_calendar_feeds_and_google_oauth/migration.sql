-- =============================================================================
-- M17: Integrasi Kalender Universal (Feed ICS ber-token rahasia — Tahap 1)
--      & Fondasi Sinkronisasi Real-Time Google Calendar OAuth 2.0 (Tahap 2)
-- =============================================================================

CREATE TABLE IF NOT EXISTS "user_calendar_connections" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "user_id" UUID NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
  "feed_token" TEXT NOT NULL UNIQUE,
  "google_connected" BOOLEAN NOT NULL DEFAULT false,
  "google_email" TEXT,
  "google_calendar_id" TEXT NOT NULL DEFAULT 'primary',
  "google_access_token_encrypted" TEXT,
  "google_refresh_token_encrypted" TEXT,
  "google_token_expires_at" TIMESTAMPTZ(6),
  "google_scopes" TEXT,
  "sync_enabled" BOOLEAN NOT NULL DEFAULT true,
  "last_synced_at" TIMESTAMPTZ(6),
  "last_sync_error" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_user_calendar_connections_google_sync"
  ON "user_calendar_connections" ("google_connected", "sync_enabled")
  WHERE "google_connected" = true;

CREATE TABLE IF NOT EXISTS "calendar_event_links" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "organization_id" UUID REFERENCES "organizations"("id") ON DELETE CASCADE,
  "entity_type" TEXT NOT NULL,
  "entity_id" UUID NOT NULL,
  "google_calendar_id" TEXT NOT NULL DEFAULT 'primary',
  "google_event_id" TEXT NOT NULL,
  "event_sequence" INTEGER NOT NULL DEFAULT 0,
  "last_synced_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "uq_calendar_event_links_user_entity" UNIQUE ("user_id", "entity_type", "entity_id")
);

CREATE INDEX IF NOT EXISTS "idx_calendar_event_links_entity"
  ON "calendar_event_links" ("entity_type", "entity_id");

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "user_calendar_connections" TO "petcare_app";
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "calendar_event_links" TO "petcare_app";
  END IF;
END $$;
