# PetCare OS — Kontrak REST API Kanonis v1 (Finalisasi Fase 4)

- **Versi:** `2.1.0` (Finalisasi Fase 4 + Paket Pelengkap Fase 1 — Disinkronkan dengan `schema.prisma` [161 model, 59 enum] & 14 ADR `ACCEPTED` `0001`–`0014`)
- **Status Implementasi Aktual:** **Milestone M1A (Slice 1 Core — 30 endpoint Modul 1, Modul 2 & Audit Log)** telah diimplementasikan pada `apps/api` dan terverifikasi penuh melalui pengujian integrasi live PostgreSQL 16 + Redis (`m1-slice1.integration.spec.ts`); endpoint `M1B` (Files, Master Catalogs, Platform Break-Glass) serta `M2`–`M7` menyusul pada milestone berikutnya.
- **Base Path:** `/api/v1`
- **Tumpukan Teknologi:** NestJS Modular Monolith (`ADR-0001`), Node.js 24 LTS + PostgreSQL 16 LTS + Prisma 7.x (`ADR-0012`), Redis (`AOF + noeviction`) + BullMQ + Transactional Outbox (`ADR-0010`, `ADR-0013`), Penyimpanan Objek Privat Kompatibel-S3 (`ADR-0007`), OpenAPI 3.1 (`ADR-0009`).
- **Spesifikasi Pendamping Fase 4:**
  - `docs/api/OPENAPI.yaml` — Spesifikasi OpenAPI 3.1.0 yang dapat dibaca mesin (skema keamanan, header, skema DTO, path).
  - `docs/api/API-ERROR-CATALOG.md` — Kode HTTP kanonis, `error.code`, 46 entri `error.sub_code` yang dapat dibaca mesin, aturan anti-enumerasi, dan contoh JSON `snake_case`.
  - `docs/api/API-PERMISSION-MATRIX.md` — Permission RBAC kanonis, pipeline guard 8-tahap, gerbang entitlement, templat peran sistem, dan matriks baca/tulis lintas cabang.
  - `docs/api/API-EVENTS.md` — Katalog event Transactional Outbox, kontrak payload JSON, jalur antrean BullMQ, serta keamanan webhook masuk/keluar.
- **Disiplin Cakupan Eksplisit (Permukaan Fase 2+ yang Ditunda Dikecualikan dari v1):** Kontrak v1 ini secara sengaja mendefinisikan **nol endpoint** untuk fitur Fase 2+: Direktori Publik Berbasis Lokasi (`/discover/*`) & Pencari Publik Klinik Darurat 24 Jam (`/emergency/*`), Etalase/Pengiriman Ecommerce & Kurir (`/ecommerce/*`), Portal Pelanggan, Booking Online Publik, Ulasan Terverifikasi & Chat Real-Time (`/portal/*`, menunggu `ADR-0019`), Login Sosial Google OAuth/Passkey & Penghapusan Akun Mandiri (`/hapus-akun`), General Ledger Penuh (`/accounts`, `/journal-entries`), Laboratorium/Radiologi/DICOM (`/laboratory/*`), Bank Darah & ICU Lanjutan, Reservasi Inventaris (`/stock-reservations/*`, menunggu `ADR-0016`), Pelaporan Analitik/BI & Ekspor Excel (`/reports/*`), serta AI Asistif (`/ai/*`, menunggu `ADR-0021`).
- **Gerbang Rilis Ahli Pra-Produksi Tetap Dipertahankan:** Klinis (`ADR-0005`), Pajak/Keuangan (`ADR-0006`), Residensi Data Penyimpanan (`ADR-0007`), dan Batas Minimum Retensi (`ADR-0014`) membawa gerbang validasi ahli pra-produksi yang wajib dipenuhi sebelum penggunaan klinis/komersial secara langsung.

---

## 1. Konvensi API Global, Validasi & Tata Kelola OpenAPI (`ADR-0009`)

1. **Transport, Pengenal & Kebijakan Wire `snake_case` Penuh (Opsi A):** Hanya HTTPS (TLS 1.2+), `application/json; charset=utf-8`, pengenal UUID v4 (`@db.Uuid`, kecuali kode mata uang ISO 4217 seperti `IDR`). Sesuai keputusan Product Owner:
   - **Seluruh Batas Wire Eksternal = `snake_case`:** Seluruh body Permintaan JSON HTTP, Parameter Kueri (termasuk kolom `sort` yang diizinkan seperti `-created_at`), Respons Sukses (`data` & `meta`), Respons Error (`error`), dan Payload Event Asinkron / Webhook menggunakan kunci JSON **`snake_case`** — menghasilkan simetri 100% di seluruh JSON HTTP, Event, dan PostgreSQL (tabel/kolom `snake_case` sesuai `ADR-0012`).
   - **Lapisan Aplikasi Internal / Prisma (`ADR-0012`):** Model Prisma tetap `PascalCase` dan kolom TypeScript/Prisma internal tetap `camelCase`; batas DTO/serialisasi NestJS menerjemahkan secara bersih antara kontrak wire `snake_case` dan tipe domain/Prisma `camelCase` internal.
2. **Stempel Waktu (Timestamp) & Tanggal Bisnis:**
   - Stempel waktu: UTC ISO 8601 (`2026-12-16T14:30:00.000Z`).
   - Tanggal bisnis (`birth_date`, `queue_date`, `business_date`, `expires_at`, `next_due_date`, `incurred_date`, `effective_from`): string tanggal ISO (`YYYY-MM-DD`), dievaluasi terhadap `Branch.timezone ?? Organization.timezone`.
3. **Kebijakan Global Serialisasi Desimal-sebagai-String:** Setiap nilai moneter (`DECIMAL(20,4)`), kuantitas (`DECIMAL(20,6)`), berat (`DECIMAL(10,4)`), persentase pajak (`DECIMAL(10,4)`), dan nilai tukar (`DECIMAL(20,8)`) dikirimkan secara ketat sebagai **string numerik basis-10** (misalnya `"150000.0000"`, `"5.000000"`, `"11.0000"`). Angka floating-point JSON ditolak dengan `400 VALIDATION_ERROR`.
4. **Batas Validasi DTO NestJS yang Ketat:**
   - Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
   - Setiap properti tak terduga atau milik server di dalam body permintaan (`organization_id`, `status`, `subtotal`, `grand_total`, `finalized_at`, `quantity_on_hand`) ditolak (`400 VALIDATION_ERROR`).
   - Ukuran maksimum body JSON: `1 MB` (berkas biner menggunakan S3 PUT presigned melalui `/files/upload-url`). Array baris item dibatasi hingga `200` item per permintaan (opname stok hingga `500` baris per batch patch).
   - Objek `where` Prisma arbitrer **dilarang keras**; seluruh filter dan kunci pengurutan masuk daftar izin (allow-list) per endpoint.
5. **Pembuatan Versi & Gerbang Drift OpenAPI CI:** Penambahan non-breaking tetap di `/api/v1`; perubahan breaking berpindah ke `/api/v2` dengan header `Deprecation`, `Sunset`, dan `Link`. Dekorator Swagger NestJS menghasilkan OpenAPI 3.1 di CI dan menggagalkan build jika menyimpang dari `docs/api/OPENAPI.yaml` dan klien Next.js yang dihasilkan.

---

## 2. Autentikasi, Isolasi Tenant & Pipeline Otorisasi 8-Tahap

### 2.1 Transport Autentikasi Ganda (`ADR-0011`)
| Permukaan Klien | Mekanisme Transport | Perlindungan CSRF & Pencabutan |
|---|---|---|
| **Peramban Web (Next.js App Router)** | Cookie `HttpOnly; Secure; SameSite=Lax` (`pc_access` 10–15 menit + `pc_refresh` opaque yang dirotasi) | Header double-submit `X-CSRF-Token` wajib + pemeriksaan ketat `Origin` pada seluruh mutasi non-GET; JS tidak pernah membaca token. |
| **Non-Peramban / Integrasi API** | `Authorization: Bearer <access-token>` + refresh token yang dirotasi | Pencabutan diverifikasi melalui penyimpanan pencabutan Redis (`UserSession.revokedAt`, `Membership.status`, `User.isActive`). |

### 2.2 Header Permintaan Standar
```http
# Browser Web:
Cookie: pc_access=<token>; pc_refresh=<token>
X-CSRF-Token: <csrf-token>

# Non-Browser / Integration:
Authorization: Bearer <access-token>

# Scoped Context, Reliability & Tracing:
Content-Type: application/json
X-Organization-Id: <authorized-organization-uuid>
X-Branch-Id: <authorized-branch-uuid>
Idempotency-Key: <client-unique-key-max-128-chars>
X-Correlation-Id: <optional-uuid>
```

