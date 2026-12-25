#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# Pawsnora / Pawsnora — Skrip Deploy Cepat di Server AWS EC2
# Penggunaan (dari folder ~/pawsnora):
#   ./scripts/deploy-ec2.sh          -> git pull + rebuild semua + health check
#   ./scripts/deploy-ec2.sh migrate  -> git pull + migrasi Prisma & seed + rebuild semua
#   ./scripts/deploy-ec2.sh api      -> git pull + rebuild backend API saja
#   ./scripts/deploy-ec2.sh web      -> git pull + rebuild frontend Web saja
#   ./scripts/deploy-ec2.sh env      -> restart API saja setelah ubah .env.prod (non-NEXT_PUBLIC)
#   ./scripts/deploy-ec2.sh whatsapp           -> nyalakan / perbarui container Evolution API (WA Scan QR)
#   ./scripts/deploy-ec2.sh backup             -> jalankan backup PostgreSQL -> Amazon S3 sekarang
#   ./scripts/deploy-ec2.sh setup-backup-cron  -> pasang cron harian backup PostgreSQL -> S3 (02:00 WIB)
#   ./scripts/deploy-ec2.sh demo               -> jalankan seed data demo
# =============================================================================

MODE="${1:-all}"
COMPOSE_FILE="infrastructure/docker/docker-compose.prod.yml"
ENV_FILE=".env.prod"

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: File $ENV_FILE tidak ditemukan. Jalankan dari folder ~/pawsnora dan pastikan .env.prod sudah dibuat."
  exit 1
fi

dc() {
  docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" "$@"
}

case "$MODE" in
  all)
    echo "==> Menarik perubahan terbaru dari GitHub..."
    git pull origin main
    echo "==> Rebuild & restart semua layanan..."
    dc up -d --build
    ;;
  migrate)
    echo "==> Menarik perubahan terbaru dari GitHub..."
    git pull origin main
    echo "==> Menjalankan migrasi Prisma & seed..."
    dc --profile tools run --rm --build migrator
    echo "==> Rebuild & restart semua layanan..."
    dc up -d --build
    ;;
  api)
    echo "==> Menarik perubahan terbaru dari GitHub..."
    git pull origin main
    echo "==> Rebuild & restart Backend API saja..."
    dc up -d --build api
    ;;
  web)
    echo "==> Menarik perubahan terbaru dari GitHub..."
    git pull origin main
    echo "==> Rebuild & restart Frontend Web saja..."
    dc up -d --build web
    ;;
  env)
    echo "==> Restart Backend API untuk memuat perubahan .env.prod..."
    dc up -d api
    ;;
  whatsapp)
    echo "==> Menyiapkan schema & peran least-privilege PostgreSQL evolution_api lalu menyalakan Evolution API v2..."
    read_env_val() {
      local key="$1"
      local line val
      line="$(grep -E "^[[:space:]]*${key}=" "$ENV_FILE" | tail -n 1 || true)"
      [ -z "$line" ] && return 0
      val="${line#*=}"
      val="${val%$'\r'}"
      if [[ "$val" == \"*\" ]]; then
        val="${val#\"}"
        val="${val%\"}"
      elif [[ "$val" == \'*\' ]]; then
        val="${val#\'}"
        val="${val%\'}"
      fi
      printf '%s' "$val"
    }
    EVO_USER="$(read_env_val EVOLUTION_DB_USER)"
    EVO_USER="${EVO_USER:-evolution_api_user}"
    EVO_PASS_EXPLICIT="$(read_env_val EVOLUTION_DB_PASSWORD)"
    PG_OWNER_PASS="$(read_env_val POSTGRES_OWNER_PASSWORD)"
    EVO_PASS="${EVO_PASS_EXPLICIT:-${PG_OWNER_PASS}}"
    if [ -z "${EVO_PASS_EXPLICIT}" ]; then
      echo "PERINGATAN: EVOLUTION_DB_PASSWORD belum disetel di .env.prod; sangat disarankan memakai password acak terpisah untuk peran ${EVO_USER}."
    fi
    dc exec -T postgres psql -v ON_ERROR_STOP=1 -U petcare_owner -d petcare_os \
      -v evo_user="$EVO_USER" \
      -v evo_pass="$EVO_PASS" <<'EOSQL'
CREATE SCHEMA IF NOT EXISTS evolution_api;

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
    dc --profile whatsapp up -d evolution-api
    dc up -d --build api
    ;;
  backup)
    echo "==> Menjalankan backup PostgreSQL ke Amazon S3..."
    bash ./scripts/backup-postgres-s3.sh
    exit 0
    ;;
  setup-backup-cron)
    echo "==> Memasang jadwal cron backup harian PostgreSQL -> S3 (02:00 WIB / 19:00 UTC)..."
    chmod +x ./scripts/backup-postgres-s3.sh
    APP_DIR="$(pwd)"
    LOG_FILE="${APP_DIR}/pawsnora-backup.log"
    CRON_CMD="0 19 * * * cd ${APP_DIR} && /usr/bin/env bash ./scripts/backup-postgres-s3.sh >> ${LOG_FILE} 2>&1"
    (crontab -l 2>/dev/null | grep -v "backup-postgres-s3.sh"; echo "${CRON_CMD}") | crontab -
    echo "    Cron backup aktif! Log disimpan di: ${LOG_FILE}"
    echo "    Cek jadwal dengan: crontab -l"
    exit 0
    ;;
  demo)
    echo "==> Mengisi data demo..."
    dc --profile tools run --rm --build migrator "pnpm --filter @petcare/api prisma:seed:demo"
    exit 0
    ;;
  *)
    echo "Mode tidak dikenal: $MODE"
    echo "Gunakan salah satu: all | migrate | api | web | env | whatsapp | backup | setup-backup-cron | demo"
    exit 1
    ;;
esac

echo "==> Membersihkan image Docker lama yang tidak terpakai..."
docker image prune -f

echo "==> Status container:"
dc ps

echo "==> Pengecekan health readiness (internal container api):"
READY_OK=0
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if dc exec -T api node -e "fetch('http://127.0.0.1:3001/api/v1/health/ready').then(async (r) => { const body = await r.text(); console.log(body); process.exit(r.ok ? 0 : 1); }).catch(() => process.exit(1))"; then
    READY_OK=1
    break
  fi
  sleep 2
done
if [ "$READY_OK" -ne 1 ]; then
  echo "ERROR: Health readiness API gagal setelah 20 detik. Periksa log: docker logs pawsnora-api --tail 100"
  exit 1
fi
