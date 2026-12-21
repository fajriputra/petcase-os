# PetCare OS — Daftar Technical Tasks Eksekusi (Fase 6)

- **Tujuan:** Memecah seluruh Epics MVP (`EP-01`–`EP-13`) menjadi tugas teknis konkret per lapisan (**Database/Prisma 7**, **Backend NestJS**, **Worker BullMQ/Outbox**, **Frontend Next.js + TanStack Query/Table + Zustand**, serta **QA/Security/CI**) siap dieksekusi mulai Fase 7–9.
- **Konvensi Kode Tugas:** `TT-DB-*` (Database/SQL), `TT-BE-*` (Backend NestJS), `TT-WK-*` (Worker/Async), `TT-FE-*` (Frontend Next.js), `TT-QA-*` (QA/Security/DevOps).

---

## 1. Milestone M0 — Fondasi Repositori, Prisma 7, RLS & CI (`EP-01` | `P0`)

| ID Task | Lapisan | Deskripsi Tugas Teknis | Estimasi | Dependensi | Kriteria Selesai Teknis |
|---|---|---|---:|---|---|
| `TT-DEV-01` | DevOps | Inisialisasi monorepo (pnpm workspace / Turborepo): `apps/api` (NestJS), `apps/web` (Next.js App Router), `packages/api-client` (codegen OpenAPI), `packages/shared-types`; Node.js `24 LTS`, TypeScript `strict: true`, ESLint boundary rules (`ADR-0001`). | `M` | — | `pnpm lint`, `typecheck`, & `build` lulus bersih; impor lintas modul internal diblokir ESLint. |
| `TT-DEV-02` | DevOps | Buat `docker-compose.yml` pengembangan lokal: PostgreSQL 16 LTS, Redis khusus BullMQ (`appendonly yes`, `maxmemory-policy noeviction`), Redis cache terpisah, MinIO (S3 lokal), & Mailpit (SMTP lokal) + validasi env via Zod. | `S` | `TT-DEV-01` | `docker compose up` sehat dalam <30 detik; endpoint `/health/live` & `/health/ready` mengembalikan `200`. |
| `TT-DB-01` | Database | Konfigurasi Prisma 7 (`prisma.config.ts`, `provider = "prisma-client"`, `@prisma/adapter-pg`), pecah `schema.prisma` (161 model, 59 enum) ke 15+ file di `prisma/schema/`, dan hasilkan migrasi dasar `M01_prisma_schema`. | `M` | `TT-DEV-02` | `prisma validate` & `prisma migrate deploy` lulus 100% di PG 16 kosong; `0` tabel/kolom non-`snake_case`. |
| `TT-DB-02` | Database | Tulis & uji migrasi raw SQL pendamping `M00` & `M02`–`M08` (`02-PRISMA-SCHEMA.md`): ekstensi `btree_gist`/`pg_trgm`, composite FK `MATCH SIMPLE`, 4 `UNIQUE NULLS NOT DISTINCT`, 9+ partial unique index (termasuk `is_active_claim`), exclusion constraint `appointment_resources`, `CHECK`, indeks GIN trigram, peran `petcare_app (NOBYPASSRLS)`, `REVOKE UPDATE, DELETE` pada seluruh tabel append-only (termasuk `loyalty_point_ledgers`), & RLS pada seluruh 148 tabel tenant/hybrid + seed referensi global (`M08`). | `XL` | `TT-DB-01` | Uji integrasi PG 16 membuktikan: (1) query tanpa `SET LOCAL` → 0 baris, (2) `UPDATE`/`DELETE` pada `audit_logs`/`stock_movements`/`loyalty_point_ledgers` oleh `petcare_app` ditolak DB (`permission denied`). |
| `TT-BE-01` | Backend | Implementasikan `PrismaService` (`@prisma/adapter-pg`), `TransactionContext.withTenantContext(orgId)` (`SET LOCAL app.current_organization_id`), & `withSystemAuthContext()` terbatas untuk autentikasi. | `M` | `TT-DB-02` | Seluruh operasi tenant berjalan dalam transaksi ber-`SET LOCAL`; `PgBouncer` *transaction-pooling safe*. |
| `TT-BE-02` | Backend | Implementasikan **Pipeline Guard 8-Tahap Default-Deny** (`AuthenticationGuard`, `PrincipalSurfaceGuard`, `TenantMembershipGuard`, `EntitlementGuard`, `BranchScopeGuard`, `RbacPermissionGuard`, `ResourcePolicyService`, `TenantDbContext`), `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`, interceptor `snake_case` & `Decimal`-as-string, serta Global Exception Filter (46 `error.sub_code`). | `L` | `TT-BE-01` | Route tanpa dekorator otomatis gagal-tertutup; field tak dikenal → `400`; payload error 100% sesuai `API-ERROR-CATALOG.md`. |
| `TT-BE-03` | Backend | Implementasikan `IdempotencyInterceptor` (`idempotency_records`, SHA-256 `request_hash`, kunci *in-flight* `409 IDEMPOTENCY_IN_PROGRESS` + `Retry-After`) dan utilitas `DocumentSequenceService` (`SELECT ... FOR UPDATE`). | `M` | `TT-BE-01` | Replay kunci sama + payload sama → respons identik; payload berbeda → `409 IDEMPOTENCY_CONFLICT`. |
| `TT-DEV-03` | CI/CD | Setup CI GitHub Actions: `prisma validate`, `@redocly/cli lint docs/api/OPENAPI.yaml`, generasi klien TS OpenAPI + cek *zero drift*, unit/integration test PG 16, & build. | `M` | `TT-BE-02` | PR gagal otomatis bila DTO/OpenAPI/FE client tidak sinkron. |
| `TT-FE-01` | Frontend | Inisialisasi Next.js App Router + Tailwind/Design Tokens + i18n (`id`/`en`) + **TanStack Query** (`tenantQueryKey` helper + global error handler 46 `sub_code` + auto-refresh `401` modal) + **TanStack Table** (`DataTable` headless) + **Zustand** (`uiShellStore`, `unsavedGuardStore`) + URL-bound `AppShell` (`/org/[orgSlug]/branch/[branchCode]/*`). | `L` | `TT-DEV-03` | 2 tab browser di cabang berbeda mengirim header `X-Branch-Id` terpisah 100%; `queryClient.clear()` terpanggil saat logout/pindah org. |