### 2.3 Permukaan Principal & Pola Cakupan (`ADR-0002`, `ADR-0003`, `ADR-0008`)
- **`TENANT_STAFF`** (`/api/v1/*`): Endpoint operasional tenant.
- **`PLATFORM_ADMIN`** (`/api/v1/platform/*`): Permukaan dukungan break-glass yang terisolasi; wajib MFA + `PlatformAdminAccessGrant` aktif (`METADATA_ONLY` secara default — SOAP klinis/berkas diblokir).
- **Pola Cakupan (Scope Patterns):**
  - `PUBLIC`: Tanpa autentikasi (hanya `@PublicEndpoint()`).
  - `AUTH_ONLY`: Pengguna terautentikasi sebelum pemilihan organisasi (`/me`, `/me/organizations`, `POST /organizations`).
  - `ORG_WIDE`: Memerlukan `X-Organization-Id`; `X-Branch-Id` opsional/diabaikan.
  - `ORG_READ_BRANCH_WRITE`: Memerlukan `X-Organization-Id`; pembacaan `GET` kontinuitas klinis diizinkan lintas cabang dalam organisasi yang sama (dicatat ke `MedicalAccessLog`); penulisan memerlukan `X-Branch-Id` yang berwenang.
  - `BRANCH_SCOPED`: Memerlukan `X-Organization-Id` + `X-Branch-Id` yang berwenang (atau `Membership.branchScopeMode = ALL_BRANCHES` untuk daftar tingkat organisasi). Ketidakcocokan apa pun antara `X-Branch-Id` dan `branchId` resource target **gagal tertutup (fails closed)** (`403` intra-org, `404` lintas-org) dan menulis `AuditLog(outcome: DENIED)`.
  - `CENTRAL_INVENTORY`: Untuk gudang pusat (`branchId = null`) dan transfer antar-cabang; memerlukan izin inventaris pusat atau `ALL_BRANCHES`.

### 2.4 Pipeline Guard Backend Default-Deny 8-Tahap (Ringkasan — Detail di `API-PERMISSION-MATRIX.md`)
1. Autentikasi & pencabutan Redis (`401`) → 2. Pengguna aktif & kecocokan rute `PrincipalType` (`403`) → 3. `Membership` & `Organization` aktif untuk `X-Organization-Id` (`403`) → 4. Pemeriksaan `OrganizationEntitlement` & baca-saja saat langganan berakhir (`403 ENTITLEMENT_REQUIRED` / `SUBSCRIPTION_SUSPENDED`) → 5. `X-Branch-Id` vs `MembershipBranch` / `branchScopeMode` fail-closed (`403`) → 6. `Permission` RBAC efektif (`403`) → 7. Kepemilikan resource, kekekalan siklus hidup & `version` optimistik (`404`/`409`/`422`) → 8. PostgreSQL `SET LOCAL app.current_organization_id` RLS + Composite Tenant FK (`ADR-0002`, `ADR-0012`).

---

## 3. Envelope, Paginasi Kursor Deterministik, Idempotensi & Konkurensi

### 3.1 Envelope Respons (`snake_case`)
```json
// Success (single or collection)
{
  "data": {},
  "meta": {
    "request_id": "7a8b9c0d-1234-4abc-9def-0123456789ab",
    "next_cursor": null,
    "has_more": false
  }
}

// Error (see docs/api/API-ERROR-CATALOG.md)
{
  "error": {
    "code": "BUSINESS_RULE_VIOLATION",
    "sub_code": "INSUFFICIENT_STOCK",
    "message": "Available stock is insufficient for requested dispensing quantity",
    "details": [{ "field": "items[0].quantity", "code": "INSUFFICIENT_STOCK", "available": "2.000000", "requested": "5.000000" }],
    "request_id": "7a8b9c0d-1234-4abc-9def-0123456789ab"
  }
}
```

### 3.2 Paginasi, Penyaringan & Pengurutan (Parameter Kueri `snake_case`)
- Konvensi kueri: `?limit=25&cursor=<base64url>&sort=-created_at&search=<query>&status=<ENUM>`
- `limit`: default `25`, maks `100`.
- `cursor`: pengkodean JSON base64url opaque `{ v: <sort_field_value>, id: <uuid> }` dengan tie-breaker SQL deterministik `(sort_col DESC/ASC, id DESC/ASC)` sehingga penyisipan konkuren tidak pernah melompati atau menduplikasi baris.
- `search`: bercakupan tenant; didukung oleh indeks GIN `pg_trgm` pada `customers.full_name`, `pets.name`, `products.name`.

### 3.3 Idempotensi (`ADR-0013`) & Penguncian Optimistik (`ADR-0012`)
- **Endpoint wajib `Idempotency-Key` (21 rute — disinkronkan 1-ke-1 dengan `x-idempotency-required` di `docs/api/OPENAPI.yaml`):** `POST /subscription/checkout`, `POST /subscription/change-plan`, `POST /encounters/:id/finalize`, `POST /encounters/:id/amendments`, `POST /dispensings/:id/confirm`, `POST /medication-administrations` *(bersyarat: wajib apabila `source_warehouse_id` disertakan)*, `POST /inventory/adjustments`, `POST /stock-counts/:id/approve`, `POST /stock-transfers/:id/ship`, `POST /stock-transfers/:id/receive`, `POST /purchase-orders/:id/receive`, `POST /supplier-returns/:id/ship`, `POST /surgeries/:id/materials`, `POST /sales/:id/complete`, `POST /invoices/:id/issue`, `POST /invoices/:id/void`, `POST /credit-notes/:id/issue`, `POST /payments`, `POST /payments/:id/verify-manual`, `POST /payments/:id/refunds`, `POST /customers/:id/loyalty/adjust`.
- **Perilaku:** Dibatasi oleh `(organization_id, endpoint_key, idempotency_key)` pada `idempotency_records`. Kunci sama + SHA-256 `requestHash` sama + `COMPLETED` → pemutaran ulang respons persis sama; `requestHash` berbeda → `409 IDEMPOTENCY_CONFLICT`; `IN_PROGRESS` konkuren → `409 IDEMPOTENCY_IN_PROGRESS` + `Retry-After`.
- **Konkurensi Optimistik (`version`):** Kolom integer `version` wajib disertakan pada seluruh permintaan mutasi `PATCH` dan transisi status untuk **15 agregat berversi**: `Appointment`, `Encounter`, `Prescription`, `Dispensing`, `Admission`, `Surgery`, `PurchaseOrder`, `StockCount`, `StockTransfer`, `Invoice`, `Sale`, `CashSession`, `GroomingBooking`, `BoardingReservation`, `PromoVoucher`. Ketidakcocokan mengembalikan `409 OPTIMISTIC_LOCK_CONFLICT`.

---

## 4. Arsitektur Mendalam untuk 8 Area Fokus Kritis

### 4.1 Isolasi Tenant & Pertahanan CSRF Sesi (`ADR-0002`, `ADR-0003`, `ADR-0011`)
- `organization_id` yang dikirim oleh klien di dalam body/kueri ditolak (`forbidNonWhitelisted: true`); konteks tenant diturunkan secara eksklusif dari principal terautentikasi + `X-Organization-Id` yang terverifikasi.
- Setiap permintaan tenant dieksekusi di dalam `TransactionContext` yang memanggil `SELECT set_config('app.current_organization_id', $orgId, true)` di bawah peran `petcare_app (NOBYPASSRLS)`.
- Setiap pencarian resource berdasarkan ID yang tidak ditemukan dalam organisasi aktif pemanggil mengembalikan **`404 RESOURCE_NOT_FOUND`** (tidak pernah `403`, mencegah enumerasi UUID lintas tenant) sembari menulis `AuditLog(outcome: DENIED)` secara internal.
- Klien cookie web yang memanggil `POST /auth/refresh` WAJIB lolos validasi ketat header `Origin` + verifikasi `X-CSRF-Token` (mencegah serangan refresh-CSRF).

