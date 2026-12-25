#!/bin/sh
set -eu

# =============================================================================
# Pawsnora / Pawsnora — Bootstrap PostgreSQL 16 Produksi
# Membuat ekstensi btree_gist + pg_trgm dan peran runtime NOBYPASSRLS (ADR-0002)
# Password petcare_app diambil dari variabel environment POSTGRES_APP_PASSWORD.
# =============================================================================

APP_PASS="${POSTGRES_APP_PASSWORD:?POSTGRES_APP_PASSWORD wajib diisi di .env.prod}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_pass="$APP_PASS" <<'EOSQL'
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE SCHEMA IF NOT EXISTS evolution_api;

SELECT format(
  'CREATE ROLE petcare_app LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
  :'app_pass'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petcare_app')\gexec

SELECT format(
  'ALTER ROLE petcare_app WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
  :'app_pass'
)\gexec

GRANT CONNECT ON DATABASE petcare_os TO petcare_app;
GRANT USAGE ON SCHEMA public TO petcare_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO petcare_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO petcare_app;
EOSQL

# Role least-privilege opsional untuk Evolution API (hanya schema evolution_api, tanpa akses schema public)
EVO_USER="${EVOLUTION_DB_USER:-evolution_api_user}"
EVO_PASS="${EVOLUTION_DB_PASSWORD:-}"
if [ -n "$EVO_PASS" ]; then
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    -v evo_user="$EVO_USER" \
    -v evo_pass="$EVO_PASS" <<'EOSQL'
SELECT format(
  'CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
  :'evo_user',
  :'evo_pass'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'evo_user')\gexec

SELECT format(
  'ALTER ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
  :'evo_user',
  :'evo_pass'
)\gexec

SELECT format('GRANT CONNECT ON DATABASE petcare_os TO %I', :'evo_user')\gexec
SELECT format('REVOKE ALL ON SCHEMA public FROM %I', :'evo_user')\gexec
SELECT format('GRANT USAGE, CREATE ON SCHEMA evolution_api TO %I', :'evo_user')\gexec
SELECT format('ALTER SCHEMA evolution_api OWNER TO %I', :'evo_user')\gexec
SELECT format('ALTER ROLE %I SET search_path TO evolution_api', :'evo_user')\gexec
EOSQL
fi
