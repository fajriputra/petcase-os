# PetCare OS — Katalog User Stories Terukur (Fase 6)

- **Format Baku Wajib:** Setiap story ditulis menggunakan pola `Sebagai [user role], Saya ingin [capability], Sehingga [business value].`
- **Cakupan:** **42 User Stories** (`US-001` s.d. `US-042`) mencakup seluruh 13 Epics MVP Fase 1 (`P0`/`P1`), 2 Epics Pasca-MVP Fase 2 (`P2`), dan 1 Epic Enterprise (`P3`).

---

## A. Fondasi, Autentikasi, Onboarding, Multi-Cabang, RBAC & Infra (`EP-01`, `EP-02`, `EP-03` — `P0`)

### `US-001` — Fondasi Keamanan Multi-Tenant DB & Guard 8-Tahap (`EP-01` | `M0` | `P0` | `XL`)
> **Sebagai** Platform Architect,
> **Saya ingin** seluruh request API tenant melewati pipeline guard 8-tahap default-deny dan dieksekusi dalam transaksi PostgreSQL RLS (`SET LOCAL app.current_organization_id` dengan peran `petcare_app NOBYPASSRLS`),
> **Sehingga** bug aplikasi tunggal tidak pernah bisa membocorkan atau mengubah data milik tenant lain.
- **Acceptance Criteria:**
  1. Setiap route tanpa `@PublicEndpoint()` otomatis menolak request tanpa sesi valid (`401 UNAUTHENTICATED`).
  2. Field non-whitelist seperti `organization_id` atau `grand_total` dalam request body ditolak dengan `400 VALIDATION_ERROR`.
  3. Query pada tabel tenant tanpa `SET LOCAL app.current_organization_id` mengembalikan `0` baris di PostgreSQL (`FORCE ROW LEVEL SECURITY`).
  4. Seluruh payload JSON request/response/error/event mematuhi `snake_case` dan angka uang/kuantitas dikirim sebagai string `Decimal`.
- **Test Scenarios:** (1) Akses route terproteksi tanpa token → `401`; (2) Kirim `organization_id` ilegal di body `POST /customers` → `400`; (3) Query langsung via `petcare_app` tanpa `set_config` → `0` baris; (4) CI gagal bila `OPENAPI.yaml` tidak sinkron dengan DTO NestJS.
- **Security & Tenant Isolation:** `ADR-0002`, `ADR-0008`, `ADR-0009`, `ADR-0012`; role DB `petcare_app` non-superuser `NOBYPASSRLS`.

### `US-002` — Login Ganda (Cookie+CSRF & Bearer), Rotasi Refresh Token & TOTP MFA (`EP-02` | `M1` | `P0` | `L`)
> **Sebagai** Staf Klinik atau Pemilik Bisnis,
> **Saya ingin** masuk menggunakan email dan kata sandi dengan perlindungan MFA TOTP dan sesi cookie yang aman,
> **Sehingga** akun klinis dan keuangan saya terlindungi dari pencurian token maupun serangan XSS/CSRF.
- **Acceptance Criteria:**
  1. `POST /auth/login` (mode web) menetapkan cookie `HttpOnly; Secure; SameSite=Lax` (`pc_access` 10–15 menit, `pc_refresh` opaque) dan mewajibkan `X-CSRF-Token` + `Origin` pada mutasi termasuk `POST /auth/refresh`.
  2. Gagal login berulang mengaktifkan penguncian progresif (`429 ACCOUNT_LOCKED` + `Retry-After`).
  3. Pemakaian ulang refresh token lama mencabut seluruh `token_family_id` dalam 1 transaksi, membatalkan sesi Redis, dan menulis `AuditLog`.
  4. Pengguna yang mengaktifkan MFA wajib menyelesaikan `POST /auth/mfa/verify` (`PG-02`) sebelum sesi penuh diterbitkan.
- **Test Scenarios:** (1) Login valid web & API Bearer; (2) Mutasi cookie tanpa `X-CSRF-Token` → `403 CSRF_TOKEN_INVALID`; (3) Replay refresh token lama → seluruh keluarga sesi dicabut (`401 SESSION_REVOKED`); (4) Brute-force login → `429 ACCOUNT_LOCKED`.
- **Security & Tenant Isolation:** Argon2id (`ADR-0011`); anti-enumerasi pada `forgot-password`; `queryClient.clear()` saat logout/`401`. *(Catatan: atas persetujuan Product Owner, `POST /auth/register` langsung menerbitkan sesi agar pengguna masuk ke onboarding tanpa login ulang, sehingga duplikasi email mengembalikan `409 EMAIL_ALREADY_REGISTERED`.)*

### `US-002B` — Layanan Email Transaksional, Verifikasi Email & Aktivasi Undangan Staf (`EP-02` | `M1` | `P0` | `M`)
> **Sebagai** Pemilik Bisnis Baru atau Staf yang Diundang,
> **Saya ingin** menerima email verifikasi saat mendaftar, tautan aktivasi kata sandi saat diundang sebagai staf, serta tautan atur ulang kata sandi saat lupa,
> **Sehingga** akun baru dapat langsung mulai menyiapkan bisnis dengan aman, fitur sensitif tetap terkunci hingga email terverifikasi, dan staf undangan dapat mengaktifkan akunnya secara mandiri.
- **Acceptance Criteria:**
  1. `POST /auth/register` langsung membuat sesi (`Cookie+CSRF` / `Bearer`) dan mengirim tautan verifikasi sekali pakai (TTL 24 jam, hanya hash SHA-256 disimpan di Redis) melalui `MailService` (SMTP / Mailpit di lokal).
  2. Sebelum `email_verified_at` terisi, pengguna tetap dapat menyelesaikan onboarding tetapi aksi sensitif (`POST /memberships/invite`, `POST /subscription/change-plan`) ditolak dengan `403 EMAIL_VERIFICATION_REQUIRED` dan banner pengingat + tombol `Kirim ulang email` (jeda 60 detik) tampil di ruang kerja.
  3. `POST /auth/verify-email` memvalidasi token sekali pakai dan mengisi `email_verified_at`.
  4. `POST /memberships/invite` mengirim email aktivasi (tautan `/auth/reset-password?token=...&undangan=1`, TTL 72 jam) untuk staf baru yang belum memiliki kata sandi, atau email pemberitahuan untuk akun yang sudah ada.
  5. `POST /auth/forgot-password` mengirim email reset (TTL 30 menit, anti-enumerasi) dan `POST /auth/reset-password` menetapkan kata sandi baru, menandai `email_verified_at`, serta mencabut seluruh sesi lama.
- **Test Scenarios:** (1) Pemilik belum verifikasi mencoba mengundang staf atau ganti paket → `403 EMAIL_VERIFICATION_REQUIRED`; (2) Verifikasi token valid → `200`, token yang sama dipakai ulang → `400 VERIFICATION_TOKEN_INVALID`; (3) Staf undangan membuka tautan aktivasi → menetapkan kata sandi → dapat login normal.
- **Security & Tenant Isolation:** Token mentah tidak pernah disimpan di DB/Redis (hanya hash SHA-256); batas jeda kirim ulang 60 detik per pengguna.

### `US-003` — Onboarding Bisnis Ringkas 1 Layar & Pembatasan Pembuatan Bisnis (`EP-02` | `M1` | `P0` | `M`)
> **Sebagai** Pemilik Bisnis Hewan Baru (`ORG_OWNER`),
> **Saya ingin** langsung menyiapkan bisnis pada satu layar ringkas (tipe bisnis, nama, dan kota) setelah mendaftar, sementara staf undangan dibatasi agar tidak dapat membuat bisnis baru,
> **Sehingga** alur masuk ke ruang kerja cepat dan tidak berbelit, serta kontrol pembuatan bisnis tetap berada di tangan pemilik.
- **Acceptance Criteria:**
  1. `POST /organizations` (`PG-06`) membuat `Organization`, `OrganizationLocalization`, `Branch` default, 9 `Role` sistem (`is_system = true`), `Membership(ALL_BRANCHES)` pemilik, serta trial `Subscription` + `OrganizationEntitlement` dalam 1 transaksi ACID.
  2. Slug URL, zona waktu, negara, mata uang, dan nama cabang pertama diturunkan otomatis dari nama bisnis & kota (tetap dapat disesuaikan melalui bagian pengaturan lanjutan yang terlipat).
  3. Hanya akun pendaftar mandiri (belum memiliki keanggotaan mana pun) atau pemegang peran `ORG_OWNER` yang boleh memanggil `POST /organizations`; staf undangan ditolak dengan `403 ORGANIZATION_CREATION_NOT_ALLOWED` dan UI menyembunyikan tombol buat bisnis.
  4. Sidebar dan aksi ruang kerja menyembunyikan menu/tombol yang tidak memiliki izin efektif dari `GET /me/organizations`, sementara akses URL langsung tetap ditolak secara ramah.
