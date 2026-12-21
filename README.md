# PetCare OS — Monorepo & Panduan Pengembangan

**PetCare OS** adalah platform SaaS modular multi-tenant untuk bisnis hewan peliharaan dan layanan kesehatan veteriner (Petshop, Grooming, Boarding, Praktik Dokter Hewan, Klinik Hewan, Rumah Sakit Hewan, dan Grup Multi-Cabang).

---

## 1. Struktur Monorepo

```text
petcare-os/
├── apps/
│   ├── api/                 # Backend NestJS Modular Monolith (TypeScript strict, Prisma 7, BullMQ, S3/R2, Pino)
│   └── web/                 # Frontend Next.js App Router (TypeScript strict, Tailwind CSS, TanStack Query/Table, Zustand)
├── packages/
│   ├── config/              # Konfigurasi bersama TypeScript strict & ESLint 9 flat config
│   ├── types/               # Kontrak tipe snake_case bersama (envelope, 46 error.sub_code, health)
│   └── shared/              # Validasi environment Zod, validator Decimal-as-string, konstanta antrean BullMQ
├── infrastructure/
│   └── docker/              # docker-compose.yml (PG 16, Redis BullMQ/Cache, MinIO S3, Mailpit), SQL init, Dockerfiles
├── docs/
│   ├── adr/                 # 14 Architecture Decision Records (ACCEPTED: ADR-0001..0014)
│   ├── analysis/            # Audit arsitektur, keamanan, risiko, ERD & tinjauan database
│   ├── api/                 # OPENAPI.yaml (306 operasi), API-ERROR-CATALOG, API-PERMISSION-MATRIX, API-EVENTS
│   ├── ui/                  # IA, Role Navigation Matrix, 73 Page Inventory, Component Spec, 13 User Flows
│   └── backlog/             # Peta jalan milestone M0-M7, 16 Epics, 42 User Stories, Technical Tasks, MVP Scope
├── .github/workflows/ci.yml # Pipeline CI (Prisma validate, OpenAPI lint, lint, typecheck, test, build)
├── schema.prisma            # Single source of truth skema database (161 model, 59 enum, 100% snake_case DB)
└── .env.example             # Template environment variables
```

---

## 2. Prasyarat Pengembangan

- **Node.js 24 LTS** (`>=24.0.0 <25.0.0` — sesuai `ADR-0012`)
- **pnpm** (`>=10.0.0` via `corepack enable`)
- **Docker & Docker Compose** (untuk PostgreSQL 16 LTS, Redis BullMQ + Cache, MinIO S3 lokal, dan Mailpit)

---

## 3. Pengaturan Awal (Quickstart)

1. **Salin template environment:**
   ```bash
   cp .env.example .env
   ```
   - Untuk produksi/staging awal, `STORAGE_PROVIDER=CLOUDFLARE_R2` (target default sesuai `ADR-0007`).
   - Untuk pengembangan lokal menggunakan Docker MinIO, ubah ke `STORAGE_PROVIDER=MINIO_LOCAL` (lihat contoh di `.env.example`).

2. **Jalankan layanan infrastruktur lokal via Docker Compose:**
   ```bash
   docker compose -f infrastructure/docker/docker-compose.yml up -d
   ```
   Layanan yang berjalan:
   - PostgreSQL 16 LTS: `localhost:5433` (database `petcare_os`, peran aplikasi `petcare_app` dengan `NOBYPASSRLS`, ekstensi `btree_gist` & `pg_trgm`; menggunakan port host `5433` agar tidak bentrok dengan PostgreSQL native `5432`)
   - Redis BullMQ (`AOF + noeviction`): `localhost:6379`
   - Redis Cache (`allkeys-lru`): `localhost:6380`
   - MinIO S3-Compatible: API `http://localhost:9000` | Console `http://localhost:9001` (bucket privat `petcare-os-private`)
   - Mailpit SMTP UI: `http://localhost:8025`

3. **Instal dependensi, jalankan migrasi `M00`–`M07`, seed `M08`, dan verifikasi RLS:**
   ```bash
   pnpm install
   pnpm prisma:validate
   pnpm prisma:generate
   pnpm prisma:migrate:deploy
   pnpm prisma:seed
   pnpm prisma:verify
   ```

4. **Jalankan server pengembangan:**
   ```bash
   # Terminal 1 — Backend API (http://localhost:3001/api/v1)
   pnpm dev:api

   # Terminal 2 — Frontend Web (http://localhost:3000)
   pnpm dev:web
   ```

5. **Verifikasi endpoint kesehatan (Health Check):**
   - Liveness: `GET http://localhost:3001/api/v1/health/live`
   - Readiness (PostgreSQL, Redis BullMQ, Redis Cache, Object Storage S3/R2): `GET http://localhost:3001/api/v1/health/ready`

---

## 4. Perintah Kualitas & Pengujian

```bash
pnpm lint               # ESLint seluruh monorepo
pnpm format:check       # Cek format Prettier
pnpm typecheck          # TypeScript strict typecheck seluruh workspace
pnpm test               # Seluruh unit & integration tests (Vitest + Jest/Supertest)
pnpm test:unit          # Khusus unit tests
pnpm test:integration   # Khusus integration tests HTTP (apps/api)
pnpm build              # Build packages/types, packages/shared, apps/api, apps/web
pnpm prisma:validate       # Validasi schema.prisma dengan Prisma 7
pnpm prisma:migrate:deploy # Terapkan seluruh migrasi M00-M07 ke PostgreSQL 16
pnpm prisma:migrate:status # Cek status migrasi database
pnpm prisma:seed           # Jalankan seed referensi idempoten M08 (mata uang, negara, spesies/ras, 92 izin, 3 plan)
pnpm prisma:verify         # Uji live RLS lintas-tenant, FK MATCH SIMPLE, constraint & trigger immutability di PG 16
pnpm openapi:lint          # Validasi docs/api/OPENAPI.yaml dengan Redocly CLI
```

---

## 5. Dokumen Arsitektur Referensi

- Aturan kerja & batasan: `CLAUDE.md` & `SESSION-HANDOFF.md`
- Konteks produk & ruang lingkup: `00-PROJECT-CONTEXT.md`
- Arsitektur data & skema Prisma: `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `SCHEMA-COVERAGE.md`
- Kontrak REST API & OpenAPI: `03-API-CONTRACT.md`, `docs/api/OPENAPI.yaml`
- Arsitektur UI/UX & wireframe: `04-UI-UX-WIREFRAMES.md`, `docs/ui/`
- Backlog & milestone Fase 6: `docs/backlog/PRODUCT-ROADMAP.md`, `docs/backlog/MVP-SCOPE.md`
- Keputusan arsitektur (14 ADR `ACCEPTED`): `docs/adr/README.md`