---

## 2. Milestone M1 — Identitas, Multi-Cabang, RBAC, Langganan & Infra File/Outbox (`EP-02`, `EP-03` | `P0`)

| ID Task | Lapisan | Deskripsi Tugas Teknis | Estimasi | Dependensi | Kriteria Selesai Teknis |
|---|---|---|---:|---|---|
| `TT-BE-04` | Backend | Modul `Auth`: Register (auto-session) / Login Argon2id, Dual Transport (`HttpOnly Cookie + X-CSRF-Token` & `Bearer`), Progressive Lockout, Refresh Token Family Rotation (+ `Origin` & CSRF di `/auth/refresh`), Forgot/Reset Password, TOTP MFA (`enroll`/`confirm`/`verify`), izin efektif pada `/me/organizations`, `can_create_organization` pada `/me`, & Redis revocation cache. | `L` | `TT-BE-02` | Seluruh skenario `US-002` lulus; replay refresh token mencabut seluruh `token_family_id`. |
| `TT-BE-04B` | Backend | Layanan Email Transaksional (`MailService` SMTP/Mailpit + `AccountEmailService`): verifikasi email (`POST /auth/verify-email`, `POST /auth/resend-verification`, token hash SHA-256 sekali pakai di Redis, kunci aksi sensitif `403 EMAIL_VERIFICATION_REQUIRED`), pengiriman email reset kata sandi, & email aktivasi undangan staf (`72j`). | `M` | `TT-BE-04` | Seluruh skenario `US-002B` lulus; staf undangan baru dapat menetapkan kata sandi & login. |
| `TT-BE-05` | Backend | Modul `Organization` & `Branch`: `POST /organizations` (provisioning ACID 7 `BusinessType`), CRUD Cabang (`limit.max_branches`, koordinat/wilayah/darurat), Departemen, **`BranchOperatingHour` (`GET/PUT /operating-hours`), `BranchHoliday` (`GET/POST/DELETE /holidays`), & `PUT /static-qris`**. | `L` | `TT-BE-04` | Seluruh endpoint Modul 1 + 6 endpoint Paket 1A lulus; `limit.max_branches` ditegakkan transaksional. |
| `TT-BE-06` | Backend | Modul `RBAC`, `Subscription` & `PlatformAdmin`: Membership invite (`limit.max_staff`), `PUT /branches` & `PUT /roles` (anti-eskalasi & null-safe unique), proteksi `Role.is_system`, Subscription/Entitlement (`14` feature codes, `ADR-0014` lapse read-only), serta `/platform/access-grants` & `diagnostics` (`METADATA_ONLY`). | `L` | `TT-BE-05` | `403 PRIVILEGE_ESCALATION_DENIED`, `422 SYSTEM_ROLE_IMMUTABLE`, `403 CLINICAL_CONTENT_REDACTED`, & invalidasi Redis instan lulus uji. |
| `TT-BE-07` | Backend | Modul `FileStorage`: Thin S3 Adapter (`MINIO_LOCAL \| CLOUDFLARE_R2 \| AWS_S3_JAKARTA`), `/files/upload-url`, `/confirm`, `/download-url` (TTL 60–300d + `MedicalAccessLog`), `DELETE` (`422 FINALIZED_FILE_LOCKED`), blokir upload ke `ENCOUNTER` final. | `M` | `TT-BE-05` | Prefix tenant wajib `org/{org_id}/...`; file berbahaya ditolak `422 UNSUPPORTED_OR_UNSAFE_FILE`. |
| `TT-WK-01` | Worker | Proses Worker terpisah (`apps/worker`): `OutboxRelayWorker` (`FOR UPDATE SKIP LOCKED`), konfigurasi 3 jalur BullMQ (`petcare.critical`, `default`, `bulk`), worker pemindaian *magic-byte*/malware/EXIF untuk `FileAsset(QUARANTINED)`, & cron pembersihan berkas yatim >24 jam + sesi kedaluwarsa. | `L` | `TT-BE-07` | Event di `outbox_events` tersalurkan idempoten (`jobId = event.id`); setiap worker memakai `withTenantContext`. |
| `TT-BE-08` | Backend | Modul `MasterCatalogs`: Species/Breed/Currency global + Diagnosis, ObservationType, Procedure, Service, Resource + Availability, UoM, ProductCategory, TaxRate bertanggal efektif. | `M` | `TT-BE-06` | RLS hibrida bekerja pada katalog global vs kustom tenant. |
| `TT-FE-02` | Frontend | Bangun halaman `PG-01`–`PG-16`, `PG-69`, `PG-70` (Auth/MFA, Onboarding 7 Tipe Bisnis, Org/Branch/Jam Operasional/QRIS Statis, `StaffBranchRoleMatrix` + penyederhanaan cabang tunggal, Roles, Subscription, Catalogs, Platform Break-Glass, `PrivateFileUploader`/`Viewer`). | `XL` | `TT-FE-01`, `TT-BE-08` | Seluruh form memakai skema Zod `snake_case` dari OpenAPI; single-branch otomatis menciutkan Branch Switcher. |
| `TT-QA-01` | QA/Sec | **Gerbang Wajib Lintas-Tenant M1:** Suite uji integrasi otomatis menyerang seluruh endpoint M1 dari Org B → Org A (`404` + `AuditLog(DENIED)`), Cabang B → Cabang A (`403`), eskalasi peran (`403`), dan uji E2E multi-tab Playwright (`AR-36`). | `M` | `TT-FE-02` | **100% lulus sebelum M2 boleh dimulai.** |