- **Test Scenarios:** (1) Onboarding 1 layar langsung setelah register; (2) Slug duplikat → `409 CONFLICT`; (3) Staf undangan mencoba `POST /organizations` → `403 ORGANIZATION_CREATION_NOT_ALLOWED`; (4) Dokter/Resepsionis tidak melihat menu Penagihan/Audit/Pengaturan Bisnis.
- **Security & Tenant Isolation:** Kebijakan `userCanCreateOrganization` ditegakkan di backend; menu tersembunyi di UI bersifat kenyamanan UX dan backend tetap menegakkan RBAC 8-tahap.

### `US-004` — Pengaturan Cabang, Jam Operasional 7 Hari, Hari Libur, Lokasi & QRIS Statis (`EP-02` | `M1` | `P0` | `M`)
> **Sebagai** Pemilik Organisasi atau Manajer Cabang,
> **Saya ingin** mengelola profil cabang, jam buka-tutup 7 hari, hari libur cabang, atribut lokasi/darurat 24 jam, serta gambar QRIS statis cabang,
> **Sehingga** jadwal operasional cabang akurat di zona waktu lokal dan QRIS statis cabang siap dipakai di kasir (serta siap untuk direktori lokasi Fase 2).
- **Acceptance Criteria:**
  1. `POST /branches` menegakkan kuota `limit.max_branches` secara transaksional (`403 ENTITLEMENT_REQUIRED` bila penuh).
  2. `PUT /branches/:branchId/operating-hours` (`PG-70`) menyimpan jadwal 7 hari (`day_of_week: 0..6`, `open_time < close_time` saat tidak tutup) dan `POST/DELETE /branches/:branchId/holidays` mengelola hari libur cabang.
  3. `PATCH /branches/:branchId` menyimpan `latitude`, `longitude`, kode wilayah, `is_24_hours`, `is_emergency_ready`, `emergency_phone`, & `is_public_listed`.
  4. `PUT /branches/:branchId/static-qris` hanya menerima `FileAsset` berstatus `READY` milik organisasi aktif.
- **Test Scenarios:** (1) Buat cabang melebihi `limit.max_branches` → `403`; (2) Simpan jam tutup <= jam buka → `400`/`422`; (3) Tautkan `FileAsset` milik organisasi lain sebagai QRIS statis → `404 RESOURCE_NOT_FOUND`.
- **Security & Tenant Isolation:** Composite FK `(branch_id, organization_id)` pada `branch_operating_hours` & `branch_holidays`; isolasi multi-tab berbasis URL `/branch/[branchCode]` (`AR-36`).

### `US-005` — Manajemen Staf & Matriks Penugasan Peran Per-Cabang (`EP-02` | `M1` | `P0` | `L`)
> **Sebagai** Pemilik Organisasi (`ORG_OWNER`),
> **Saya ingin** mengundang staf dan menetapkan hak akses cabang serta peran yang berbeda di tiap cabang melalui matriks `Cabang → Peran`,
> **Sehingga** satu staf (mis. dokter hewan atau manajer) memiliki wewenang tepat di masing-masing cabang tanpa kebocoran izin antar-cabang.
- **Acceptance Criteria:**
  1. `POST /memberships/invite` menegakkan `limit.max_staff`; `PUT /memberships/:id/branches` & `PUT /memberships/:id/roles` (`PG-12`) mendukung `branch_id` spesifik per peran maupun `null` (org-wide).
  2. Pemanggil tidak dapat memberikan peran/izin melebihi izin efektifnya sendiri (`403 PRIVILEGE_ESCALATION_DENIED`).
  3. Percobaan mengubah peran `Role.is_system = true` ditolak (`422 SYSTEM_ROLE_IMMUTABLE`); admin harus mengkloning ke peran kustom (`PG-13`).
  4. Mengubah status staf menjadi `SUSPENDED`/`REVOKED` langsung menginvalidasi cache Redis dan menulis `AuditLog`.
- **Test Scenarios:** (1) Dr. Andi diberi `BRANCH_MANAGER` di Kemang & `VETERINARIAN` di BSD → akses approval di Kemang `200`, di BSD `403`; (2) Staf `EXPLICIT` dengan 0 grant cabang → fail-closed `403 BRANCH_ACCESS_DENIED`; (3) Edit peran sistem → `422 SYSTEM_ROLE_IMMUTABLE`; (4) Cabang tunggal → UI otomatis tampil ringkas.
- **Security & Tenant Isolation:** Null-safe unique `membership_roles` (`UNIQUE NULLS NOT DISTINCT`); `branch_ids` wajib milik `organization_id` aktif.

### `US-006` — Langganan SaaS, Gerbang Entitlement & Mode Baca-Saja Pasca-Berakhir (`EP-02` | `M1` | `P0` | `M`)
> **Sebagai** Pemilik Organisasi,
> **Saya ingin** melihat paket langganan, penggunaan kuota, dan modul aktif, serta tetap dapat membaca rekam medis dan faktur historis saat masa langganan berakhir,
> **Sehingga** biaya langganan transparan dan keselamatan pasien serta kepatuhan pajak tetap terjaga.
- **Acceptance Criteria:**
  1. `EntitlementGuard` (Stage 4) memblokir endpoint modul nonaktif dengan `403 ENTITLEMENT_REQUIRED`.
  2. `POST /subscription/checkout` & `POST /subscription/change-plan` (`PG-14`) mewajibkan `Idempotency-Key`, memancarkan `subscription.changed`, dan menginvalidasi cache Redis `org:{orgId}:entitlements`.
  3. Saat status `SUSPENDED`/`EXPIRED` (`ADR-0014`), mutasi diblokir (`403 SUBSCRIPTION_SUSPENDED`), banner baca-saja tampil, tetapi `GET` rekam medis, resep, rawat inap, operasi, dan faktur historis tetap dapat diakses & dicetak.
- **Test Scenarios:** (1) Akses `POST /surgeries` tanpa `module.surgery` → `403 ENTITLEMENT_REQUIRED`; (2) Saat `SUSPENDED`: `POST /encounters` → `403`, tetapi `GET /pets/:id/timeline` & `GET /invoices` → `200`.
- **Security & Tenant Isolation:** Entitlement dievaluasi 100% di backend per `organization_id`.

### `US-007` — Break-Glass Admin Platform Terisolasi (`EP-02` | `M1` | `P0` | `S`)
> **Sebagai** Operator Dukungan Platform (`PLATFORM_ADMIN`),
> **Saya ingin** meminta izin akses *break-glass* berbatas waktu dengan referensi tiket untuk melihat diagnostik metadata tenant,
> **Sehingga** insiden operasional tenant dapat diselesaikan dengan aman tanpa pernah membuka isi rekam medis SOAP atau file privat.
- **Acceptance Criteria:**
  1. Rute `/api/v1/platform/*` (`PG-69`) menolak `TENANT_STAFF` dan mewajibkan MFA aktif (`403 MFA_REQUIRED`).
  2. `GET /platform/organizations/:orgId/diagnostics` ditolak tanpa `PlatformAdminAccessGrant` aktif (`403 PLATFORM_GRANT_REQUIRED`).
  3. Scope default `METADATA_ONLY` menyensor seluruh teks SOAP & memblokir unduhan file medis (`403 CLINICAL_CONTENT_REDACTED`); setiap pemberian & pencabutan akses tercatat di `AuditLog`.
- **Test Scenarios:** (1) Akses diagnostik tanpa grant / grant kedaluwarsa → `403`; (2) Akses tanpa MFA → `403`; (3) Revoke grant langsung memutus akses.
- **Security & Tenant Isolation:** `ADR-0011`; pemisahan total `User.principalType = PLATFORM_ADMIN` dari sesi tenant.