### 4.2 Finalisasi & Amandemen Rekam Medis (`ADR-0005` — Baseline Rekayasa + Gerbang Dokter Hewan Pra-Produksi)
- **Fase Draf (`DRAFT` / `IN_PROGRESS` / `PENDING_REVIEW`):** Simpan otomatis melalui `PATCH /encounters/:id/draft` mewajibkan `version`. Tab yang usang menerima `409 OPTIMISTIC_LOCK_CONFLICT` disertai metadata state server terbaru sehingga catatan tidak pernah hilang secara diam-diam.
- **Finalisasi Atomik (`POST /encounters/:id/finalize` — mewajibkan `Idempotency-Key` & `version`):** Mewajibkan `clinical.encounter.finalize`, akses cabang, `version`, `attestation: true`, dan opsional `finalization_note`. Di dalam SATU transaksi: memvalidasi peran klinisi & kolom wajib, menetapkan `status = FINALIZED`, `finalizedAt`, `finalizedByUserId`, `attestationConfirmed = true`, `version + 1`, mengunci seluruh baris `FileAsset` tertaut (`isLockedByFinalizedRecord = true`), menyisipkan `AuditLog`, dan menyisipkan `OutboxEvent(encounter.finalized)`. Mewajibkan `Idempotency-Key` memastikan percobaan ulang setelah koneksi Wi-Fi klinik terputus memutar ulang `200 OK` dengan aman alih-alih memunculkan `409 OPTIMISTIC_LOCK_CONFLICT` palsu.
- **Batas Pembekuan Penuh (Termasuk Unggahan Berkas Baru):** Setelah berstatus `FINALIZED` atau `AMENDED`, `PATCH /encounters/:id/draft`, `POST /observations`, `POST /diagnoses`, `POST /treatment-plans`, `POST /procedures`, `POST /files/upload-url` yang menargetkan `owner_resource_type = ENCOUNTER`, dan `DELETE /files/:id` (terkunci) semuanya ditolak dengan `422 ENCOUNTER_FINALIZED` / `422 FINALIZED_FILE_LOCKED`. Berkas pendukung yang ditambahkan pasca-finalisasi WAJIB dilampirkan ke `owner_resource_type = MEDICAL_AMENDMENT`.
- **Void vs Amandemen:** `POST /encounters/:id/void` diizinkan **hanya sebelum finalisasi** (`422 VOID_NOT_ALLOWED_POST_FINALIZATION` jika sudah difinalisasi). Koreksi pasca-finalisasi menggunakan `POST /encounters/:id/amendments` (**mewajibkan `Idempotency-Key`** untuk mencegah pembuatan amandemen ganda saat percobaan ulang), membuat `MedicalAmendment` yang bersifat append-only (`amendment_type: ADDENDUM | CORRECTION | ENTERED_IN_ERROR`, wajib `reason`, `amended_content`, opsional `target_section`/`target_record_id`/`previous_value_snapshot`) serta mentransisikan `Encounter.status = AMENDED` + `OutboxEvent(encounter.amended)`.

### 4.3 Peresepan, Dispensing & Pemberian Obat (`ADR-0004`, `ADR-0015*`)
- **Pemisahan Ketat 3 Konsep:**
  1. `POST /prescriptions` (`DRAFT`) dan `POST /prescriptions/:id/review` (`AUTHORIZED`): hanya niat klinis — **tidak pernah mengurangi stok**.
  2. `POST /prescriptions/:id/dispensings` (`DRAFT`) mewajibkan `warehouse_id` eksplisit (harus cocok dengan cabang aktif) dan `items[{ prescription_item_id, product_variant_id, product_batch_id?, quantity }]`.
  3. `POST /dispensings/:id/confirm` (**mewajibkan `Idempotency-Key` & `version`**): Satu transaksi ACID melalui `TransactionContext`: mengunci baris `Prescription` & `PrescriptionItem` (`FOR UPDATE` diurutkan berdasarkan ID); memverifikasi status dalam (`AUTHORIZED`, `PARTIALLY_DISPENSED`), `expiresAt`, `quantityDispensed + qty <= quantityPrescribed` (`422 PRESCRIPTION_OVER_DISPENSE`); memeriksa `ProductBatch.isRecalled == false` (`422 BATCH_RECALLED`) dan `expiresAt >= branchLocalDate` (`422 BATCH_EXPIRED`); memanggil `InventoryService.postMovements()` (pengurutan kunci deterministik, menyisipkan `StockMovement(DISPENSING)`, memperbarui `StockBalance` secara sinkron); memperbarui `PrescriptionItem.quantityDispensed` & `Prescription.status` (`PARTIALLY_DISPENSED` atau `DISPENSED`); menulis `ControlledMedicineLog` jika `DrugProfile.isControlledSubstance == true`, `AuditLog`, serta `OutboxEvent(dispensing.confirmed)`.
  4. **Kekekalan Pasca-Konfirmasi & Pengembalian Obat:** Setelah `Dispensing.status = CONFIRMED`, catatan tersebut tidak dapat diubah (`POST /dispensings/:id/cancel` hanya berlaku untuk `DRAFT`). Pengembalian obat fisik atau koreksi dispensing pasca-konfirmasi TIDAK PERNAH memutasi atau menghapus `Dispensing` berstatus `CONFIRMED`; sebagai gantinya sistem mencatat `StockMovement(RETURN)` kompensasi (merujuk ke dispensing asli), menerbitkan `CreditNote`/`Refund` jika sudah difakturkan, dan menambahkan entri `ControlledMedicineLog` kompensasi jika termasuk obat terkontrol.
  5. `POST /medication-administrations`: mencatat pemberian dosis aktual kepada pasien (rute, dosis, stempel waktu). Jika `source_warehouse_id` disertakan (stok bangsal rawat inap), secara atomik mencatat `StockMovement(CONSUMPTION)` + `ControlledMedicineLog` (jika obat terkontrol) menggunakan `Idempotency-Key`.

### 4.4 Pergerakan Inventaris & Proyeksi Sinkron (`ADR-0004`)
- Tidak ada endpoint yang pernah memutasi `StockBalance` secara langsung. Setiap perubahan stok (`POST /inventory/adjustments`, `POST /stock-counts/:id/approve`, `POST /stock-transfers/:id/ship|receive`, `POST /purchase-orders/:id/receive`, `POST /dispensings/:id/confirm`, `POST /sales/:id/complete`, `POST /surgeries/:id/materials`) mengalir melalui `InventoryService.postMovements()` di dalam transaksi ACID.
- **Pencegahan Deadlock:** Penulisan multi-baris secara kanonis mengurutkan kunci saldo target berdasarkan `(warehouse_id, product_variant_id, batch_id NULLS FIRST)` sebelum `SELECT ... FOR UPDATE` pada `stock_balances`.
- **Penegakan Blind Stock Opname:** Apabila `StockCount.isBlindCount == true` dan `status` adalah `DRAFT` atau `IN_PROGRESS`, serializer DTO `GET /stock-counts/:id` **secara eksplisit menghilangkan** `system_quantity` dan `variance_quantity` (`null`/dihilangkan di wire — tidak pernah mengandalkan penyembunyian di sisi UI).

### 4.5 Pembayaran, Klaim Penagihan, Nota Kredit, Pengembalian Dana & Webhook (`ADR-0006`, `ADR-0013`)
- **Total Terhitung Server & Anti-Penagihan-Ganda:** Server menghitung ulang `subtotal`, `TaxRate` per baris, `discountTotal`, dan `grandTotal` dari harga katalog otoritatif (`Decimal(20,4)`). Penerbitan faktur (`POST /invoices/:id/issue`, `Idempotency-Key`) mengunci `DocumentSequence` untuk mencetak `invoiceNumber` dan menegakkan `uq_invoice_lines_active_billing_claim` (`is_active_claim = true`) guna mencegah penagihan ganda (`422 DOUBLE_BILLING_CONFLICT`).
- **Void vs Nota Kredit vs Pengembalian Dana (Refund):**
  - `POST /invoices/:id/void` (`Idempotency-Key`): diizinkan HANYA ketika `amountPaid == 0` (`422 INVOICE_HAS_ACTIVE_PAYMENTS`); menetapkan `status = VOIDED` dan secara atomik menetapkan `InvoiceLine.isActiveClaim = false` sehingga item sumber yang dapat ditagihkan dapat difakturkan ulang dengan bersih.
  - Koreksi faktur yang telah diterbitkan/dibayar menggunakan `POST /credit-notes` + `POST /credit-notes/:id/issue` (`Idempotency-Key`) yang menambah `Invoice.amountCredited`, dan `POST /payments/:id/refunds` (`Idempotency-Key`) yang memvalidasi `SUM(active refunds) + amount <= Payment.amount` (`422 REFUND_EXCEEDS_PAYMENT`).
  - **Pengembalian Dana Tunai & Siklus Hidup Refund:** Pengembalian dana tunai (`Payment.paymentMethod == CASH` atau pencairan dari laci kas) mewajibkan `CashSession` berstatus `OPEN` yang aktif (`422 CASH_SESSION_REQUIRED`) dan secara atomik menambahkan `CashMovement(REFUND_PAYOUT)` bernilai negatif saat penyelesaian. Organisasi dengan ambang batas `ApprovalWorkflow` yang dikonfigurasi mengarahkan pengembalian dana melalui `RefundStatus: REQUESTED -> APPROVED -> PROCESSING -> SUCCEEDED` sebelum pencairan dari laci kas atau penyedia pembayaran dieksekusi.