---

## 3. Milestone M2 — CRM Pelanggan, Pasien 360, Penjadwalan & Antrean (`EP-04`, `EP-05` | `P1`)

| ID Task | Lapisan | Deskripsi Tugas Teknis | Estimasi | Dependensi | Kriteria Selesai Teknis |
|---|---|---|---:|---|---|
| `TT-BE-09` | Backend | Modul `Customer` & `Patient`: CRUD Pelanggan (`pg_trgm`, `DocumentSequence`), `pseudonymize`, CRUD Hewan + `PetOwner` bertanggal efektif, alergi/kondisi dengan `DataProvenance`, berat badan, mikrocip, foto, & `GET /pets/:id/timeline` (`MedicalAccessLog`). | `L` | `TT-QA-01` | Seluruh skenario `US-010` & `US-011` lulus; transfer pemilik mempertahankan 100% histori. |
| `TT-BE-10` | Backend | Modul `Scheduling` & `Queue`: `POST /appointments` (validasi `BranchOperatingHour`, `ResourceAvailability`, `btree_gist` → `409 BOOKING_CONFLICT`), seluruh transisi berversi (`confirm`/`check-in`/`reschedule`/`cancel`/`no-show`/`complete`), & `QueueTicket` harian lokal cabang. | `M` | `TT-BE-09` | Uji konkuren booking 10 thread → nol tumpang-tindih resource. |
| `TT-FE-03` | Frontend | Bangun halaman `PG-18`–`PG-25` (Pelanggan + modal ketik-kode Pseudonimisasi, `PatientHeader` persisten + `ProvenanceBadge`, Pasien 360 + `MedicalTimeline`, Kalender Multi-Resource + pemulihan `409 BOOKING_CONFLICT`, Papan Antrean Walk-In). | `L` | `TT-BE-10` | Target sentuh tablet `>=44px`; pencarian `pg_trgm` debounced 300ms + cursor pagination. |