### `US-008` — Unggah & Unduh Berkas Privat S3/R2 3-Langkah + Worker Outbox/BullMQ (`EP-03` | `M1` | `P0` | `L`)
> **Sebagai** Staf Klinik atau Groomer,
> **Saya ingin** mengunggah foto dan dokumen pasien ke penyimpanan objek privat dengan pemindaian keamanan dan mengaksesnya melalui URL bertanda tangan berumur pendek,
> **Sehingga** berkas medis dan foto pelanggan tidak pernah terekspos ke publik.
- **Acceptance Criteria:**
  1. `POST /files/upload-url` menolak MIME berbahaya (`image/svg+xml`, `text/html`, executable), ukuran `>25 MB` (`422 UNSUPPORTED_OR_UNSAFE_FILE`), serta menolak unggahan baru ke `owner_resource_type = ENCOUNTER` yang sudah `FINALIZED`/`AMENDED` (`422 ENCOUNTER_FINALIZED`).
  2. `POST /files/:id/confirm` menetapkan `QUARANTINED` dan memicu job BullMQ (`petcare.default`) verifikasi *magic-byte*/malware/EXIF → `READY` atau `REJECTED`.
  3. `GET /files/:id/download-url` hanya mengembalikan signed URL (TTL 60–300d) jika `READY` dan menulis `MedicalAccessLog` untuk aset klinis.
  4. `DELETE /files/:id` menolak berkas terkunci (`422 FINALIZED_FILE_LOCKED`).
  5. `OutboxRelayWorker` menyalurkan `outbox_events` memakai `FOR UPDATE SKIP LOCKED` ke BullMQ (`Redis AOF + noeviction`), dan setiap job mengeksekusi DB di dalam `withTenantContext(job.data.organization_id)`.
- **Test Scenarios:** (1) Upload `.svg` disamarkan sebagai `.png` → `REJECTED` saat scan; (2) Unduh `FileAsset` milik org lain → `404`; (3) Hapus file dari Encounter final → `422 FINALIZED_FILE_LOCKED`; (4) Worker crash saat proses → job tidak hilang (Redis AOF) & idempoten (`jobId = outbox_event.id`).
- **Security & Tenant Isolation:** Prefix kunci S3 wajib `org/{organization_id}/...`; tidak ada bucket publik (`ADR-0007`, `ADR-0010`, `ADR-0013`).

### `US-009` — Katalog Master Global & Organisasi (`EP-03` | `M1` | `P0` | `M`)
> **Sebagai** Admin Organisasi,
> **Saya ingin** mengelola katalog layanan, prosedur, diagnosis, tipe observasi, satuan ukur, kategori produk, tarif pajak bertanggal efektif, serta resource cabang beserta jadwal ketersediaannya,
> **Sehingga** seluruh modul penjadwalan, klinis, inventaris, dan penagihan menggunakan data master yang konsisten.
- **Acceptance Criteria:**
  1. Endpoint katalog (`PG-15`, `PG-16`) mematuhi cakupan `ORG_WIDE` vs `BRANCH_SCOPED` (untuk `Resource`) dan entitlement masing-masing (`module.clinical`, `module.inventory`).
  2. `TaxRate` menyimpan `rate_percent` sebagai string `Decimal` dengan tanggal berlaku `effective_from`/`effective_until`.
  3. `DiagnosisCatalog` & `ObservationType` menampilkan gabungan katalog global (`organization_id IS NULL`, hanya-baca) + kustom tenant.
- **Test Scenarios:** (1) Tenant mencoba `PATCH` entri global `DiagnosisCatalog` → `403`/`404`; (2) Duplikat kode diagnosis dalam org sama → `409` (`UNIQUE NULLS NOT DISTINCT`).
- **Security & Tenant Isolation:** Kebijakan RLS hibrida pada `diagnosis_catalog` & `observation_types`.

---

## B. CRM Pelanggan, Pasien 360, Penjadwalan & Antrean (`EP-04`, `EP-05` — `P1`)

### `US-010` — Registrasi Pelanggan Tingkat Organisasi & Pseudonimisasi PII (`EP-04` | `M2` | `P1` | `M`)
> **Sebagai** Resepsionis atau Admin Organisasi,
> **Saya ingin** mencari dan mendaftarkan pelanggan lintas cabang serta melakukan pseudonimisasi data pribadi bila diminta,
> **Sehingga** pelanggan tidak perlu mendaftar ulang saat berkunjung ke cabang lain dan hak privasi data pribadi tetap terpenuhi tanpa merusak riwayat medis/faktur.
- **Acceptance Criteria:**
  1. `GET /customers` (`PG-18`) mendukung pencarian cepat `pg_trgm`, filter `is_active`, dan paginasi kursor deterministik (`TanStack Table`).
  2. `POST /customers` mencetak `code` unik via `DocumentSequence`.
  3. `POST /customers/:id/pseudonymize` (`PG-19`, izin `customer.privacy.pseudonymize`) membersihkan PII (`full_name`, `phone`, `email`, kontak/alamat), menetapkan `is_pseudonymized = true`, mempertahankan seluruh FK klinis & faktur, dan mencatat `AuditLog`.
- **Test Scenarios:** (1) Pelanggan didaftarkan di Cabang A langsung ditemukan di Cabang B dalam org sama; (2) Akses `GET /customers/:id` milik org lain → `404`; (3) Pseudonimisasi → faktur & rekam hewan tetap utuh tanpa error FK.
- **Security & Tenant Isolation:** `ORG_WIDE`; modal konfirmasi ketik-kode untuk pseudonimisasi.

### `US-011` — Registrasi Hewan, Pemilik Bertanggal Efektif, Alergi `DataProvenance` & Pasien 360 (`EP-04` | `M2` | `P1` | `L`)
> **Sebagai** Resepsionis atau Dokter Hewan,
> **Saya ingin** mendaftarkan profil hewan beserta pemilik primer, mikrocip, berat badan, alergi dengan penanda asal data, serta meninjau lini masa medis lintas cabang pada layar Pasien 360,
> **Sehingga** riwayat keselamatan pasien selalu terlihat persisten di cabang mana pun hewan ditangani.
- **Acceptance Criteria:**
  1. `POST /pets` membuat `Pet` + `PetOwner(is_primary = true)` secara atomik; transfer kepemilikan (`POST/PATCH /pets/:id/owners`) menjaga 1 pemilik primer aktif (`partial unique`) dan menulis `AuditLog` tanpa menghapus riwayat.
  2. `PetAllergy` & `PetCondition` wajib menyertakan `provenance` (`CLINICIAN_VERIFIED | OWNER_REPORTED | IMPORTED`) dan tampil persisten pada `PatientHeader` (`PG-21`).
  3. `GET /pets/:id/timeline` (`ORG_READ_BRANCH_WRITE`) menggabungkan kunjungan, vaksinasi, rawat inap, operasi, dan grooming lintas cabang sambil otomatis menulis `MedicalAccessLog`.
- **Test Scenarios:** (1) Transfer kepemilikan → riwayat kunjungan lama tetap tampil; (2) Dua pemilik primer aktif simultan → ditolak `409`; (3) Pembacaan timeline oleh dokter di Cabang B atas pasien Cabang A → `200` + baris baru di `medical_access_logs`.
- **Security & Tenant Isolation:** `ADR-0003`; lintas-org mengembalikan `404`.

### `US-012` — Penjadwalan Janji Temu Multi-Resource Anti-Bentrok (`EP-05` | `M2` | `P1` | `M`)
> **Sebagai** Resepsionis,
> **Saya ingin** menjadwalkan dan mengatur ulang janji temu pada kalender multi-resource (dokter, ruang periksa, stasiun grooming) dengan deteksi bentrok otomatis,
> **Sehingga** tidak pernah terjadi pemesanan ganda pada dokter atau ruang di waktu yang sama.
- **Acceptance Criteria:**
  1. `POST /appointments` (`PG-23`) memvalidasi `ends_at > starts_at` (`422 INVALID_TIME_RANGE`), `BranchOperatingHour`, `ResourceAvailability`, serta constraint PostgreSQL `btree_gist` (`409 BOOKING_CONFLICT`) dan memancarkan `OutboxEvent(appointment.created)`.
  2. `reschedule`, `confirm`, `cancel` (wajib `cancel_reason`), `no-show`, dan `complete` (`PG-24`) mewajibkan `version` (`409 STALE_VERSION`); `cancel`/`no-show` langsung melepaskan slot `AppointmentResource.is_active = false`.
- **Test Scenarios:** (1) 2 request konkuren memesan dokter & jam sama → 1 sukses `201`, 1 gagal `409 BOOKING_CONFLICT`; (2) Cancel lalu pesan ulang slot yang sama → `201`.
- **Security & Tenant Isolation:** `BRANCH_SCOPED`; resource milik cabang lain ditolak `403`/`422`.

### `US-013` — Check-In Pasien & Papan Antrean Walk-In Cabang (`EP-05` | `M2` | `P1` | `S`)
> **Sebagai** Resepsionis,
> **Saya ingin** melakukan check-in pasien janji temu maupun membuat tiket antrean walk-in lalu memanggil dan memulai layanan,
> **Sehingga** alur ruang tunggu cabang tertata rapi dan dokter/groomer tahu pasien mana yang siap ditangani.
- **Acceptance Criteria:**
  1. `POST /appointments/:id/check-in` (`version`) dapat secara atomik membuat `QueueTicket(WAITING)` pada `queue_date` lokal cabang.
  2. `PG-25` menampilkan papan `WAITING → CALLED → IN_SERVICE → COMPLETED` (`call`, `start`, `complete`) dengan tombol cepat **"Buka Kunjungan SOAP"** atau **"Buka Grooming"**.