- **Penyelesaian Pembayaran Sinkron vs Asinkron & Alokasi Terpisah (Split Allocation):**
  - Metode yang diselesaikan kasir (`CASH`, `CARD`, `BANK_TRANSFER`, `INSURANCE`) diselesaikan secara sinkron (`Payment.status = SUCCEEDED`), mengalokasikan secara atomik ke 1 atau lebih faktur melalui `PaymentAllocation` (memverifikasi `SUM(allocations) <= payment.amount` [`422 PAYMENT_OVER_ALLOCATION`] dan `amountPaid + alloc <= grandTotal - amountCredited`). Pembayaran tunai mewajibkan `CashSession` berstatus `OPEN` yang aktif (`422 CASH_SESSION_REQUIRED`) dan menambahkan `CashMovement(SALE_PAYMENT)`.
  - Metode gateway asinkron/QRIS dinamis (`ONLINE_GATEWAY`) diinisialisasi dengan `Payment.status = PENDING` tanpa mengkredit `Invoice.amountPaid` secara prematur; penyelesaian dan penerapan `PaymentAllocation` terjadi secara atomik hanya setelah `POST /webhooks/payments/:provider` terverifikasi.
- **Webhook Pembayaran Masuk (`POST /webhooks/payments/:provider`):** Body HTTP mentah dipertahankan untuk verifikasi HMAC yang aman terhadap serangan timing + pemeriksaan timestamp anti-replay + deduplikasi `PaymentWebhookEvent` `UNIQUE (provider, provider_event_id)` + rekonsiliasi nominal/mata uang/referensi.

### 4.6 Rawat Inap Rumah Sakit, Okupansi Tempat Tidur & Pemulangan Pasien
- `POST /admissions` membuat `Admission(ADMITTED)` + `BedAssignment` awal opsional + `OutboxEvent(patient.admitted)`.
- `POST /admissions/:id/bed-assignments` memvalidasi bahwa target `Ward`, `Room`, dan `Bed` aktif (`isActive == true`, `deletedAt == null`; jika tidak, `422 INACTIVE_FACILITY_RESOURCE`) serta cocok dengan `Admission.branchId`, kemudian secara atomik melepaskan `BedAssignment` aktif sebelumnya (`releasedAt = now()`) dan menyisipkan `BedAssignment` baru dalam satu transaksi — didukung indeks unik parsial PostgreSQL pada `bed_id` (`409 BED_ALREADY_OCCUPIED`) dan `admission_id` (`409 PATIENT_ALREADY_ASSIGNED_BED`).
- `POST /admissions/:id/discharge` menerima `version`, opsional `outcome_status: DISCHARGED | TRANSFERRED | DECEASED` (default `DISCHARGED`), dan opsional `discharge_summary_id`; di dalam satu transaksi ACID endpoint ini melepaskan `BedAssignment` aktif, mentransisikan `Admission.status` ke `outcome_status` terminal, menetapkan `dischargedAt`, serta memancarkan `OutboxEvent(patient.discharged)` yang membawa `outcome_status`.

### 4.7 Alur Kerja Pembedahan (Surgery)
- API stepper menegakkan siklus hidup eksplisit: `POST /surgeries` (`REQUESTED`/`SCHEDULED`) → `PUT /surgeries/:id/team` → `POST /surgeries/:id/consents` (menautkan `Consent` bertanda tangan) → `POST /surgeries/:id/checklists` (`PRE_OP`/`SIGN_IN`/`TIME_OUT`/`SIGN_OUT`) → `POST /surgeries/:id/start` (memvalidasi gerbang pra-operasi `ClinicalProtocol` klinik yang dapat dikonfigurasi, misalnya persetujuan bertanda tangan & daftar periksa, lalu beralih ke `IN_PROGRESS`) → `POST /surgeries/:id/anesthesia` + `POST /anesthesia-records/:id/observations` → `POST /surgeries/:id/notes` (`SurgicalNote`) → `POST /surgeries/:id/materials` (`Idempotency-Key`, mencatat `StockMovement(CONSUMPTION)`) → `POST /surgeries/:id/recovery` → `POST /surgeries/:id/complete`.
- **Pembekuan Pasca-Operasi Atomik (`POST /surgeries/:id/complete`):** Di dalam satu transaksi ACID, memvalidasi `version`, menetapkan `Surgery.status = COMPLETED` & `completedAt = now()`, membekukan seluruh `AnesthesiaRecord.finalizedAt = now()` dan `SurgicalNote.finalizedAt = now()` yang tertaut (memblokir penyuntingan lanjutan sesuai `ADR-0005`), mengunci baris `FileAsset` bedah (`isLockedByFinalizedRecord = true`), dan menulis `AuditLog`.

### 4.8 Pencatatan Audit, Penegakan Append-Only & Audit Pembacaan Klinis (`ADR-0002`, `ADR-0005`, `ADR-0011`)
- Setiap mutasi sensitif (transfer kepemilikan, perubahan peran/cabang, finalisasi/void/amandemen encounter, peninjauan/dispensing resep, penyesuaian stok/persetujuan opname, penerbitan/void faktur, pembayaran/refund, penutupan sesi kas, pseudonimisasi pelanggan, pemberian akses break-glass platform) serta setiap otorisasi yang ditolak (`403`/`404` lintas tenant) menulis baris `AuditLog` append-only berisi `actorType`, `outcome`, `correlationId`, `ipAddress`, `userAgent`, dan `metadata` yang sepenuhnya disunting dari PII/SOAP.
- Setiap pembacaan klinis (`GET /pets/:id/timeline`, `GET /pets/:petId/encounters`, `GET /encounters/:id`, `GET /prescriptions/:id`, `GET /admissions/:id`, `GET /surgeries/:id`, `GET /files/:id/download-url` pada aset klinis) menulis entri `MedicalAccessLog` append-only.
- **Jaminan Append-Only Tingkat API:** Sesuai desain, **nol endpoint `PATCH` atau `DELETE` tersedia** untuk `audit-logs`, `medical-access-logs`, `pharmacy/controlled-logs`, atau `inventory/movements`, memperkuat kekekalan PostgreSQL pada permukaan HTTP.

---

## 5. Spesifikasi REST API Per Modul (15 Modul yang Disetujui)

*(Skema lengkap DTO Request/Response OpenAPI 3.1 berada di `docs/api/OPENAPI.yaml`; kode RBAC persis berada di `docs/api/API-PERMISSION-MATRIX.md`; sub-kode error berada di `docs/api/API-ERROR-CATALOG.md`; skema event asinkron berada di `docs/api/API-EVENTS.md`.)*