---

## 4. Milestone M3 — Klinis Veteriner: SOAP, Finalisasi & Amandemen (`EP-06` | `P1`)

| ID Task | Lapisan | Deskripsi Tugas Teknis | Estimasi | Dependensi | Kriteria Selesai Teknis |
|---|---|---|---:|---|---|
| `TT-BE-11` | Backend | Modul `Clinical`: Encounter CRUD, `PATCH /draft` (`version`), sub-rekam (`observations`, `diagnoses`, `treatment-plans`, `procedures`), `submit-review`, `void` (pra-finalisasi saja), **`finalize` atomik (`Idempotency-Key`, `attestation`, kunci `FileAsset`, `OutboxEvent` bebas SOAP)**, **`amendments` append-only (`Idempotency-Key`)**, Vaksinasi, Informed Consent + `ConsentSignature`, Rujukan, & Ringkasan Pulang. | `XL` | `TT-BE-10` | Seluruh aturan `ADR-0005` & `US-014`–`US-016` lulus uji; 0 kebocoran SOAP di `OutboxEvent`/`AuditLog`. |
| `TT-FE-04` | Frontend | Bangun `PG-26`–`PG-31`: `EncounterSOAPEditor`, `clinicalDraftStore` (Zustand per-tab `sessionStorage`), modal resolusi konflik `409 STALE_VERSION`, modal atestasi Finalisasi 2-langkah, `AmendmentDiffDrawer` berdampingan + lampiran ke `MEDICAL_AMENDMENT`, penangkapan Consent, & cetak A4 Vaksin/Rujukan/Pulang (`PrintTemplateShell`). | `XL` | `TT-BE-11` | Uji E2E: konflik autosave 2 tab tidak menghapus teks lokal; pasca-finalisasi seluruh input & upload `ENCOUNTER` terkunci. |