- **Test Scenarios:** (1) Check-in 2 kali pada janji temu sama → `422 INVALID_STATE_TRANSITION`; (2) Panggil tiket antrean cabang lain → `403 BRANCH_SCOPE_MISMATCH`.
- **Security & Tenant Isolation:** `BRANCH_SCOPED`; `queue_date` dievaluasi terhadap `Branch.timezone`.

---

## C. Klinis Veteriner (`EP-06` — `M3` | `P1`)

### `US-014` — Editor SOAP Klinis, Simpan Otomatis Berversi & Pemulihan Konflik (`EP-06` | `M3` | `P1` | `L`)
> **Sebagai** Dokter Hewan atau Perawat Hewan,
> **Saya ingin** mencatat SOAP, observasi tanda vital, diagnosis, rencana perawatan, dan tindakan dengan simpan otomatis yang aman terhadap konflik tab dan gangguan jaringan,
> **Sehingga** catatan medis pasien tidak pernah hilang atau tertimpa diam-diam oleh sesi lain.
- **Acceptance Criteria:**
  1. `PATCH /encounters/:id/draft` (`PG-27`) mewajibkan `version`; konflik mengembalikan `409 OPTIMISTIC_LOCK_CONFLICT` (`STALE_VERSION`) dan membuka modal perbandingan berdampingan tanpa menghapus ketikan lokal di `clinicalDraftStore`.
  2. Perawat dapat mengirim draf ke dokter via `POST /encounters/:id/submit-review` (`IN_PROGRESS → PENDING_REVIEW`).
  3. Seluruh mutasi sub-rekam (`observations`, `diagnoses`, `treatment-plans`, `procedures`) diblokir pasca-finalisasi (`422 ENCOUNTER_FINALIZED`).
- **Test Scenarios:** (1) Tab A & Tab B mengedit draf v3 → Tab A sukses ke v4, Tab B mendapat `409 STALE_VERSION` dengan teks lokal tetap aman; (2) Browser offline → banner luring tampil & draf bertahan di buffer tab.
- **Security & Tenant Isolation:** `BRANCH_SCOPED` tulis, `ORG_READ_BRANCH_WRITE` baca (+ `MedicalAccessLog`); `module.clinical` wajib aktif.

### `US-015` — Finalisasi Rekam Medis Atomik & Amandemen Pasca-Finalisasi (`EP-06` | `M3` | `P1` | `L`)
> **Sebagai** Dokter Hewan (`VETERINARIAN`),
> **Saya ingin** memfinalisasi rekam medis secara atomik dengan atestasi eksplisit dan hanya mengizinkan koreksi pasca-finalisasi melalui amandemen yang tercatat,
> **Sehingga** integritas hukum dan klinis rekam medis terjaga sepenuhnya sesuai `ADR-0005`.
- **Acceptance Criteria:**
  1. `POST /encounters/:id/finalize` mewajibkan izin `clinical.encounter.finalize`, `Idempotency-Key`, `version`, dan `attestation: true` (`422 ATTESTATION_REQUIRED` bila false).
  2. Dalam 1 transaksi ACID: membekukan Encounter (`FINALIZED`), mengunci seluruh `FileAsset` terkait (`is_locked_by_finalized_record = true`), menulis `AuditLog`, dan menulis `OutboxEvent(encounter.finalized)` **tanpa teks SOAP**.
  3. `POST /encounters/:id/void` diblokir pasca-finalisasi (`422 VOID_NOT_ALLOWED_POST_FINALIZATION`); unggahan file baru ke `owner_resource_type = ENCOUNTER` juga diblokir (`422 ENCOUNTER_FINALIZED`).
  4. `POST /encounters/:id/amendments` mewajibkan `Idempotency-Key`, membuat `MedicalAmendment` append-only (`ADDENDUM|CORRECTION|ENTERED_IN_ERROR`), memperbolehkan file susulan pada `MEDICAL_AMENDMENT`, mengubah status ke `AMENDED`, dan tampil berdampingan di `AmendmentDiffDrawer`.
- **Test Scenarios:** (1) Retry `finalize` dengan `Idempotency-Key` sama setelah timeout → replay `200 OK` (bukan `409`); (2) Edit SOAP / hapus file / upload file baru ke `ENCOUNTER` final → `422`; (3) Verifikasi payload `OutboxEvent(encounter.finalized)` mengandung `0` teks SOAP.
- **Security & Tenant Isolation:** `BRANCH_SCOPED`; dokter di Cabang B hanya dapat membaca Encounter Cabang A (read-only), tidak bisa memfinalisasi/mengamandemen dengan `X-Branch-Id` Cabang B.

### `US-016` — Vaksinasi, Informed Consent, Rujukan & Ringkasan Pulang (`EP-06` | `M3` | `P1` | `M`)
> **Sebagai** Dokter Hewan,
> **Saya ingin** mencatat vaksinasi terhubung lot/batch, mengambil tanda tangan persetujuan tindakan (*Informed Consent*), serta membuat surat rujukan dan ringkasan pulang yang siap cetak A4,
> **Sehingga** dokumentasi klinis lengkap secara hukum dan pemilik hewan menerima instruksi perawatan yang jelas.
- **Acceptance Criteria:**
  1. `POST /vaccinations` (`PG-28`) mencatat lot/batch vaksin + `next_due_date` dan menyediakan tampilan cetak A4/A5 (`PrintTemplateShell`).
  2. `POST /consents/:id/sign` (`PG-29`) menambahkan `ConsentSignature` append-only; `referrals` (`PG-30`) & `discharge-summaries` (`PG-31`) mendukung tampilan cetak bersih A4.
- **Test Scenarios:** (1) Pembacaan `GET /consents/:id`, `referrals/:id`, `discharge-summaries/:id` menulis `MedicalAccessLog`; (2) Cetak sertifikat vaksin memformat tanggal sesuai zona waktu cabang.
- **Security & Tenant Isolation:** `ORG_READ_BRANCH_WRITE` baca, `BRANCH_SCOPED` tulis.

---

## D. Inventaris, Pengadaan & Farmasi FEFO (`EP-07`, `EP-08` — `M4` | `P1`)

### `US-017` — Buku Besar Pergerakan Stok Sinkron & Penyesuaian Idempoten (`EP-07` | `M4` | `P1` | `L`)
> **Sebagai** Manajer Inventaris,
> **Saya ingin** setiap perubahan stok dicatat pada buku besar `StockMovement` yang tidak dapat diubah dengan pembaruan saldo `StockBalance` sinkron anti-deadlock,
> **Sehingga** saldo stok di gudang cabang maupun gudang pusat selalu akurat dan dapat diaudit.
- **Acceptance Criteria:**
  1. Tidak ada endpoint yang memodifikasi `StockBalance` langsung; seluruh perubahan melalui `InventoryService.postMovements()` dengan penguncian baris terurut `(warehouse_id, product_variant_id, batch_id NULLS FIRST)`.
  2. `POST /inventory/adjustments` (`PG-41`) mewajibkan `Idempotency-Key` & `reason`, menolak pengurangan melebihi stok (`422 INSUFFICIENT_STOCK` menyertakan `available` vs `requested`), dan menulis `AuditLog`.
  3. Gudang pusat (`Warehouse.branch_id = null`) hanya dapat dioperasikan oleh staf berizin `inventory.central.operate` (`CENTRAL_INVENTORY`).
- **Test Scenarios:** (1) 20 request pengurangan stok konkuren untuk SKU sama → saldo akhir persis benar, `0` deadlock, `0` stok negatif; (2) Coba `PATCH`/`DELETE` pada `/inventory/movements` → `404`/`405` (tidak ada endpoint mutasi).
- **Security & Tenant Isolation:** `UNIQUE NULLS NOT DISTINCT` pada `stock_balances`; `WAREHOUSE_BRANCH_MISMATCH` (`422`) bila gudang tidak cocok cabang aktif.

### `US-018` — Blind Stock Opname & Transfer Stok Antar-Cabang (`EP-07` | `M4` | `P1` | `L`)
> **Sebagai** Manajer Inventaris atau Manajer Cabang,
> **Saya ingin** menjalankan stock opname buta (*blind count*) berbasis barcode serta transfer stok antar-cabang dengan catatan selisih transit,
> **Sehingga** penghitungan fisik bebas manipulasi dan pergerakan stok antar-lokasi tercatat penuh.
- **Acceptance Criteria:**
  1. Saat `is_blind_count = true` pada status `DRAFT`/`IN_PROGRESS`, `GET /stock-counts/:id` **menghilangkan `system_quantity` & `variance_quantity` dari JSON respons** dan `StockCountGrid` (`TanStack Table`, `PG-42`) tidak merender kolom tersebut di DOM.
  2. `POST /stock-counts/:id/approve` mewajibkan `Idempotency-Key` & `version` + izin `inventory.count.approve` dan memposting `StockMovement(ADJUSTMENT)` untuk setiap selisih.
  3. `POST /stock-transfers/:id/ship` (`TRANSFER_OUT`) dan `receive` (`TRANSFER_IN`) mewajibkan `Idempotency-Key` & `version` (`PG-43`).
