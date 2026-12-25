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
    echo "==> Menyiapkan schema PostgreSQL evolution_api & menyalakan Evolution API v2..."
    dc exec -T postgres psql -U petcare_owner -d petcare_os -c "CREATE SCHEMA IF NOT EXISTS evolution_api;"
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
    CRON_CMD="0 19 * * * cd $(pwd) && /usr/bin/env bash ./scripts/backup-postgres-s3.sh >> /var/log/pawsnora-backup.log 2>&1"
    (crontab -l 2>/dev/null | grep -v "backup-postgres-s3.sh"; echo "${CRON_CMD}") | crontab -
    echo "    Cron backup aktif! Cek dengan: crontab -l"
    exit 0
    ;;
  demo)
    echo "==> Mengisi data demo..."
    dc --profile tools run --rm --build migrator pnpm --filter @petcare/api prisma:seed:demo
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

echo "==> Pengecekan health readiness:"
sleep 3
curl -s http://127.0.0.1/api/v1/health/ready || true
echo ""