---

## 5. Milestone M4 — Inventaris, Pengadaan & Farmasi FEFO (`EP-07`, `EP-08` | `P1`)

| ID Task | Lapisan | Deskripsi Tugas Teknis | Estimasi | Dependensi | Kriteria Selesai Teknis |
|---|---|---|---:|---|---|
| `TT-BE-12` | Backend | Modul `Inventory`: Facade tunggal `InventoryService.postMovements()` (penguncian baris terurut anti-deadlock, `StockMovement` + `StockBalance` sinkron), Produk/Varian, Gudang Cabang & Pusat (`CENTRAL_INVENTORY`), Adjustments idempoten, **Blind Stock Opname** (penghilangan server-side `system_quantity`/`variance_quantity`), & Transfer Antar-Cabang (`ship`/`receive` idempoten). | `XL` | `TT-QA-01` | Uji beban konkuren 20 thread → 0 deadlock, 0 stok negatif; DTO blind count 100% menyembunyikan saldo sistem. |
| `TT-BE-13` | Backend | Modul `Procurement`: Suppliers, Purchase Orders (`submit`/`approve`/`send`/`cancel`), Goods Receipts (`receive` idempoten + upsert `ProductBatch`), & Supplier Returns (`ship` idempoten). | `L` | `TT-BE-12` | Penerimaan parsial & retry idempoten lulus 100%. |
| `TT-BE-14` | Backend | Modul `Pharmacy`: `DrugProfile`, `DrugInteractionRule`, `Prescription` (`DRAFT → AUTHORIZED` tanpa potong stok), `Dispensing` FEFO (`confirm` idempoten memanggil `InventoryService`, validasi `BATCH_EXPIRED`/`RECALLED`/`OVER_DISPENSE`, `ControlledMedicineLog` append-only), `MedicationAdministration` (`Idempotency-Key` bersyarat), Expiry Report, & `MedicationRecall`. | `XL` | `TT-BE-11`, `TT-BE-12` | Seluruh skenario `US-020` lulus; `Dispensing(CONFIRMED)` immutable. |
| `TT-FE-05` | Frontend | Bangun `PG-32`–`PG-47`: `StockCountGrid` (`TanStack Table` tanpa kolom sistem saat blind count + `BarcodeScanInput`), PO/GRN+Batch/Retur, `DispensingWorkbench` FEFO + peringatan alergi/interaksi + cetak **Etiket Obat**, `MAR` tablet, Expiry/Recall, & Log Obat Terkendali append-only. | `XL` | `TT-BE-13`, `TT-BE-14` | Inspeksi DOM saat blind opname membuktikan kolom `system_quantity` tidak dirender. |

---

## 6. Milestone M5 — POS, Sesi Kas, Keuangan, QRIS, Promo & Loyalitas (`EP-09`, `EP-10` | `P1`)