- **Test Scenarios:** (1) Inspeksi payload jaringan `GET /stock-counts/:id` saat blind count aktif → field `system_quantity` tidak ada; (2) Approve ganda dengan `Idempotency-Key` sama → tidak memposting adjustment ganda.
- **Security & Tenant Isolation:** Pemisahan izin `inventory.count.execute` vs `inventory.count.approve`.

### `US-019` — Pengadaan Pemasok: PO → Persetujuan → Goods Receipt + Batch → Retur Pemasok (`EP-07` | `M4` | `P1` | `L`)
> **Sebagai** Manajer Inventaris,
> **Saya ingin** membuat Purchase Order, menyetujuinya, menerima barang beserta nomor batch dan tanggal kedaluwarsa, serta mengirim retur pemasok bila barang rusak,
> **Sehingga** stok masuk selalu lengkap dengan metadata FEFO dan terhubung ke dokumen pembelian.
- **Acceptance Criteria:**
  1. Siklus PO (`DRAFT → SUBMITTED → APPROVED → SENT_TO_SUPPLIER → PARTIALLY_RECEIVED → RECEIVED → CLOSED`, `PG-45`) menegakkan `version` dan pemisahan izin `procurement.po.approve`.
  2. `POST /purchase-orders/:id/receive` (`PG-46`) mewajibkan `Idempotency-Key`, melakukan upsert `ProductBatch` (`batch_number`, `expires_at`), dan memposting `StockMovement(PURCHASE_RECEIPT)`.
  3. `POST /supplier-returns/:id/ship` (`PG-47`) mewajibkan `Idempotency-Key` dan memposting pergerakan stok negatif.
- **Test Scenarios:** (1) Penerimaan parsial 2 kali pada PO yang sama → status berpindah `PARTIALLY_RECEIVED` → `RECEIVED`; (2) Retry `receive` dengan kunci sama → stok tidak bertambah dua kali.
- **Security & Tenant Isolation:** `Supplier` `ORG_WIDE`; PO, GRN, & Retur `BRANCH_SCOPED` + `module.procurement`.

### `US-020` — Farmasi 3-Konsep: Peresepan, Penyerahan FEFO & Pemberian Obat (`EP-08` | `M4` | `P1` | `XL`)
> **Sebagai** Dokter Hewan, Apoteker, dan Perawat,
> **Saya ingin** memisahkan penulisan resep, penyerahan obat berbasis FEFO dengan peringatan alergi/interaksi/recall, serta pencatatan pemberian obat pasien,
> **Sehingga** tidak pernah terjadi kesalahan potong stok saat resep masih draf maupun penyerahan obat kedaluwarsa/ditarik.
- **Acceptance Criteria:**
  1. `POST /prescriptions` (`DRAFT`) & `POST /prescriptions/:id/review` (`AUTHORIZED`, `PG-32`) **tidak pernah memotong stok** dan menampilkan peringatan `PetAllergy` + `DrugInteractionRule`.
  2. `POST /dispensings/:id/confirm` (`PG-33`) mewajibkan `Idempotency-Key` & `version`, memvalidasi `PRESCRIPTION_NOT_AUTHORIZED`, `PRESCRIPTION_EXPIRED`, `PRESCRIPTION_OVER_DISPENSE`, `BATCH_EXPIRED`, `BATCH_RECALLED`, memotong stok atomik, mencatat `ControlledMedicineLog` jika obat terkontrol, memancarkan `OutboxEvent(dispensing.confirmed)`, dan menyediakan cetak **Etiket Obat**.
  3. `Dispensing(CONFIRMED)` bersifat immutable (`cancel` khusus `DRAFT`); retur pasca-konfirmasi diarahkan ke `StockMovement(RETURN)` + `CreditNote`/`Refund` + log kompensasi obat terkontrol.
  4. `POST /medication-administrations` (`PG-34`) mewajibkan `Idempotency-Key` apabila `source_warehouse_id` disertakan.
  5. `POST /pharmacy/recalls` (`PG-36`) langsung menandai `ProductBatch.is_recalled = true` sehingga batch terblokir di seluruh penyerahan.
- **Test Scenarios:** (1) Dispense batch kedaluwarsa → `422 BATCH_EXPIRED`; (2) Dispense batch recalled → `422 BATCH_RECALLED`; (3) Dispense melebihi `quantity_prescribed` → `422 PRESCRIPTION_OVER_DISPENSE`; (4) Cancel `Dispensing(CONFIRMED)` → `422 INVALID_STATE_TRANSITION`.
- **Security & Tenant Isolation:** `module.pharmacy`; `ControlledMedicineLog` append-only tanpa endpoint `PATCH`/`DELETE`.

---

## E. POS, Sesi Kas, Keuangan, QRIS Statis/Dinamis, Promo & Loyalitas (`EP-09`, `EP-10` — `M5` | `P1`)

### `US-021` — Sesi Kasir (Buka Shift, Kas Masuk/Keluar & Rekonsiliasi Tutup Shift) (`EP-09` | `M5` | `P1` | `M`)
> **Sebagai** Kasir atau Manajer Cabang,
> **Saya ingin** membuka shift kasir dengan modal awal, mencatat mutasi kas masuk/keluar, dan menutup shift dengan rekonsiliasi selisih kas terhitung,
> **Sehingga** arus kas fisik laci cabang selalu cocok dengan catatan sistem.
- **Acceptance Criteria:**
  1. Hanya 1 `CashSession(OPEN)` diperbolehkan per kasir/register aktif (`PG-55`).
  2. Pembayaran tunai, penjualan POS tunai, maupun refund tunai tanpa sesi `OPEN` ditolak (`422 CASH_SESSION_REQUIRED`).
  3. `POST /cash-sessions/:id/close` (`version`) menghitung `variance = counted_cash - expected_cash`, mewajibkan catatan jika selisih != `0.0000`, dan menulis `AuditLog`.
- **Test Scenarios:** (1) Bayar tunai tanpa shift terbuka → `422 CASH_SESSION_REQUIRED`; (2) Tutup shift dengan selisih tanpa alasan → `400`/`422`.
- **Security & Tenant Isolation:** `BRANCH_SCOPED`, `module.pos`.

### `US-022` — Kasir POS Barcode & Keyboard + Struk Termal 58/80mm (`EP-09` | `M5` | `P1` | `L`)
> **Sebagai** Kasir Petshop atau Klinik,
> **Saya ingin** memindai barcode produk/layanan dengan cepat, menerapkan voucher/poin, dan menyelesaikan transaksi dalam satu klik idempoten plus cetak struk termal,
> **Sehingga** antrean kasir cepat tanpa risiko penjualan ganda atau kesalahan hitung harga di browser.
- **Acceptance Criteria:**
  1. `POSCheckoutWorkspace` (`PG-54`) memakai `posCartStore` Zustand per cabang + `BarcodeScanInput` (`F2`, `F4`, `F8`, `Esc`).
  2. `POST /sales/:id/complete` mewajibkan `Idempotency-Key` & `version`, menghitung ulang harga/pajak/diskon di server (`Decimal(20,4)`), lalu secara atomik memposting `StockMovement(SALE)`, `Invoice`, `Payment` + `PaymentAllocation`, `CashMovement(SALE_PAYMENT)`, & `OutboxEvent`.
  3. Struk termal 58mm/80mm siap cetak via `PrintTemplateShell` (`@media print`).
- **Test Scenarios:** (1) Klien mengubah harga barang di payload → ditolak `400 VALIDATION_ERROR`; (2) Double-click tombol Bayar → `Idempotency-Key` menghasilkan 1 transaksi saja; (3) Pindah tab ke Cabang B → keranjang Cabang A tidak bocor.
- **Security & Tenant Isolation:** `BRANCH_SCOPED`, `module.pos`, `pos.sale.execute`.