### Modul 1 — Autentikasi, Sesi, MFA, Organisasi, Cabang & Departemen (`Platform Core`)
- **Entitlement:** Core Platform (pembuatan cabang memeriksa `limit.max_branches`).
- **Endpoint:**
  - `POST /auth/register` (`PUBLIC`) — Req: `{ email, password, full_name, phone?, transport?: "COOKIE"|"BEARER" }` → Res: `201 { user, verification_required, csrf_token? | access_token?, refresh_token? }`. Aturan: hash Argon2id, langsung membuat sesi agar pengguna masuk ke onboarding tanpa login ulang, mengirim email verifikasi sekali pakai (TTL 24 jam), dan mengembalikan `409 EMAIL_ALREADY_REGISTERED` bila email sudah terdaftar.
  - `POST /auth/verify-email` (`PUBLIC`) — Req: `{ token }` → Res: `200 { verified: true }`. Memvalidasi & menghapus token verifikasi sekali pakai (hash SHA-256 di Redis) lalu mengisi `users.email_verified_at`.
  - `POST /auth/resend-verification` (`AUTH_ONLY`) — Res: `200 { already_verified, sent }`. Mengirim ulang email verifikasi dengan jeda 60 detik (`429 RATE_LIMITED`).
  - `POST /auth/login` (`PUBLIC`) — Req: `{ email, password, transport?: "COOKIE"|"BEARER" }` → Res: `200 { user, mfa_required, mfa_challenge_token?, access_token? }`. Aturan: dibatasi rate limit + penguncian progresif (`failedLoginAttempts`/`lockedUntil`).
  - `POST /auth/mfa/verify` (`PUBLIC`) — Req: `{ mfa_challenge_token, code }` → Res: `200 { user, access_token? }`.
  - `POST /auth/logout` (`AUTH_ONLY`) — Mencabut `UserSession` saat ini + menginvalidasi cache Redis → `200 { revoked: true }`.
  - `POST /auth/refresh` (`PUBLIC`) — Merotasi refresh token opaque; transport `COOKIE` web menegakkan validasi ketat `Origin` + `X-CSRF-Token`; penggunaan ulang token yang sudah dirotasi mencabut seluruh `tokenFamilyId` + mencatat peringatan keamanan (`AuditLog`).
  - `POST /auth/forgot-password` / `POST /auth/reset-password` (`PUBLIC`) — Alur reset anti-enumerasi (mengirim email tautan 30 menit); reset menetapkan sandi baru, menandai `email_verified_at`, dan mencabut seluruh sesi aktif (juga dipakai untuk aktivasi kata sandi staf undangan ber-TTL 72 jam).
  - `POST /me/mfa/enroll` & `POST /me/mfa/confirm` (`AUTH_ONLY`) — Mendaftarkan & memverifikasi TOTP `MfaFactor` + kode pemulihan sekali pakai.
  - `GET /me` (`AUTH_ONLY`) — Mengembalikan `User` saat ini, status MFA, `email_verified_at`, dan `can_create_organization`.
  - `GET /me/organizations` (`AUTH_ONLY`) — Menampilkan daftar `Membership` aktif, `Branch` yang diberikan akses, ringkasan peran efektif, entitlement yang terselesaikan, serta daftar `permissions` efektif untuk menyaring menu UI.
  - `POST /organizations` (`AUTH_ONLY`, khusus pendaftar baru atau `ORG_OWNER`) — Req: `{ name, slug, business_type, country_code?, locale?, timezone?, currency_code?, default_branch_name? }` → Transaksi ACID yang membuat `Organization`, `OrganizationLocalization`, `Branch` default, `Role` sistem, `Membership(ALL_BRANCHES)` pemilik, serta `Subscription` uji coba awal + `OrganizationEntitlement`. Menolak staf undangan dengan `403 ORGANIZATION_CREATION_NOT_ALLOWED`.
  - `GET /organizations/current` & `PATCH /organizations/current` (`ORG_WIDE`, `org.settings.read|update`) — Melihat/memperbarui profil organisasi & lokalisasi (`blind_stock_opname`, `tax_registration_no`, `is_tax_registered`, `timezone`).
  - `GET /branches`, `POST /branches`, `PATCH /branches/:branchId` (`ORG_WIDE` / `BRANCH_SCOPED`, `org.branch.read|manage`) — `POST` menegakkan `limit.max_branches` secara transaksional; mendukung atribut lokasi (`latitude`, `longitude`, `province_code`..`village_code`), `is_24_hours`, `is_emergency_ready`, `emergency_phone`, & `is_public_listed` (siap untuk Fase 2); hapus lunak melalui `is_active: false`.
  - `GET /branches/:branchId/operating-hours`, `PUT /branches/:branchId/operating-hours` (`BRANCH_SCOPED`, `org.branch.read|manage`) — Mengatur jadwal jam operasional 7 hari (`day_of_week: 0..6`, `is_closed`, `open_time`, `close_time` pada zona waktu lokal cabang).
  - `GET /branches/:branchId/holidays`, `POST /branches/:branchId/holidays`, `DELETE /branches/:branchId/holidays/:holidayId` (`BRANCH_SCOPED`, `org.branch.read|manage`) — Mengelola hari libur khusus cabang (`BranchHoliday`).
  - `PUT /branches/:branchId/static-qris` (`BRANCH_SCOPED`, `org.branch.manage`) — Menautkan `FileAsset(READY)` sebagai gambar QRIS statis cabang beserta `static_qris_merchant_name`.
  - `GET /branches/:branchId/departments`, `POST /branches/:branchId/departments`, `PATCH /departments/:id` (`BRANCH_SCOPED`, `org.department.read|manage`).
  - `GET /platform/organizations/:orgId/diagnostics`, `POST /platform/access-grants`, `POST /platform/access-grants/:id/revoke` (`PLATFORM_ADMIN`, MFA wajib) — Akses break-glass berbatas waktu yang diaudit (default `scope: METADATA_ONLY`; SOAP/berkas disunting/diblokir).

### Modul 2 — Keanggotaan Staf, Peran Bercakupan Cabang & Langganan SaaS (`Platform Core`)
- **Endpoint:**
  - `GET /memberships`, `POST /memberships/invite`, `PATCH /memberships/:id` (`ORG_WIDE`, `org.membership.read|manage`, `limit.max_staff` saat undangan) — Memperbarui `status` (`SUSPENDED`/`REVOKED`) langsung menginvalidasi cache autentikasi/izin Redis + `AuditLog`.
  - `PUT /memberships/:id/branches` (`ORG_WIDE`, `org.membership.manage`) — Req: `{ branch_scope_mode: "EXPLICIT"|"ALL_BRANCHES", branch_ids: uuid[] }` — memvalidasi seluruh `branch_ids` milik organisasi aktif.
  - `PUT /memberships/:id/roles` (`ORG_WIDE`, `org.membership.manage`) — Req: `{ assignments: [{ role_id, branch_id?: uuid|null }] }` — menegakkan anti-eskalasi (pemanggil tidak dapat memberikan izin melebihi miliknya sendiri) & keunikan yang aman terhadap null (null-safe).
  - `GET /roles`, `POST /roles`, `PATCH /roles/:id`, `GET /permissions` (`ORG_WIDE`, `org.role.read|manage`) — `PATCH` menolak `Role.isSystem == true` dengan `422 SYSTEM_ROLE_IMMUTABLE`.
  - `GET /subscription/current`, `GET /subscription/entitlements`, `GET /subscription/usage`, `POST /subscription/checkout` (`Idempotency-Key`), `POST /subscription/change-plan` (`Idempotency-Key`) (`ORG_WIDE`, `org.billing.read|manage`) — Memancarkan outbox event `subscription.changed` & menginvalidasi cache entitlement.

### Modul 3 — Penyimpanan Objek Privat (`File Storage` — `ADR-0007`)
- **Endpoint:**
  - `POST /files/upload-url` (`ORG_WIDE` / `BRANCH_SCOPED`, `file.upload`) — Req: `{ owner_resource_type, owner_resource_id, original_file_name, declared_mime_type, size_bytes, is_shared_with_customer? }` → Res: `201 { file_asset_id, upload_url, expires_at, required_headers }`. Memvalidasi MIME yang diizinkan (memblokir `text/html`, `image/svg+xml`, berkas eksekusi), ukuran maks (`25 MB`), kepemilikan resource, dan menolak melampirkan berkas baru ke `Encounter` berstatus `FINALIZED`/`AMENDED` (`422 ENCOUNTER_FINALIZED`; lampirkan ke `MEDICAL_AMENDMENT` sebagai gantinya).
  - `POST /files/:id/confirm` (`ORG_WIDE` / `BRANCH_SCOPED`, `file.upload`) — Memverifikasi objek ada di S3/R2, menetapkan `uploadStatus = QUARANTINED`, mengantrekan job pemindaian magic-byte/malware/EXIF BullMQ (`READY` atau `REJECTED`).
  - `GET /files/:id/download-url` (Otorisasi berbasis resource) — Memverifikasi `uploadStatus == READY`, memeriksa izin resource & cabang, mencatat `MedicalAccessLog` jika bersifat klinis (`ENCOUNTER`, `CONSENT`, `SURGERY`), mengembalikan `{ download_url, expires_at }` (TTL 60–300 detik).
  - `DELETE /files/:id` (Berbasis resource, `file.delete`) — Menghapus lunak `FileAsset`; menolak dengan `422 FINALIZED_FILE_LOCKED` apabila `isLockedByFinalizedRecord == true`.

### Modul 4 — Katalog Referensi Master (`Platform / Domain Catalogs`)
- **Endpoint:**
  - `GET /catalogs/species`, `GET /catalogs/species/:speciesId/breeds`, `GET /catalogs/currencies` (`ORG_WIDE`, katalog global baca-saja terautentikasi).
  - `GET /catalogs/diagnoses`, `POST /catalogs/diagnoses` (`ORG_WIDE`, `clinical.catalog.read|manage`) — Menampilkan katalog global + `DiagnosisCatalog` kustom organisasi (keunikan aman-null `(org, codeSystem, code)`).
  - `GET /catalogs/observation-types`, `POST /catalogs/observation-types` (`ORG_WIDE`, `clinical.catalog.read|manage`).
  - `GET /catalogs/procedures`, `POST /catalogs/procedures`, `PATCH /catalogs/procedures/:id` (`ORG_WIDE`, `clinical.catalog.read|manage`).
  - `GET /catalogs/services`, `POST /catalogs/services`, `PATCH /catalogs/services/:id` (`ORG_WIDE`, `scheduling.catalog.read|manage`).
  - `GET /catalogs/resources`, `POST /catalogs/resources`, `PATCH /catalogs/resources/:id` (`BRANCH_SCOPED`, `scheduling.resource.read|manage`).
  - `GET /catalogs/units-of-measure`, `POST /catalogs/units-of-measure`, `GET /catalogs/product-categories`, `POST /catalogs/product-categories`, `PATCH /catalogs/product-categories/:id` (`ORG_WIDE`, `inventory.catalog.read|manage`).
  - `GET /catalogs/tax-rates`, `POST /catalogs/tax-rates`, `PATCH /catalogs/tax-rates/:id` (`ORG_WIDE`, `finance.tax.read|manage`) — `rate_percent` string desimal, berlaku berdasarkan tanggal efektif.