| ID Task | Lapisan | Deskripsi Tugas Teknis | Estimasi | Dependensi | Kriteria Selesai Teknis |
|---|---|---|---:|---|---|
| `TT-BE-15` | Backend | Modul `POS` & `Finance`: `CashSession` + `CashMovement`, `Sale` (`complete` idempoten hitung server), `Invoice` (`issue` + `InvoiceLine.isActiveClaim` anti-double-billing, `void` lepas klaim), `Payment` (split allocation, **QRIS Statis & Dinamis `qr_string`/`payment_expires_at`**, **Transfer Manual `proof_file_asset_id` + `POST /payments/:id/verify-manual` idempoten**), `CreditNote`, `Refund` (`CashSession(OPEN)` + `CashMovement(REFUND_PAYOUT)` untuk tunai), & `Expense`. | `XL` | `TT-BE-11`, `TT-BE-12`, `TT-BE-14` | Seluruh skenario `US-021`–`US-024` lulus; `Decimal(20,4)` tepat hingga 4 desimal tanpa float error. |
| `TT-BE-16` | Backend | Adapter Payment Gateway (`Midtrans`/`Xendit` + `MANUAL`) & Endpoint `POST /webhooks/payments/:provider` (`rawBody: true`, timing-safe HMAC, anti-replay timestamp, deduplikasi `PaymentWebhookEvent`, rekonsiliasi nominal/mata uang atomik). | `L` | `TT-BE-15` | Uji replay webhook duplikat, HMAC salah, & selisih nominal lulus 100%. |
| `TT-BE-17` | Backend | Modul `Promo & Loyalty` (`module.loyalty`): CRUD & validasi `PromoVoucher` (`version`, `VoucherRedemption`, kuota total/per-pelanggan), `LoyaltyProgram`, serta `LoyaltyPointLedger` append-only + `POST /customers/:id/loyalty/adjust` idempoten. | `M` | `TT-BE-15` | `VOUCHER_INVALID_OR_EXPIRED`, `VOUCHER_USAGE_LIMIT_REACHED`, & `INSUFFICIENT_LOYALTY_POINTS` lulus uji. |
| `TT-FE-06` | Frontend | Bangun `PG-54`–`PG-59`, `PG-72`, `PG-73`: `POSCheckoutWorkspace` (`posCartStore` Zustand per cabang + shortcut `F2`/`F4`/`F8`/`Esc` + Struk Termal 58/80mm), Sesi Kas & Tutup Shift Selisih, Faktur + `PaymentAllocationDialog` (QRIS Statis/Dinamis + Bukti Transfer + Verifikasi Manual + Nota Kredit/Refund), Manajemen Voucher & Buku Besar Poin. | `XL` | `TT-BE-16`, `TT-BE-17` | Checkout POS 100% bisa dilakukan lewat keyboard + scanner barcode; keranjang tidak bocor antar-cabang. |

---

## 7. Milestone M6 — Grooming, Boarding, Rawat Inap & Bedah (`EP-11`, `EP-12` | `P1`)

| ID Task | Lapisan | Deskripsi Tugas Teknis | Estimasi | Dependensi | Kriteria Selesai Teknis |
|---|---|---|---:|---|---|
| `TT-BE-18` | Backend | Modul `PetServices` (`module.grooming`, `module.boarding`): Grooming Booking/Status/Checklists + foto S3; BoardingFacilityRoom (terisolasi dari RS), Reservation, Check-In (`409 BOARDING_ROOM_OCCUPIED`, `422 INACTIVE_FACILITY_RESOURCE`), Daily Logs, & Check-Out. | `M` | `TT-BE-09`, `TT-BE-15` | Uji konkuren check-in kamar boarding lulus 100%. |
| `TT-BE-19` | Backend | Modul `Hospital` (`module.hospital`): Ward/Room/Bed, Admission, Transfer Tempat Tidur Atomik (`409 BED_ALREADY_OCCUPIED`, `409 PATIENT_ALREADY_ASSIGNED_BED`, `422 INACTIVE_FACILITY_RESOURCE`), Monitorings, Nursing Notes, Doctor Rounds, Handovers, Feeding, Fluid Therapy, Emergency Triage, & Discharge Terminal (`DISCHARGED \| TRANSFERRED \| DECEASED`). | `L` | `TT-BE-11`, `TT-BE-14` | Event `patient.discharged` membawa `outcome_status` secara presisi. |
| `TT-BE-20` | Backend | Modul `Surgery` (`module.surgery`): Schedule, Team (`PUT /team`), Consents, Checklists, `start` (gerbang `ClinicalProtocol` → `422 SURGERY_PREOP_GATE_UNMET`), Anesthesia + Observations, SurgicalNote, Materials (`Idempotency-Key` + `StockMovement(CONSUMPTION)`), Recovery, & **`complete` pembekuan atomik** (`AnesthesiaRecord`/`SurgicalNote`/`FileAsset`). | `L` | `TT-BE-19`, `TT-BE-12` | Pasca `complete`, seluruh catatan anestesi/bedah & file terkunci immutable. |
| `TT-FE-07` | Frontend | Bangun `PG-48`–`PG-53`, `PG-60`–`PG-63`: `WardBedBoard`, Grafik Rawat Inap Tablet + Modal Discharge Outcome, Papan IGD, `SurgeryStepper` 8-Langkah, Grooming Checklists/Foto, & Papan Kamar Boarding Komersial. | `XL` | `TT-BE-18`, `TT-BE-19`, `TT-BE-20` | Responsif optimal di Tablet Lanskap `1024px` (`>=44px` touch target); visual Ward RS jelas berbeda dari Boarding. |