### `US-023` — Faktur Anti-Double-Billing, Void, Nota Kredit & Refund Tunai (`EP-09` | `M5` | `P1` | `L`)
> **Sebagai** Kasir atau Manajer Cabang,
> **Saya ingin** menerbitkan faktur dari tindakan/resep/layanan tanpa risiko penagihan ganda, membatalkan faktur belum dibayar, serta menerbitkan Nota Kredit & Refund tunai/non-tunai,
> **Sehingga** catatan pendapatan bersifat immutable dan dapat diaudit penuh sesuai `ADR-0006`.
- **Acceptance Criteria:**
  1. `POST /invoices/:id/issue` (`PG-57`, `PG-58`) mewajibkan `Idempotency-Key` & `version`, mencetak `invoice_number` dari `DocumentSequence`, dan menegakkan `uq_invoice_lines_active_billing_claim` (`422 DOUBLE_BILLING_CONFLICT`).
  2. `POST /invoices/:id/void` (`Idempotency-Key`, wajib `void_reason`) hanya diizinkan bila `amount_paid == 0` (`422 INVOICE_HAS_ACTIVE_PAYMENTS`) dan otomatis melepas `is_active_claim = false`.
  3. `POST /credit-notes/:id/issue` & `POST /payments/:id/refunds` (`Idempotency-Key`) memvalidasi `REFUND_EXCEEDS_PAYMENT`; refund tunai mewajibkan `CashSession(OPEN)` dan mencatat `CashMovement(REFUND_PAYOUT)`.
- **Test Scenarios:** (1) Tagih `DispensingItem` sama di 2 faktur → `422 DOUBLE_BILLING_CONFLICT`; (2) Void faktur pertama (belum dibayar) → item bisa ditagih ulang di faktur baru; (3) Void faktur sudah dibayar sebagian → `422 INVOICE_HAS_ACTIVE_PAYMENTS`; (4) Cash refund tanpa shift → `422 CASH_SESSION_REQUIRED`.
- **Security & Tenant Isolation:** `BRANCH_SCOPED`; pemisahan izin `finance.invoice.void` & `finance.refund.manage`.

### `US-024` — Pembayaran Terpisah, QRIS Statis & Dinamis, Bukti Transfer Manual & Webhook Payment (`EP-09` | `M5` | `P1` | `L`)
> **Sebagai** Kasir,
> **Saya ingin** menerima split payment (tunai, kartu, QRIS statis cabang, QRIS dinamis gateway, serta transfer bank manual dengan unggah bukti dan verifikasi),
> **Sehingga** seluruh metode pembayaran populer di Indonesia terlayani dengan rekonsiliasi yang aman.
- **Acceptance Criteria:**
  1. `POST /payments` (`Idempotency-Key`) mendukung `allocations[]` lintas 1+ faktur (`422 PAYMENT_OVER_ALLOCATION`).
  2. Mode **QRIS Dinamis** (`payment_method = QRIS`, `qris_mode = DYNAMIC`) membuat `Payment(PENDING)` dan mengembalikan `qr_string`, `qr_image_url`, & `payment_expires_at` untuk ditampilkan di POS; settlement terjadi atomik saat `POST /webhooks/payments/:provider` lolos HMAC `rawBody` + deduplikasi `PaymentWebhookEvent`.
  3. Mode **QRIS Statis Cabang** (`qris_mode = STATIC`) atau **Transfer Bank Manual** menerima `proof_file_asset_id` (`PENDING`) dan diselesaikan oleh kasir/manajer melalui `POST /payments/:id/verify-manual` (`Idempotency-Key`) + `AuditLog`.
- **Test Scenarios:** (1) Webhook duplikat `provider_event_id` sama → `200 OK` (`IGNORED_DUPLICATE`), faktur tidak dikredit 2x; (2) Webhook tanda tangan HMAC salah → `401` (`SIGNATURE_INVALID`); (3) Webhook nominal tidak cocok faktur → `RECONCILIATION_FAILED` + alert ops tanpa settlement palsu; (4) Verifikasi manual bukti transfer → `Payment` berubah `SUCCEEDED` & faktur `PAID`.
- **Security & Tenant Isolation:** Raw body HMAC timing-safe; `PaymentWebhookEvent` terdeduplikasi unik `(provider, provider_event_id)`.

### `US-025` — Promo/Voucher Diskon & Program Loyalitas Buku Besar Poin (`EP-10` | `M5` | `P1` | `M`)
> **Sebagai** Pemilik Bisnis atau Kasir,
> **Saya ingin** membuat kode promo/voucher berkuota dan mengelola program poin loyalitas member yang tercatat secara append-only,
> **Sehingga** retensi pelanggan petshop, grooming, dan klinik meningkat tanpa celah penyalahgunaan diskon atau poin.
- **Acceptance Criteria:**
  1. `POST /promos/vouchers/validate` (`PG-72`, `PG-54`) menghitung estimasi diskon di server dan menolak kode kedaluwarsa/di bawah minimum (`422 VOUCHER_INVALID_OR_EXPIRED`) atau habis kuota (`422 VOUCHER_USAGE_LIMIT_REACHED`).
  2. `PUT /loyalty/program` (`PG-73`) mengonfigurasi rasio earn/redeem & `tiers_json` per organisasi.
  3. `POST /customers/:id/loyalty/adjust` mewajibkan `Idempotency-Key`, memvalidasi `422 INSUFFICIENT_LOYALTY_POINTS`, menambahkan `LoyaltyPointLedger` append-only, dan memperbarui `Customer.loyalty_points_balance` secara atomik.
- **Test Scenarios:** (1) Gunakan voucher melewati `usage_limit_per_customer` → `422 VOUCHER_USAGE_LIMIT_REACHED`; (2) Tukar poin melebihi saldo → `422 INSUFFICIENT_LOYALTY_POINTS`; (3) Retry adjust poin dengan `Idempotency-Key` sama → saldo tidak berubah 2x.
- **Security & Tenant Isolation:** `module.loyalty`; `promo.voucher.manage` & `loyalty.manage`.

---

## F. Layanan Hewan, Rawat Inap & Bedah (`EP-11`, `EP-12` — `M6` | `P1`)

### `US-026` — Pelaksanaan Grooming, Ceklis & Foto Sebelum/Sesudah (`EP-11` | `M6` | `P1` | `M`)
> **Sebagai** Groomer atau Resepsionis,
> **Saya ingin** menjadwalkan sesi grooming, mengisi ceklis intake & penyelesaian, serta mengunggah foto sebelum/sesudah secara privat,
> **Sehingga** kondisi bulu/kulit hewan terdokumentasi transparan dan tagihan grooming langsung siap dibayar di kasir.
- **Acceptance Criteria:**
  1. `PG-60` & `PG-61` mengelola transisi status `BOOKED → CHECKED_IN → IN_PROGRESS → COMPLETED` (`version`), ceklis `INTAKE`/`COMPLETION`, serta unggah foto via 3-langkah S3 privat.
  2. Groomer melihat tag alergi/penanganan hewan, **namun tidak dapat mengakses teks SOAP klinis**.
- **Test Scenarios:** (1) Groomer akses `GET /encounters/:id` → `403 FORBIDDEN`; (2) Foto grooming hanya dapat dilihat via signed URL berumur pendek.
- **Security & Tenant Isolation:** `BRANCH_SCOPED`, `module.grooming`, `grooming.manage`.

### `US-027` — Penitipan Komersial Boarding Terisolasi dari Bangsal Klinis (`EP-11` | `M6` | `P1` | `M`)
> **Sebagai** Staf Boarding atau Resepsionis,
> **Saya ingin** mengelola kamar hotel hewan komersial, check-in anti-bentrok, log perawatan harian, dan check-out ke penagihan,
> **Sehingga** operasional hotel hewan berjalan rapi tanpa pernah bercampur dengan bangsal rawat inap pasien sakit.
- **Acceptance Criteria:**
  1. `BoardingFacilityRoom` (`PG-62`) terpisah total dari `Ward`/`Room`/`Bed` Rumah Sakit.
  2. `POST /boarding-reservations/:id/check-in` (`version`) menegakkan partial unique kamar aktif (`409 BOARDING_ROOM_OCCUPIED`) & status kamar aktif (`422 INACTIVE_FACILITY_RESOURCE`).
  3. `POST /boarding-stays/:id/daily-logs` & `check-out` (`PG-63`) melepas kamar dan mengarahkan ke pembuatan faktur.
- **Test Scenarios:** (1) Check-in 2 hewan ke kamar boarding sama secara konkuren → 1 sukses, 1 gagal `409 BOARDING_ROOM_OCCUPIED`; (2) Check-in ke kamar nonaktif → `422 INACTIVE_FACILITY_RESOURCE`.
- **Security & Tenant Isolation:** `BRANCH_SCOPED`, `module.boarding`, `boarding.manage`.