### Modul 5 — Manajemen Pelanggan & Pasien (`Customer` & `Patient`)
- **Cakupan:** `ORG_WIDE` (`GET /pets/:id/timeline` & `GET /pets/:id/vaccinations` bersifat `ORG_READ_BRANCH_WRITE` + `MedicalAccessLog`).
- **Endpoint:**
  - `GET /customers` (pencarian trigram `search`, filter `is_active`, urutkan `created_at|full_name`), `POST /customers` (mencetak `code` melalui `DocumentSequence`), `GET /customers/:id`, `PATCH /customers/:id`, `DELETE /customers/:id` (hapus lunak `deletedAt`), `POST /customers/:id/pseudonymize` (`customer.privacy.pseudonymize` — membersihkan PII sembari mempertahankan FK klinis/keuangan + `AuditLog`), `GET /customers/:id/pets`.
  - `GET /pets` (cari `name|microchip_no`, filter `species_id|customer_id`), `POST /pets` (membuat `Pet` + `PetOwner` utama secara atomik), `GET /pets/:id` (menyertakan alergi aktif, kondisi kronis, berat badan terbaru, foto utama), `PATCH /pets/:id`, `DELETE /pets/:id` (hapus lunak).
  - `POST /pets/:id/owners` & `PATCH /pets/:id/owners/:ownerId` (`patient.owner.manage`) — Transfer kepemilikan/pengasuh berdasarkan tanggal efektif (`valid_from`/`valid_until`, indeks unik parsial pemilik utama aktif) + `AuditLog` wajib.
  - `GET /pets/:id/allergies`, `POST /pets/:id/allergies`, `PATCH /pets/:id/allergies/:allergyId` — Mewajibkan `provenance: CLINICIAN_VERIFIED | OWNER_REPORTED | IMPORTED`.
  - `GET /pets/:id/conditions`, `POST /pets/:id/conditions`, `PATCH /pets/:id/conditions/:conditionId`.
  - `GET /pets/:id/weights`, `POST /pets/:id/weights` (`weight_kg` string desimal).
  - `GET /pets/:id/identifications`, `POST /pets/:id/identifications`; `POST /pets/:id/photos` (menautkan `FileAsset` berstatus `READY`).
  - `GET /pets/:id/timeline` (`?limit=25&cursor=...&types=ENCOUNTER,VACCINATION,ADMISSION,SURGERY,GROOMING`) — Linimasa kontinuitas lintas cabang (`MedicalAccessLog`).
  - `GET /pets/:id/vaccinations` (`module.clinical`).

### Modul 6 — Penjadwalan & Antrean Walk-In (`Scheduling`)
- **Cakupan:** `BRANCH_SCOPED`.
- **Mesin Status:** `Appointment`: `PENDING -> CONFIRMED -> CHECKED_IN -> IN_PROGRESS -> COMPLETED` (pra-penyelesaian `-> CANCELLED | NO_SHOW`); `QueueTicket`: `WAITING -> CALLED -> IN_SERVICE -> COMPLETED` (`-> CANCELLED | SKIPPED`).
- **Endpoint:**
  - `GET /resources/:id/availability` & `PUT /resources/:id/availability` (`scheduling.resource.manage`).
  - `GET /appointments` (filter `from`, `to`, `status`, `resource_id`, `pet_id`, `deposit_status`), `POST /appointments` — Req: `{ pet_id, service_ids[], resource_ids[], starts_at, ends_at, reason?, notes?, deposit_status? }`. Transaksi ACID memeriksa `ends_at > starts_at`, `ResourceAvailability`, dan constraint eksklusi `btree_gist` PostgreSQL (`409 BOOKING_CONFLICT`); memancarkan `OutboxEvent(appointment.created)`.
  - `GET /appointments/:id`, `POST /appointments/:id/confirm` (`version`), `POST /appointments/:id/check-in` (`version`; secara opsional membuat `QueueTicket`), `POST /appointments/:id/reschedule` (`version`; memperbarui `AppointmentResource` + menambahkan `BookingChange` + memancarkan `appointment.rescheduled`), `POST /appointments/:id/cancel` (`version`, wajib `cancel_reason`; menetapkan `AppointmentResource.isActive = false` + memancarkan `appointment.cancelled`), `POST /appointments/:id/no-show` (`version`; melepaskan `AppointmentResource`), `POST /appointments/:id/complete` (`version`).
  - `GET /queues` (untuk `queue_date` lokal cabang), `POST /queues` (`QueueTicket` walk-in), `POST /queues/:id/call`, `POST /queues/:id/start`, `POST /queues/:id/complete`.

### Modul 7 — Alur Kerja Klinis Veteriner (`Clinical` — `module.clinical`)
- **Cakupan:** `ORG_READ_BRANCH_WRITE` untuk pembacaan riwayat klinis pasien (`MedicalAccessLog`); `BRANCH_SCOPED` untuk seluruh penulisan.
- **Mesin Status:** `DRAFT <-> IN_PROGRESS -> PENDING_REVIEW -> FINALIZED -> AMENDED`; pra-finalisasi `-> VOIDED`.
- **Endpoint:**
  - `GET /encounters` (filter cabang, `status`, `pet_id`, `author_user_id`, `from`, `to`), `GET /pets/:petId/encounters` (`ORG_READ_BRANCH_WRITE`), `POST /encounters` (opsional `appointment_id`/`admission_id`), `GET /encounters/:id` (mengembalikan SOAP, observasi, diagnosis, rencana perawatan, prosedur, lampiran, dan `amendments` kronologis).
  - `PATCH /encounters/:id/draft` (`version` wajib; diblokir pasca-finalisasi dengan `422 ENCOUNTER_FINALIZED`).
  - `POST /encounters/:id/observations`, `POST /encounters/:id/diagnoses`, `POST /encounters/:id/treatment-plans`, `PATCH /encounters/:id/treatment-plans/:planId`, `POST /encounters/:id/procedures` — semuanya diblokir pasca-finalisasi (`422 ENCOUNTER_FINALIZED`).
  - `POST /encounters/:id/submit-review` (`version`; `IN_PROGRESS -> PENDING_REVIEW`).
  - `POST /encounters/:id/finalize` (**mewajibkan `Idempotency-Key` & `version`**, `{ attestation: true, finalization_note? }`) — Pembekuan atomik + penguncian `FileAsset` + `AuditLog` + `OutboxEvent(encounter.finalized)`.
  - `POST /encounters/:id/void` (`version`, `{ void_reason }`) — Hanya pra-finalisasi (`422 VOID_NOT_ALLOWED_POST_FINALIZATION`).
  - `POST /encounters/:id/amendments` (**mewajibkan `Idempotency-Key`**, `{ amendment_type, target_section?, target_record_id?, amended_content, reason }`) — `MedicalAmendment` append-only + `Encounter.status = AMENDED` + `AuditLog` + `OutboxEvent(encounter.amended)`.
  - `POST /vaccinations` (`VaccinationRecord` + tautan batch opsional), `POST /consents` & `GET /consents/:id` & `POST /consents/:id/sign` (`ConsentSignature` append-only), `POST /referrals` & `GET /referrals/:id`, `POST /discharge-summaries` & `GET /discharge-summaries/:id`.

