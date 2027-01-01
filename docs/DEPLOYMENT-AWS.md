# Panduan Lengkap Perintah Deploy & Operasional AWS EC2 (Satu File)

Panduan ringkas berisi seluruh perintah dari **setup server pertama kali**, **update/deploy setiap ada perubahan**, **pasang domain HTTPS**, **auto-prune mingguan**, hingga **backup & troubleshooting**.

---

## 1. Masuk SSH ke Server AWS EC2 (Dari PowerShell Windows)

```powershell
ssh -i "C:\Users\fajri.putra\Downloads\<nama-file-key>.pem" ubuntu@<IP_PUBLIK_EC2>
```

Jika muncul error **`WARNING: UNPROTECTED PRIVATE KEY FILE / Permissions are too open`** di Windows, jalankan dulu 2 baris ini lalu ulangi `ssh`:

```powershell
icacls "C:\Users\fajri.putra\Downloads\<nama-file-key>.pem" /inheritance:r
icacls "C:\Users\fajri.putra\Downloads\<nama-file-key>.pem" /grant:r "$($env:USERNAME):(R)"
```

---

## 2. Setup Awal Server EC2 Baru (Cukup Sekali Saat Server Baru Dibuat)

### 2A. Pasang Swap Memory 4 GB (Wajib untuk `t3.small` RAM 2 GiB)
```bash
sudo fallocate -l 4G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

### 2B. Install Docker, Docker Compose & Git
```bash
sudo apt-get update && sudo apt-get install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
docker --version && docker compose version
```

*(Alternatif bila `get.docker.com` belum mendukung versi Ubuntu terbaru: `sudo apt-get install -y docker.io docker-compose-v2`)*

### 2C. Clone Repository & Buat File `.env.prod`
```bash
git clone https://github.com/fajriputra/petcase-os.git pawsnora
cd ~/pawsnora
cp .env.prod.example .env.prod
```

Generate password & secret acak (salin hasilnya ke `.env.prod` lewat `nano .env.prod`):
```bash
echo "POSTGRES_OWNER_PASSWORD=$(openssl rand -hex 24)"
echo "POSTGRES_APP_PASSWORD=$(openssl rand -hex 24)"
echo "JWT_ACCESS_SECRET=$(openssl rand -hex 48)"
echo "CREDENTIAL_ENCRYPTION_KEY_BASE64=$(openssl rand -base64 32)"
```

### 2D. Nyalakan Database, Jalankan Migrasi + Seed, lalu Nyalakan Semua Layanan
```bash
cd ~/pawsnora

# 1. Jalankan PostgreSQL 16 & Redis dulu (membuat role petcare_app NOBYPASSRLS & ekstensi)
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod up -d postgres redis-bullmq redis-cache

# 2. Jalankan migrasi Prisma + seed katalog awal (mata uang, negara, spesies, izin, paket)
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod --profile tools run --rm --build migrator

# 3. Build & nyalakan API, Web, dan Caddy
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod up -d --build

# 4. (Opsional) Isi akun & data demo
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod --profile tools run --rm migrator pnpm --filter @petcare/api prisma:seed:demo