---

## 8. Milestone M7 — Tata Kelola, Integrasi WA/Payment, Webhook, Dasbor & Fase 9 (`EP-13` | `P1`)

| ID Task | Lapisan | Deskripsi Tugas Teknis | Estimasi | Dependensi | Kriteria Selesai Teknis |
|---|---|---|---:|---|---|
| `TT-BE-21` | Backend | Modul `Governance`, `Notification` & `Integration`: Approvals, ClinicalProtocol versions, Incidents + CorrectiveActions, `AuditLog`/`MedicalAccessLog` read-only viewers, **`IntegrationCredential` AES-256-GCM CRUD**, **`TenantWhatsappChannel` (`WHATSAPP_CLOUD_OFFICIAL` + `CUSTOM_WEBHOOK_GATEWAY` + uji kirim)**, `NotificationTemplate` CRUD, & `WebhookEndpoint` + `WebhookDelivery`. | `XL` | `TT-WK-01`, `TT-BE-15` | Secret tidak pernah kembali dalam plaintext; `WHATSAPP_CHANNEL_DISCONNECTED` (`422`) & `WEBHOOK_URL_BLOCKED_SSRF` (`422`) lulus uji. |
| `TT-WK-02` | Worker | Worker Pengiriman Outbound Webhook (DNS resolution + blokir IP SSRF sebelum TCP, tanpa redirect, timeout 5s/10s, HMAC-SHA256, retry eksponensial 8x, circuit breaker 20 gagal) & Worker Notifikasi Multi-Kanal (`IN_APP`/`EMAIL`/`WHATSAPP`/`SMS` idempoten via `idempotency_key`, bercabang pada `outcome_status` discharge). | `L` | `TT-BE-21` | Uji DNS-rebinding/SSRF terhadap `169.254.169.254`/`127.0.0.1`/`::1` terblokir 100%. |
| `TT-FE-08` | Frontend | Bangun `PG-08`, `PG-09`, `PG-17`, `PG-64`–`PG-68`, `PG-71`: **9 Dasbor Peran + Preset 7 Tipe Bisnis + Ringkasan Multi-Cabang**, Kotak Masuk Persetujuan, Protokol, Insiden, Penampil Audit & Medical Access Log append-only, Pusat Integrasi Kredensial + WA Gateway + Templat Notifikasi, & Outbound Webhooks. | `XL` | `TT-BE-21`, `TT-FE-07` | Seluruh 73 halaman (`PG-01`–`PG-73`) berfungsi end-to-end dengan nol panggilan `/reports/*`. |
| `TT-QA-02` | QA/Sec/Ops | **Verifikasi Fase 9:** Suite E2E Playwright (13 alur prioritas), uji beban k6 (POS/dispensing/stock concurrent), uji *restore* backup PostgreSQL 16, pemindaian keamanan OWASP/CSRF/SSRF/XSS/RLS, audit aksesibilitas WCAG 2.1 AA (axe-core), & fasilitasi penandatanganan **4 Gerbang Ahli Pra-Produksi** (`ADR-0005`/`0006`/`0007`/`0014`). | `XL` | `TT-WK-02`, `TT-FE-08` | 100% skenario kritis lulus; seluruh gerbang ahli ditandatangani sebelum produksi. |
