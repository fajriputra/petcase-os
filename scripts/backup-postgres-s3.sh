#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# Pawsnora — Backup Harian PostgreSQL 16 ke Amazon S3 Privat (Off-Site)
# Menggunakan @aws-sdk/client-s3 yang sudah terpasang di container `pawsnora-api`
# sehingga tidak perlu memasang awscli tambahan di host Ubuntu EC2.
#
# Penggunaan manual (dari folder ~/pawsnora):
#   ./scripts/backup-postgres-s3.sh
# Pasang cron harian otomatis (02:00 WIB / 19:00 UTC):
#   ./scripts/deploy-ec2.sh setup-backup-cron
# =============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${PROJECT_DIR}"

ENV_FILE="${PROJECT_DIR}/.env.prod"
COMPOSE_FILE="${PROJECT_DIR}/infrastructure/docker/docker-compose.prod.yml"

if [ ! -f "${ENV_FILE}" ]; then
  echo "ERROR: File ${ENV_FILE} tidak ditemukan."
  exit 1
fi

read_env_val() {
  local key="$1"
  local line val
  line="$(grep -E "^[[:space:]]*${key}=" "${ENV_FILE}" | tail -n 1 || true)"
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

BACKUP_RETENTION_DAYS="$(read_env_val BACKUP_RETENTION_DAYS)"
STORAGE_BUCKET="$(read_env_val STORAGE_BUCKET)"

RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
DUMP_FILENAME="petcare_os_${TIMESTAMP}.sql.gz"
TMP_DUMP="/tmp/${DUMP_FILENAME}"
S3_PREFIX="backups/postgres/"
S3_KEY="${S3_PREFIX}${DUMP_FILENAME}"

cleanup() {
  rm -f "${TMP_DUMP}"
}
trap cleanup EXIT

echo "==> [1/3] Menjalankan pg_dump terkompresi dari pawsnora-postgres..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T postgres \
  pg_dump -U petcare_owner -d petcare_os --no-owner --no-acl --format=plain \
  | gzip -9 > "${TMP_DUMP}"

if [ ! -s "${TMP_DUMP}" ]; then
  echo "ERROR: Hasil backup kosong — dibatalkan."
  exit 1
fi

DUMP_SIZE="$(du -h "${TMP_DUMP}" | cut -f1)"
echo "    Ukuran arsip: ${DUMP_SIZE} (${DUMP_FILENAME})"

echo "==> [2/3] Mengunggah arsip ke S3 bucket ${STORAGE_BUCKET}/${S3_KEY}..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T \
  -w /app/apps/api \
  -e S3_BACKUP_KEY="${S3_KEY}" \
  -e S3_BACKUP_PREFIX="${S3_PREFIX}" \
  -e BACKUP_RETENTION_DAYS="${RETENTION_DAYS}" \
  api node -e '
    const fs = require("node:fs");
    const { S3Client, PutObjectCommand, ListObjectsV2Command, DeleteObjectCommand } = require("@aws-sdk/client-s3");
    (async () => {
      const chunks = [];
      for await (const chunk of process.stdin) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      if (body.length === 0) throw new Error("Buffer backup kosong");

      const client = new S3Client({
        region: process.env.STORAGE_REGION || "ap-southeast-2",
        endpoint: process.env.STORAGE_ENDPOINT || undefined,
        forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE === "true",
        credentials: {
          accessKeyId: process.env.STORAGE_ACCESS_KEY_ID,
          secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY,
        },
      });
      const Bucket = process.env.STORAGE_BUCKET;
      const Key = process.env.S3_BACKUP_KEY;
      await client.send(new PutObjectCommand({
        Bucket,
        Key,
        Body: body,
        ContentType: "application/gzip",
        ServerSideEncryption: "AES256",
      }));
      console.log(`    Upload S3 berhasil: s3://${Bucket}/${Key} (${body.length} bytes)`);

      const keepDays = Math.max(1, Number(process.env.BACKUP_RETENTION_DAYS || 14));
      const cutoff = Date.now() - keepDays * 86400 * 1000;
      const listed = await client.send(new ListObjectsV2Command({
        Bucket,
        Prefix: process.env.S3_BACKUP_PREFIX,
      }));
      let pruned = 0;
      for (const obj of listed.Contents || []) {
        if (!obj.Key || !obj.LastModified) continue;
        if (obj.LastModified.getTime() < cutoff) {
          await client.send(new DeleteObjectCommand({ Bucket, Key: obj.Key }));
          pruned += 1;
        }
      }
      console.log(`==> [3/3] Pembersihan retensi (${keepDays} hari): ${pruned} arsip lama dihapus.`);
    })().catch((err) => {
      console.error("Backup S3 gagal:", err);
      process.exit(1);
    });
  ' < "${TMP_DUMP}"

echo "==> Backup PostgreSQL ke S3 selesai dengan aman."
