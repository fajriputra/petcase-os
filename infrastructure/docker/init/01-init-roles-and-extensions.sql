-- =============================================================================
-- PetCare OS — Bootstrap PostgreSQL 16 (Pengembangan Lokal Docker)
-- Selaras dengan ADR-0002 (RLS NOBYPASSRLS) & ADR-0012 (M00 ekstensi)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app') THEN
    CREATE ROLE petcare_app LOGIN PASSWORD 'petcare_app_dev_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

GRANT CONNECT ON DATABASE petcare_os TO petcare_app;
GRANT USAGE ON SCHEMA public TO petcare_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO petcare_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO petcare_app;