### Modul 8 — Farmasi & Pemberian Obat (`Pharmacy` — `module.pharmacy`)
- **Mesin Status:** `Prescription`: `DRAFT -> PENDING_REVIEW -> AUTHORIZED -> PARTIALLY_DISPENSED -> DISPENSED` (`-> CANCELLED` pra-dispensing); `Dispensing`: `DRAFT -> CONFIRMED | CANCELLED`.
- **Endpoint:**
  - `GET /pharmacy/drug-profiles`, `POST /pharmacy/drug-profiles`, `PATCH /pharmacy/drug-profiles/:id`, `POST /pharmacy/drug-interactions` (`ORG_WIDE`, `pharmacy.catalog.manage`).
  - `GET /prescriptions`, `POST /prescriptions` (`BRANCH_SCOPED`, `pharmacy.prescription.create` — membuat `DRAFT`, tidak pernah mengurangi stok), `GET /prescriptions/:id` (`ORG_READ_BRANCH_WRITE`, menyertakan sisa kuantitas & penanda interaksi/alergi aktif), `POST /prescriptions/:id/review` (`version`, `pharmacy.prescription.authorize` — beralih ke `AUTHORIZED` + `OutboxEvent(prescription.authorized)`), `POST /prescriptions/:id/cancel` (`version`, `cancel_reason`).
  - `POST /prescriptions/:id/dispensings` (`BRANCH_SCOPED`, `pharmacy.dispensing.create` — Req: `{ warehouse_id, items: [{ prescription_item_id, product_variant_id, product_batch_id?, quantity }] }`).
  - `POST /dispensings/:id/confirm` (`BRANCH_SCOPED`, `pharmacy.dispensing.confirm`, **mewajibkan `Idempotency-Key` & `version`**) — Transaksi ACID yang mengurangi stok melalui facade Inventory, memperbarui `quantityDispensed` & `Prescription.status`, mencatat `ControlledMedicineLog` jika obat terkontrol, serta memancarkan `OutboxEvent(dispensing.confirmed)`.
  - `POST /dispensings/:id/cancel` (`BRANCH_SCOPED`, `version` — hanya `DRAFT`).
  - `POST /medication-administrations` (`BRANCH_SCOPED`, `clinical.medication.administer`, **mewajibkan `Idempotency-Key` apabila `source_warehouse_id` disertakan**).
  - `GET /drug-batches` (diurutkan FEFO `expires_at ASC`, mengecualikan `isRecalled = true`), `GET /pharmacy/expiry-report` (`?days=30`), `GET /pharmacy/controlled-logs` (append-only), `GET /pharmacy/recalls` & `POST /pharmacy/recalls` (menetapkan `ProductBatch.isRecalled = true` + `AuditLog`).

### Modul 9 — Inventaris (`Inventory` — `module.inventory`)
- **Cakupan:** Katalog `ORG_WIDE`; saldo/pergerakan/opname `BRANCH_SCOPED` (atau `CENTRAL_INVENTORY` untuk `Warehouse.branchId = null`).
- **Endpoint:**
  - `GET /products`, `POST /products`, `GET /products/:id`, `PATCH /products/:id`, `POST /products/:id/variants`, `PATCH /product-variants/:id`.
  - `GET /warehouses`, `POST /warehouses`, `PATCH /warehouses/:id`, `POST /warehouses/:id/locations`.
  - `GET /inventory/balances` (filter: `warehouse_id`, `product_variant_id`, `batch_id`, `below_reorder_only`), `GET /inventory/movements` (buku besar append-only dengan paginasi kursor; filter: `warehouse_id`, `product_variant_id`, `movement_type`, `from`, `to`).
  - `POST /inventory/adjustments` (**mewajibkan `Idempotency-Key`**, `inventory.movement.adjust`) — Req: `{ warehouse_id, product_variant_id, batch_id?, movement_type: "OPENING"|"ADJUSTMENT"|"WASTAGE"|"RETURN", quantity_delta, unit_cost?, reason }`. Pergerakan ACID sinkron + proyeksi saldo + `AuditLog`.
  - `GET /stock-counts`, `POST /stock-counts`, `GET /stock-counts/:id` *(menghilangkan `system_quantity`/`variance_quantity` saat `isBlindCount=true` dalam status `DRAFT`/`IN_PROGRESS`)*, `PATCH /stock-counts/:id/lines` (`version`), `POST /stock-counts/:id/submit` (`version`), `POST /stock-counts/:id/approve` (**mewajibkan `Idempotency-Key` & `version`** — mencatat pergerakan kompensasi `ADJUSTMENT` untuk selisih).
  - `GET /stock-transfers`, `POST /stock-transfers`, `POST /stock-transfers/:id/submit` (`version`), `POST /stock-transfers/:id/approve` (`version`), `POST /stock-transfers/:id/ship` (**mewajibkan `Idempotency-Key` & `version`** — mencatat `TRANSFER_OUT`), `POST /stock-transfers/:id/receive` (**mewajibkan `Idempotency-Key` & `version`** — mencatat `TRANSFER_IN` + catatan selisih).

### Modul 10 — Pengadaan (`Procurement` — `module.procurement`)
- **Mesin Status (`PurchaseOrder`):** `DRAFT -> SUBMITTED -> APPROVED -> SENT_TO_SUPPLIER -> PARTIALLY_RECEIVED -> RECEIVED -> CLOSED` (atau `REJECTED`/`CANCELLED`).
- **Endpoint:**
  - `GET /suppliers`, `POST /suppliers`, `PATCH /suppliers/:id` (`ORG_WIDE`).
  - `GET /purchase-orders`, `POST /purchase-orders`, `GET /purchase-orders/:id`, `POST /purchase-orders/:id/submit` (`version`), `POST /purchase-orders/:id/approve` (`version`), `POST /purchase-orders/:id/send` (`version`), `POST /purchase-orders/:id/cancel` (`version`).
  - `POST /purchase-orders/:id/receive` (**mewajibkan `Idempotency-Key`**) — Membuat & mencatat `GoodsReceipt` + barisnya, melakukan upsert `ProductBatch`, memanggil facade Inventory untuk pergerakan `PURCHASE_RECEIPT`, serta memperbarui `PurchaseOrderLine.quantityReceived` & `PurchaseOrder.status`.
  - `GET /goods-receipts`, `GET /goods-receipts/:id`, `POST /supplier-returns`, `POST /supplier-returns/:id/ship` (`Idempotency-Key` — mencatat pergerakan stok keluar retur negatif).

### Modul 11 — Rawat Inap & Gawat Darurat (`Hospital` — `module.hospital`)
- **Cakupan:** `BRANCH_SCOPED` (ringkasan `GET /admissions/:id` dapat dibaca lintas organisasi untuk kontinuitas klinis disertai `MedicalAccessLog`).
- **Endpoint:**
  - `GET /wards`, `POST /wards`, `POST /wards/:wardId/rooms`, `POST /rooms/:roomId/beds`, `PATCH /beds/:id`.
  - `GET /admissions` (tampilan Papan Bangsal / Ward Board: filter `ward_id`, `status`, `acuity_level`), `POST /admissions` (memancarkan `patient.admitted`), `GET /admissions/:id`, `PATCH /admissions/:id/status` (`version`).
  - `POST /admissions/:id/bed-assignments` (memvalidasi `Ward`/`Room`/`Bed` aktif [`422 INACTIVE_FACILITY_RESOURCE`], penempatan atau pemindahan atomik; indeks unik parsial `409 BED_ALREADY_OCCUPIED` / `409 PATIENT_ALREADY_ASSIGNED_BED`).
  - `POST /admissions/:id/monitorings`, `POST /admissions/:id/nursing-notes`, `POST /admissions/:id/doctor-rounds`, `POST /admissions/:id/handovers`, `POST /admissions/:id/feeding-schedules`, `POST /admissions/:id/fluid-therapies`.
  - `POST /admissions/:id/discharge` (`version`, opsional `outcome_status: DISCHARGED|TRANSFERRED|DECEASED`, opsional `discharge_summary_id`; melepaskan `BedAssignment` aktif, menetapkan status terminal, memancarkan `patient.discharged` beserta `outcome_status`).
  - `GET /emergency-cases`, `POST /emergency-cases`, `POST /emergency-cases/:id/triages`.

### Modul 12 — Pembedahan & Anestesi (`Surgery` — `module.surgery`)
- **Cakupan:** `BRANCH_SCOPED`.
- **Mesin Status:** `REQUESTED -> SCHEDULED -> PREPARATION -> IN_PROGRESS -> RECOVERY -> COMPLETED` (pra-mulai `-> CANCELLED`).
- **Endpoint:**
  - `GET /surgeries`, `POST /surgeries`, `GET /surgeries/:id`, `PUT /surgeries/:id/team` (`SurgeryTeamMember`), `POST /surgeries/:id/consents`, `POST /surgeries/:id/checklists`.
  - `POST /surgeries/:id/start` (`version`; menegakkan pemeriksaan kebijakan pra-operasi yang dikonfigurasi), `POST /surgeries/:id/anesthesia` & `POST /anesthesia-records/:id/observations`, `POST /surgeries/:id/notes` (`SurgicalNote`), `POST /surgeries/:id/materials` (**mewajibkan `Idempotency-Key`** — mencatat `StockMovement(CONSUMPTION)`), `POST /surgeries/:id/recovery`, `POST /surgeries/:id/complete` (`version`; secara atomik membekukan `AnesthesiaRecord.finalizedAt`, `SurgicalNote.finalizedAt`, dan `FileAsset` bedah), `POST /surgeries/:id/cancel` (`version`).