# 5. Cek seluruh container & health readiness
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod ps
curl -s http://127.0.0.1/api/v1/health/ready
```

### 2E. Pasang Pembersihan Otomatis Docker Mingguan (Cron Job — Cukup Sekali)
Menghapus image tidak terpakai & cache build > 7 hari setiap Minggu jam 03:00 (aman, tidak pernah menyentuh volume database/Redis):
```bash
(crontab -l 2>/dev/null | grep -v "docker image prune"; echo "0 3 * * 0 /usr/bin/docker image prune -f && /usr/bin/docker builder prune -f --filter until=168h >> \$HOME/docker-prune.log 2>&1") | crontab -
crontab -l
```

---

## 3. Alur Update Setiap Kali Ada Perubahan Kode

### Langkah A — Di Laptop Windows (Push ke GitHub)
```powershell
git status
git add .
git commit -m "feat: deskripsi perubahan"
git push origin main
```

### Langkah B — Di Server AWS EC2 (Cara Paling Cepat Menggunakan Skrip Bantu)
Masuk SSH ke EC2 lalu masuk folder `~/pawsnora`:
```bash
cd ~/pawsnora
```

Pilih 1 perintah sesuai jenis perubahan Anda:

| Kondisi Perubahan | Perintah 1 Baris di EC2 |
|---|---|
| **Update normal (API & Web)** | `./scripts/deploy-ec2.sh` |
| **Ada perubahan `schema.prisma` / migrasi DB baru** | `./scripts/deploy-ec2.sh migrate` |
| **Hanya ubah Backend (`apps/api`)** | `./scripts/deploy-ec2.sh api` |
| **Hanya ubah Frontend (`apps/web`)** | `./scripts/deploy-ec2.sh web` |
| **Hanya ubah API key di `.env.prod`** *(CoolPay, Resend, Gemini, Expo Push, Google, dll.)* | `./scripts/deploy-ec2.sh env` |
| **Aktifkan / update Evolution API v2 (WhatsApp Scan QR)** | `./scripts/deploy-ec2.sh whatsapp` |
| **Isi ulang data demo** | `./scripts/deploy-ec2.sh demo` |

*(Atau versi manual tanpa skrip:)*
```bash
cd ~/pawsnora
git pull origin main
# (Opsional jika ada migrasi baru):
# docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod --profile tools run --rm --build migrator
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod up -d --build
docker image prune -f
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod ps
curl -s http://127.0.0.1/api/v1/health/ready
```

---

## 4. Upgrade ke Domain + HTTPS Otomatis (Setelah Beli Domain di Hostinger)

1. Di Hostinger DNS Zone, buat **`A Record`**:
   - Host: `@` → Points to: `<IP_PUBLIK_EC2>`
   - *(Opsional)* Host: `www` → Points to: `<IP_PUBLIK_EC2>`
2. Edit `.env.prod` di EC2 (`nano ~/pawsnora/.env.prod`) dan ubah bagian berikut:
   ```env
   SITE_ADDRESS=pawsnora.com
   WEB_BASE_URL=https://pawsnora.com
   APP_PUBLIC_URL=https://pawsnora.com
   CORS_ORIGINS=https://pawsnora.com
   NEXT_PUBLIC_API_BASE_URL=https://pawsnora.com/api/v1
   NEXT_PUBLIC_SITE_URL=https://pawsnora.com
   COOKIE_SECURE=true
   WEBAUTHN_RP_ID=pawsnora.com
   WEBAUTHN_ORIGIN=https://pawsnora.com
   ```
3. Rebuild Web dan restart API & Caddy (Caddy akan otomatis menerbitkan sertifikat SSL Let's Encrypt):
   ```bash
   cd ~/pawsnora
   docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod up -d --build web api caddy
   ```

### 4B. URL Webhook Pihak Ketiga (Produksi)

| Integrasi | URL Webhook yang Didaftarkan | Catatan Autentikasi |
|---|---|---|
| **CoolPay** *(Dashboard CoolPay → Integrasi → Callback)* | `https://pawsnora.com/api/v1/webhooks/payments/coolpay` | Header `X-CoolPay-Signature: sha256=<hex>` diverifikasi otomatis terhadap `COOLPAY_WEBHOOK_SECRET` |
| **Biteship** *(Dashboard Biteship → Webhooks)* | `https://pawsnora.com/api/v1/webhooks/shipping/biteship?token=<BITESHIP_WEBHOOK_SECRET>` | Probe registrasi `POST` body kosong membalas `200 OK`; seluruh event `order.status`/`order.waybill_id`/`order.price` diverifikasi ketat via `?token=` (wajib sama dengan `BITESHIP_WEBHOOK_SECRET` di `.env.prod`) |

---

## 5. Monitoring, Logs & Backup Database PostgreSQL

### Cek Status & Log Real-time
```bash
cd ~/pawsnora
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod ps -a
docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod logs -f --tail=50 api web caddy
```

### Cek Pemakaian Disk & RAM Server
```bash
df -h
free -h
docker system df
```

### Backup Database PostgreSQL (Manual ke File `.sql.gz`)
```bash
mkdir -p ~/backups
docker exec pawsnora-postgres pg_dump -U petcare_owner -d petcare_os | gzip > ~/backups/petcare_os_$(date +%Y%m%d_%H%M%S).sql.gz
ls -lh ~/backups
```

### Restore Database dari Backup
```bash
gunzip -c ~/backups/<nama-file-backup>.sql.gz | docker exec -i pawsnora-postgres psql -U petcare_owner -d petcare_os
```