### `US-028` — Rawat Inap Rumah Sakit: Papan Bangsal, Transfer Tempat Tidur Atomik & Pemulangan Terminal (`EP-12` | `M6` | `P1` | `XL`)
> **Sebagai** Dokter Hewan dan Perawat Rawat Inap,
> **Saya ingin** mengelola okupansi bangsal klinis, memindahkan tempat tidur secara atomik, mencatat pemantauan tanda vital/keperawatan/visite/cairan/handover di tablet, serta menyelesaikan rawat inap dengan status hasil yang tepat,
> **Sehingga** pasien kritis terpantau akurat 24 jam dan tidak ada dua pasien di satu kandang atau pesan selamat pulang terkirim untuk pasien meninggal.
- **Acceptance Criteria:**
  1. `POST /admissions/:id/bed-assignments` (`PG-48`) memvalidasi `Ward`/`Room`/`Bed` aktif (`422 INACTIVE_FACILITY_RESOURCE`) dan satu cabang dengan `Admission`, lalu melepas bed lama & menetapkan bed baru secara atomik (`409 BED_ALREADY_OCCUPIED` / `409 PATIENT_ALREADY_ASSIGNED_BED`).
  2. `PG-49` mendukung pencatatan `monitorings`, `nursing-notes`, `doctor-rounds`, `handovers`, `feeding-schedules`, `fluid-therapies`, & `emergency-cases/:id/triages` (`PG-51`) dengan target sentuh tablet `>=44px`.
  3. `POST /admissions/:id/discharge` (`version`) menerima `outcome_status: DISCHARGED | TRANSFERRED | DECEASED` (default `DISCHARGED`), melepas bed aktif atomik, dan menyertakan `outcome_status` pada `OutboxEvent(patient.discharged)`.
- **Test Scenarios:** (1) Transfer bed konkuren ke bed sama → `409 BED_ALREADY_OCCUPIED`; (2) Discharge dengan `outcome_status = DECEASED` → bed terlepas & event `patient.discharged` membawa `outcome_status: "DECEASED"`; (3) Baca ringkasan `GET /admissions/:id` dari cabang lain → `200` + `MedicalAccessLog`.
- **Security & Tenant Isolation:** `module.hospital`; `BRANCH_SCOPED` tulis, `ORG_READ_BRANCH_WRITE` baca.

### `US-029` — Alur Bedah 8-Langkah, Gerbang Pra-Operasi, Konsumsi Material & Pembekuan Pasca-Operasi (`EP-12` | `M6` | `P1` | `L`)
> **Sebagai** Dokter Bedah dan Perawat Anestesi,
> **Saya ingin** menjalankan operasi melalui stepper 8-langkah yang menegakkan gerbang pra-operasi, mencatat observasi anestesi, memotong stok material bedah secara idempoten, dan membekukan catatan operasi saat selesai,
> **Sehingga** keselamatan prosedur bedah terstandarisasi dan rekam anestesi/bedah terlindungi dari modifikasi pasca-operasi.
- **Acceptance Criteria:**
  1. `POST /surgeries/:id/start` (`PG-53`, `version`) memeriksa gerbang pra-operasi sesuai `ClinicalProtocol` klinik (`422 SURGERY_PREOP_GATE_UNMET`).
  2. `POST /surgeries/:id/materials` mewajibkan `Idempotency-Key` dan memposting `StockMovement(CONSUMPTION)` melalui facade Inventory.
  3. `POST /surgeries/:id/complete` (`version`) secara atomik mengisi `completed_at`, membekukan `AnesthesiaRecord.finalized_at` & `SurgicalNote.finalized_at`, serta mengunci seluruh `FileAsset` bedah (`is_locked_by_finalized_record = true`).
- **Test Scenarios:** (1) Klik Start tanpa consent/ceklis wajib protokol klinik → `422 SURGERY_PREOP_GATE_UNMET`; (2) Retry input material dengan kunci sama → stok terpotong 1x; (3) Selesai operasi → `AnesthesiaRecord` & `SurgicalNote` terkunci immutable.
- **Security & Tenant Isolation:** `BRANCH_SCOPED`, `module.surgery`.

---

## G. Tata Kelola, Integrasi Kredensial/WA, Webhook, Dasbor & Kesiapan Rilis (`EP-13` — `M7` | `P1`)

### `US-030` — Kotak Masuk Persetujuan, Protokol Klinis, Insiden & Penampil Audit Append-Only (`EP-13` | `M7` | `P1` | `L`)
> **Sebagai** Pemilik Organisasi atau Manajer Cabang,
> **Saya ingin** meninjau persetujuan (PO/opname/refund), mengelola versi protokol klinis & insiden, serta menelusuri `AuditLog` dan `MedicalAccessLog` yang tidak dapat diubah,
> **Sehingga** pengawasan kepatuhan operasional dan kerahasiaan rekam medis dapat dibuktikan setiap saat.
- **Acceptance Criteria:**
  1. `PG-64`–`PG-68` menyediakan alur `approve`/`reject` (wajib alasan), penerbitan versi immutable `ClinicalProtocolVersion`, pelacakan `ClinicalIncident` + `CorrectiveAction`, serta penampil cursor-paginated `AuditLog` & `MedicalAccessLog` dengan **nol kontrol Ubah/Hapus**.
  2. Metadata pada `AuditLog` dipastikan ter-redaksi (bebas teks SOAP & rahasia kredensial).
- **Test Scenarios:** (1) Cari kejadian penolakan lintas-cabang berdasarkan `correlation_id` → tampil `outcome: DENIED`; (2) Tidak ada endpoint `PATCH`/`DELETE` untuk `audit-logs` & `medical-access-logs`.
- **Security & Tenant Isolation:** `ORG_WIDE` untuk audit & protokol, `BRANCH_SCOPED` untuk insiden; `REVOKE UPDATE, DELETE` pada level PostgreSQL.

### `US-031` — Pusat Integrasi Tenant: Kredensial AES-256-GCM, WA Gateway per Tenant & Templat Notifikasi (`EP-13` | `M7` | `P1` | `L`)
> **Sebagai** Pemilik Organisasi,
> **Saya ingin** menyimpan kredensial payment gateway & menghubungkan kanal WhatsApp bisnis milik tenant saya beserta templat notifikasi,
> **Sehingga** pembayaran online dan pengingat WhatsApp otomatis berjalan menggunakan identitas bisnis saya sendiri secara aman.
- **Acceptance Criteria:**
  1. `POST/GET/PATCH/DELETE /integrations/credentials` (`PG-71`) mengenkripsi konfigurasi dengan AES-256-GCM di server dan **tidak pernah mengembalikan plaintext** pada respons `GET`.
  2. `POST /integrations/whatsapp` mewajibkan `opt_in_policy_accepted: true`, mendukung `WHATSAPP_CLOUD_OFFICIAL` (default) & `CUSTOM_WEBHOOK_GATEWAY`, dan `POST /integrations/whatsapp/:id/test` menolak kanal terputus (`422 WHATSAPP_CHANNEL_DISCONNECTED`).
  3. `NotificationTemplate` untuk `EMAIL`/`WHATSAPP`/`SMS` melarang placeholder teks SOAP dan pengiriman memakai deduplikasi `idempotency_key`.
- **Test Scenarios:** (1) `GET /integrations/credentials` → secret hanya tampil tersamar/masked; (2) Kirim uji WA pada kanal `DISCONNECTED` → `422 WHATSAPP_CHANNEL_DISCONNECTED`; (3) Retry worker notifikasi → pesan WA tidak terkirim 2x.
- **Security & Tenant Isolation:** `ORG_WIDE`, `integration.credential.manage`, `module.whatsapp` + `integration.whatsapp.manage`.

### `US-032` — Outbound Webhooks Aman Anti-SSRF & Circuit Breaker (`EP-13` | `M7` | `P1` | `M`)
> **Sebagai** Admin Integrasi Organisasi,
> **Saya ingin** mendaftarkan endpoint webhook HTTPS keluar untuk menerima 17 domain event bertanda tangan HMAC-SHA256 beserta log percobaan pengirimannya,
> **Sehingga** sistem eksternal kami terintegrasi secara real-time tanpa membuka celah SSRF ke jaringan internal platform.
- **Acceptance Criteria:**
  1. `POST`/`PATCH /webhook-endpoints` (`PG-17`) dan worker pengiriman menolak non-HTTPS serta IP loopback/privat/metadata/IPv6-ULA (`422 WEBHOOK_URL_BLOCKED_SSRF`) termasuk pemeriksaan DNS sebelum koneksi TCP (*anti-DNS-rebinding*).
  2. Pengiriman menyertakan header `X-PetCare-Signature` (`HMAC-SHA256`), mencatat `WebhookDelivery` append-only, dan menonaktifkan endpoint otomatis setelah 20 kegagalan berturut-turut (*circuit breaker*).