### Modul 13 — POS Ritel, Sesi Kas & Sub-Buku Besar Keuangan (`Retail` & `Finance` — `ADR-0006`)
- **Cakupan:** `BRANCH_SCOPED` (`POST /webhooks/payments/:provider` bersifat `PUBLIC` dengan autentikasi tanda tangan HMAC).
- **Endpoint:**
  - `GET /cash-sessions`, `POST /cash-sessions` (1 sesi `OPEN` per kasir/register), `POST /cash-sessions/:id/movements` (`CASH_IN`/`CASH_OUT`), `POST /cash-sessions/:id/close` (`version`, rekonsiliasi selisih uang tunai dihitung vs uang tunai yang diharapkan + `AuditLog`).
  - `GET /sales`, `POST /sales`, `GET /sales/:id`, `POST /sales/:id/complete` (`module.pos`, **mewajibkan `Idempotency-Key` & `version`** — Transaksi ACID: penentuan harga server, `StockMovement(SALE)`, `Invoice(ISSUED/PAID)`, `Payment` + `PaymentAllocation`, `CashMovement`, `OutboxEvent`).
  - `GET /invoices` (filter: `branch_id`, `customer_id`, `status`, `from`, `to`), `POST /invoices` (`DRAFT`), `GET /invoices/:id`, `PATCH /invoices/:id` (hanya `DRAFT`, `version`).
  - `POST /invoices/:id/issue` (**mewajibkan `Idempotency-Key` & `version`** — `DocumentSequence`, anti-penagihan-ganda `isActiveClaim`, `OutboxEvent(invoice.issued)`).
  - `POST /invoices/:id/void` (**mewajibkan `Idempotency-Key` & `version`**, wajib `void_reason` — mewajibkan `amountPaid == 0`, melepaskan `isActiveClaim = false`, memancarkan `OutboxEvent(invoice.voided)`).
  - `POST /payments` (**mewajibkan `Idempotency-Key`** — pembagian `allocations[]`, `CashMovement` jika `CASH`, mendukung `qris_mode: STATIC | DYNAMIC`, mengembalikan `qr_string`/`qr_image_url`/`payment_expires_at` untuk QRIS dinamis gateway, serta menerima `proof_file_asset_id` untuk bukti transfer manual/QRIS statis, memancarkan `OutboxEvent(payment.succeeded)` bila sinkron), `GET /payments/:id`, `POST /payments/:id/verify-manual` (**mewajibkan `Idempotency-Key`**, `finance.payment.record` — verifikasi bukti transfer manual/QRIS statis oleh kasir/manajer → mengubah `Payment(PENDING)` menjadi `SUCCEEDED`, menerapkan `PaymentAllocation` & `Invoice.amountPaid`, menulis `AuditLog` + `OutboxEvent(payment.succeeded)`).
  - `POST /credit-notes`, `POST /credit-notes/:id/issue` (**mewajibkan `Idempotency-Key`** — memperbarui `Invoice.amountCredited`).
  - `POST /payments/:id/refunds` (**mewajibkan `Idempotency-Key`** — memvalidasi sisa saldo yang dapat dikembalikan, memancarkan `OutboxEvent(refund.succeeded)`).
  - `GET /expenses`, `POST /expenses` (`BRANCH_SCOPED`).
  - `GET /promos/vouchers`, `POST /promos/vouchers`, `PATCH /promos/vouchers/:id`, `POST /promos/vouchers/validate` (`ORG_WIDE` / `BRANCH_SCOPED`, `module.loyalty`, `promo.voucher.manage` — validasi server-side `VOUCHER_INVALID_OR_EXPIRED` & `VOUCHER_USAGE_LIMIT_REACHED`, versi optimistik `version`).
  - `GET /loyalty/program`, `PUT /loyalty/program`, `GET /customers/:id/loyalty`, `POST /customers/:id/loyalty/adjust` (`ORG_WIDE`, `module.loyalty`, `loyalty.manage`, **`adjust` mewajibkan `Idempotency-Key`** — mencatat `LoyaltyPointLedger` append-only & memperbarui proyeksi `Customer.loyaltyPointsBalance` secara atomik; validasi `422 INSUFFICIENT_LOYALTY_POINTS`).
  - `POST /webhooks/payments/:provider` (`PUBLIC` — HMAC raw-body + deduplikasi `PaymentWebhookEvent` + rekonsiliasi).

### Modul 14 — Layanan Hewan: Grooming & Boarding (`Pet Services` — `module.grooming` / `module.boarding`)
- **Cakupan:** `BRANCH_SCOPED`.
- **Endpoint:**
  - `GET /grooming-bookings`, `POST /grooming-bookings`, `GET /grooming-bookings/:id`, `POST /grooming-bookings/:id/status` (`version`), `POST /grooming-bookings/:id/checklists` (`INTAKE`/`COMPLETION`).
  - `GET /boarding-rooms`, `POST /boarding-rooms`, `PATCH /boarding-rooms/:id` (terisolasi ketat dari `Ward`/`Bed` Rumah Sakit klinis).
  - `GET /boarding-reservations`, `POST /boarding-reservations`, `PATCH /boarding-reservations/:id` (`version`), `POST /boarding-reservations/:id/check-in` (`version`; membuat `BoardingStay` dengan constraint unik parsial kamar aktif `409 BOARDING_ROOM_OCCUPIED`), `POST /boarding-stays/:id/daily-logs`, `POST /boarding-stays/:id/check-out`.

### Modul 15 — Tata Kelola, Audit, Notifikasi & Outbound Webhook (`Governance`, `Notification`, `Integration`)
- **Endpoint:**
  - `GET /approval-workflows`, `POST /approval-workflows`, `GET /approvals`, `POST /approvals/:id/approve`, `POST /approvals/:id/reject` (`ORG_WIDE`, `governance.approval.*`).
  - `GET /audit-logs` (`ORG_WIDE`, `governance.audit.read` — filter `actor_user_id`, `action`, `resource_type`, `resource_id`, `outcome`, `correlation_id`, `from`, `to`).
  - `GET /medical-access-logs` (`ORG_WIDE`, `governance.medical_audit.read` — filter `pet_id`, `actor_user_id`, `resource_type`, `from`, `to`).
  - `GET /clinical-protocols`, `POST /clinical-protocols`, `POST /clinical-protocols/:id/versions` (`ORG_WIDE`, `clinical.protocol.manage`).
  - `GET /clinical-incidents`, `POST /clinical-incidents`, `PATCH /clinical-incidents/:id`, `POST /clinical-incidents/:id/corrective-actions` (`BRANCH_SCOPED`, `governance.incident.*`).
  - `GET /notifications`, `PATCH /notifications/:id/read`, `GET /notification-preferences`, `PATCH /notification-preferences` (`ORG_WIDE`, bercakupan pemanggil).
  - `GET /notification-templates`, `POST /notification-templates`, `PATCH /notification-templates/:id` (`ORG_WIDE`, `org.settings.read|update` — mengelola templat pesan multi-kanal `IN_APP`/`EMAIL`/`WHATSAPP`/`SMS` bebas konten SOAP).
  - `GET /integrations/credentials`, `POST /integrations/credentials`, `PATCH /integrations/credentials/:id`, `DELETE /integrations/credentials/:id` (`ORG_WIDE`, `integration.credential.manage` — menyimpan kredensial Midtrans/Xendit/SMTP/WhatsApp terenkripsi amplop AES-256-GCM; respons **tidak pernah** mengembalikan plaintext rahasia).
  - `GET /integrations/whatsapp`, `POST /integrations/whatsapp`, `PATCH /integrations/whatsapp/:id`, `POST /integrations/whatsapp/:id/test` (`ORG_WIDE`, `module.whatsapp`, `integration.whatsapp.manage` — mengelola kanal WA Gateway per tenant/cabang dengan `WHATSAPP_CLOUD_OFFICIAL` sebagai default produksi + opsi `CUSTOM_WEBHOOK_GATEWAY` & persetujuan kepatuhan *opt-in*).
  - `GET /webhook-endpoints`, `POST /webhook-endpoints`, `PATCH /webhook-endpoints/:id`, `GET /webhook-endpoints/:id/deliveries` (`ORG_WIDE`, `module.webhooks`, `integration.webhook.manage` — menegakkan HTTPS + daftar blokir IP SSRF saat pembuatan/pembaruan & pengiriman).