- **Test Scenarios:** (1) Daftarkan `http://169.254.169.254/...` atau `https://127.0.0.1/...` → `422 WEBHOOK_URL_BLOCKED_SSRF`; (2) 20 gagal berturut-turut → `is_active = false` + notifikasi admin.
- **Security & Tenant Isolation:** `ORG_WIDE`, `module.webhooks`, `integration.webhook.manage`; payload event 100% bebas SOAP.

### `US-033` — Dasbor 9 Peran, Preset 7 Tipe Bisnis & Ringkasan Multi-Cabang (`EP-13` | `M7` | `P1` | `L`)
> **Sebagai** Pengguna dari salah satu dari 9 peran sistem di 7 tipe bisnis,
> **Saya ingin** melihat dasbor kerja yang hanya menampilkan KPI terstandar dan daftar tugas relevan sesuai peran cabang aktif dan paket modul saya,
> **Sehingga** tim operasional langsung fokus pada pekerjaan prioritas tanpa kebingungan angka atau menu tak relevan.
- **Acceptance Criteria:**
  1. `PG-08` (Ringkasan Multi-Cabang) & `PG-09` (9 Dasbor Peran) mengambil data 100% dari endpoint Phase 4 v1 yang disetujui (nol panggilan `/reports/*`), menggunakan formula KPI baku (`ROLE-NAVIGATION-MATRIX.md` §2.1) dalam mata uang & zona waktu cabang.
  2. Pengguna multi-peran dalam 1 cabang mendapatkan pil pengalih perspektif dasbor; pindah cabang langsung menghitung ulang sidebar & dasbor.
  3. Memenuhi WCAG 2.1 AA (kontras `>=4.5:1`, tanpa warna-saja, navigasi kibor, target sentuh `>=44px`).
- **Test Scenarios:** (1) Login untuk seluruh 9 peran & 7 tipe bisnis → menu & widget tepat sesuai matriks; (2) Uji kontras & keyboard-only di seluruh halaman inti.
- **Security & Tenant Isolation:** Seluruh query TanStack Query memakai `['org', orgId, 'branch', branchId, ...]`.

---

## H. Ringkasan User Stories Pasca-MVP (`P2` — Fase 2) & Enterprise (`P3` — Fase 3)

### `US-034` — Direktori Publik Berbasis Lokasi (`/discover` — Tenant by Location) (`EP-14` | `Wave 2` | `P2` | `L`)
> **Sebagai** Pemilik Hewan (Publik),
> **Saya ingin** mencari petshop, grooming, boarding, dan klinik hewan terdekat menggunakan GPS, radius (`5/15/30/50 km`), filter wilayah Indonesia, status *"Buka Sekarang"*, dan rute peta,
> **Sehingga** saya cepat menemukan layanan hewan tepercaya di sekitar lokasi saya.
- **Acceptance Criteria:** Hanya menampilkan cabang dengan `is_public_listed = true` & `is_active = true`; menghitung status buka/tutup real-time dari `BranchOperatingHour` + `BranchHoliday` + `Branch.timezone`.

### `US-035` — Pencari Publik Klinik Darurat 24 Jam (`/emergency`) (`EP-14` | `Wave 2` | `P2` | `M`)
> **Sebagai** Pemilik Hewan dalam kondisi gawat darurat,
> **Saya ingin** menemukan klinik hewan darurat 24 jam atau yang sedang buka terdekat lengkap dengan tombol telepon langsung, rute Maps, dan pendaftaran antrean cepat,
> **Sehingga** hewan saya segera memperoleh pertolongan medis.
- **Acceptance Criteria:** Memprioritaskan `Branch.is_emergency_ready = true` & `is_24_hours = true` yang sedang buka; menampilkan `emergency_phone` aktif.

### `US-036` — Belanja Toko Online (`Ecommerce`) & Dukungan Kurir (`EP-14` | `Wave 2` | `P2` | `XL`)
> **Sebagai** Pemilik Hewan,
> **Saya ingin** berbelanja produk dari cabang petshop terdekat dengan pilihan ambil di cabang (*Pickup*), kirim kurir cabang, atau kurir pihak ketiga (GoSend/GrabExpress/JNE/J&T),
> **Sehingga** kebutuhan anabul dapat dibeli secara daring dan stok cabang tetap tersinkronisasi otomatis.
- **Acceptance Criteria:** Membutuhkan model `CustomerOrder`, `Shipment`, validasi stok transaksional via `InventoryService`, serta pelacakan status pengiriman.

### `US-037` — Portal & Aplikasi Pet Parent, Booking Online, Chat & Ulasan Terverifikasi (`EP-14` | `Wave 2` | `P2` | `XL`)
> **Sebagai** Pemilik Hewan (`PORTAL_CUSTOMER`),
> **Saya ingin** memesan janji temu 24/7, melihat Health Passport & progres grooming *live*, mengobrol dengan cabang/dokter (tele-triage), dan menulis ulasan terverifikasi pasca-transaksi,
> **Sehingga** saya selalu terhubung dengan perawatan anabul saya secara transparan.
- **Acceptance Criteria:** Membutuhkan persetujuan `ADR-0019` (isolasi principal `PORTAL_CUSTOMER` & flag pengungkapan eksplisit agar catatan klinis internal tidak pernah bocor).

### `US-038` — Login Google OAuth / Passkey / Email OTP & Penghapusan Akun Mandiri (`EP-14` | `Wave 2` | `P2` | `M`)
> **Sebagai** Pengguna atau Pemilik Hewan,
> **Saya ingin** masuk menggunakan Google OAuth/Passkey/Email OTP serta mengajukan penghapusan data pribadi secara mandiri sesuai UU PDP,
> **Sehingga** proses masuk lebih cepat dan kendali privasi data berada di tangan saya.
- **Acceptance Criteria:** Mempertahankan pemisahan principal (`TENANT_STAFF` vs `PORTAL_CUSTOMER`) dan pseudonimisasi aman tanpa merusak retensi rekam medis/pajak.

### `US-039` — Pelaporan BI Khusus & Ekspor Excel Multi-Cabang (`EP-15` | `Wave 2` | `P2` | `L`)
> **Sebagai** Pemilik Grup Multi-Cabang,
> **Saya ingin** melihat analitik kinerja lintas cabang dan mengekspor laporan pendapatan/stok/kunjungan ke Excel secara asinkron,
> **Sehingga** keputusan ekspansi dan evaluasi operasional cabang berbasis data akurat.
- **Acceptance Criteria:** Eksekusi ekspor berjalan via BullMQ `petcare.bulk` dengan hasil disimpan sebagai `FileAsset` privat + signed URL.

### `US-040` — Modul Laboratorium Dasar & Reservasi Stok Inventaris (`EP-15` | `Wave 2` | `P2` | `L`)
> **Sebagai** Dokter Hewan dan Manajer Inventaris,
> **Saya ingin** mengelola order & hasil laboratorium dasar (`ADR-0018`) serta reservasi stok & valuasi biaya FIFO/WAC (`ADR-0016`),
> **Sehingga** alur diagnostik lab terstruktur dan perhitungan HPP/margin stok lebih presisi.
- **Acceptance Criteria:** Wajib menyetujui `ADR-0016` & `ADR-0018` sebelum migrasi skema dimulai.

### `US-041` — Buku Besar Umum Penuh (`Full GL`), Bank Darah/ICU & Radiologi DICOM (`EP-16` | `Wave 3` | `P3` | `XL`)
> **Sebagai** Direktur Keuangan dan Direktur Rumah Sakit Hewan Enterprise,
> **Saya ingin** mengaktifkan akuntansi jurnal umum penuh (`Account`, `JournalEntry`), manajemen bank darah/ICU lanjutan, dan integrasi radiologi PACS/DICOM,
> **Sehingga** rumah sakit hewan skala besar dapat beroperasi pada satu platform terpadu.
- **Acceptance Criteria:** Konsumsi event sub-ledger (`invoice.issued`, `payment.succeeded`, `refund.succeeded`) dari `OutboxEvent` ke jurnal umum secara idempoten.

### `US-042` — AI Asistif Terkendali & Aplikasi Seluler Natif (`EP-16` | `Wave 3` | `P3` | `XL`)
> **Sebagai** Dokter Hewan dan Pemilik Hewan,
> **Saya ingin** menggunakan bantuan draf ringkasan AI yang selalu memerlukan tinjauan manusia (`ADR-0021`) serta aplikasi seluler natif iOS/Android,
> **Sehingga** beban administrasi berkurang tanpa mengorbankan kendali keputusan klinis.
- **Acceptance Criteria:** AI dilarang keras mendiagnosis, meresepkan, atau memfinalisasi secara otonom; setiap draf AI mencatat jejak audit `AiDraftGenerationLog`.
