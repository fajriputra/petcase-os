# PetCare OS — Katalog Error API Kanonis (v1)

- **Berlaku Untuk:** `/api/v1/*` (`03-API-CONTRACT.md`, `docs/api/OPENAPI.yaml`)
- **ADR yang Selaras:** `ADR-0002`, `ADR-0005`, `ADR-0006`, `ADR-0008`, `ADR-0009`, `ADR-0011`, `ADR-0012`, `ADR-0013`, `ADR-0014` (`ACCEPTED`).

---

## 1. Envelope Respons Error Standar (`snake_case`)

Setiap respons non-2xx dari global exception filter NestJS wajib mengikuti format kunci JSON `snake_case` secara ketat:

```json
{
  "error": {
    "code": "BUSINESS_RULE_VIOLATION",
    "sub_code": "INSUFFICIENT_STOCK",
    "message": "Human-readable default English message (do not parse in frontend; map via code + sub_code for i18n)",
    "details": [
      {
        "field": "items[0].quantity",
        "code": "INSUFFICIENT_STOCK",
        "available": "2.000000",
        "requested": "5.000000"
      }
    ],
    "request_id": "7a8b9c0d-1234-4abc-9def-0123456789ab"
  }
}
```

### Aturan Sanitasi Keamanan Wajib
- Jangan pernah mengekspos stack trace, pernyataan SQL, nama constraint PostgreSQL, IP/hostname internal, atau detail internal error Prisma pada `message` maupun `details`.
- Selalu sertakan `request_id` (yang berkorelasi dengan `X-Correlation-Id` pada log terstruktur dan `audit_logs.correlation_id`).

---

## 2. Pemetaan Status HTTP Tingkat Atas & `error.code`

| HTTP | `error.code` | Dapat Diulang (Retryable)? | Semantik & Penggunaan |
|---:|---|---|---|
| `400` | `VALIDATION_ERROR` | Tidak | Validasi DTO gagal, properti tidak dikenal/tidak masuk daftar izin dikirimkan, format UUID/tanggal ISO/string desimal tidak valid, atau parameter pengurutan/penyaringan tidak valid. |
| `401` | `UNAUTHENTICATED` | Setelah refresh/login ulang | Cookie akses atau token Bearer tidak ada, rusak, kedaluwarsa, atau telah dicabut. |
| `403` | `FORBIDDEN` | Tidak | Principal terautentikasi dalam konteks tenant yang valid tidak memiliki izin RBAC, pemberian akses cabang, entitlement modul, jaminan MFA, atau token CSRF. |
| `404` | `RESOURCE_NOT_FOUND` | Tidak | Resource tidak ditemukan **ATAU milik Organization lain (aturan anti-enumerasi)**. |
| `409` | `CONFLICT` | Bergantung konteks | Pelanggaran keunikan (`sku`, `code`, `slug`) atau bentrok okupansi/pemesanan aktif. |
| `409` | `IDEMPOTENCY_CONFLICT` | Tidak (gunakan kunci baru) | `Idempotency-Key` yang sama digunakan ulang dengan payload permintaan berbeda (ketidakcocokan `requestHash`). |
| `409` | `IDEMPOTENCY_IN_PROGRESS` | Ya (setelah `Retry-After`) | `Idempotency-Key` yang identik + payload yang sama sedang dieksekusi (in flight). |
| `409` | `OPTIMISTIC_LOCK_CONFLICT` | Ya (muat ulang & gabungkan) | Klien mengirimkan `version` usang pada agregat berversi (`Encounter`, `Appointment`, `Invoice`, dll.). |
| `422` | `BUSINESS_RULE_VIOLATION` | Tidak (perbaiki status/input) | DTO valid secara sintaksis tetapi melanggar invarian domain atau transisi siklus hidup (selalu dipasangkan dengan `error.sub_code`). |
| `429` | `RATE_LIMITED` | Ya (setelah `Retry-After`) | Batas laju (rate limit) terlampaui pada autentikasi, pencarian, webhook, atau kuota tingkat organisasi. |
| `500` | `INTERNAL_ERROR` | Aman hanya dengan `Idempotency-Key` | Kegagalan server tak terduga yang tidak tertangani (dicatat dengan jejak lengkap secara internal). |
| `503` | `DEPENDENCY_UNAVAILABLE` | Ya (dengan backoff) | Dependensi hilir (S3/R2, penyedia pembayaran, adaptor notifikasi) sedang tidak dapat dijangkau sementara. |

---

## 3. Matriks Anti-Enumerasi (Aturan Keputusan `404` vs `403`)

Untuk menjamin nol kebocoran resource lintas tenant (`CLAUDE.md` & `ADR-0002` / `ADR-0008`):

| Skenario | Status HTTP | `error.code` | Aksi `AuditLog` Internal |
|---|---:|---|---|
| Pemanggil mengirimkan `X-Organization-Id` yang **bukan** keanggotaannya | `403` | `FORBIDDEN` (`ORGANIZATION_ACCESS_DENIED`) | `AuditLog(outcome: DENIED)` |
| Pemanggil di Org A meminta `GET /pets/:petIdOfOrgB` (atau `:id` mana pun milik Org B) | **`404`** | **`RESOURCE_NOT_FOUND`** | `AuditLog(outcome: DENIED)` (telemetri keamanan internal; tidak pernah diungkap ke pemanggil) |
| Pemanggil di Org A (hanya Cabang 1) mengirimkan `X-Branch-Id` milik Cabang 2 (Org A yang sama) tanpa pemberian akses | `403` | `FORBIDDEN` (`BRANCH_ACCESS_DENIED`) | `AuditLog(outcome: DENIED)` |
| Pemanggil di Org A (Cabang 1) mengirimkan `X-Branch-Id: Branch 1` yang valid tetapi menargetkan `Invoice` milik Cabang 2 (Org A yang sama) | `403` | `FORBIDDEN` (`BRANCH_SCOPE_MISMATCH`) | `AuditLog(outcome: DENIED)` |
| Pemanggil mendaftarkan email yang sudah ada atau meminta reset kata sandi untuk email yang tidak dikenal | `200`/`201` | Respons generik non-enumerasi | `AuditLog(outcome: SUCCESS)` |

---

## 4. Registri `error.sub_code` yang Dapat Dibaca Mesin (50 Sub-Kode Kanonis)

### 4.1 Autentikasi, Keamanan & Entitlement
| `sub_code` | HTTP | Kondisi Pemicu | Aksi Pemulihan Frontend / Klien |
|---|---:|---|---|
| `INVALID_CREDENTIALS` | `401` | Email atau kata sandi salah pada `/auth/login` | Tampilkan pesan generik kredensial tidak valid. |
| `ACCOUNT_LOCKED` | `429`/`403` | Penguncian brute-force progresif aktif (`lockedUntil > now`) | Tampilkan penghitung waktu tunggu; tawarkan reset kata sandi. |
| `MFA_REQUIRED` | `403` | Endpoint/peran mewajibkan TOTP MFA (`PLATFORM_ADMIN`, staf terdaftar) | Arahkan ke alur verifikasi/pendaftaran MFA. |
| `CSRF_TOKEN_INVALID` | `403` | `X-CSRF-Token` tidak ada/tidak valid atau `Origin` tidak cocok pada mutasi berbasis cookie | Segarkan token CSRF & ulangi aksi aman. |
| `SESSION_REVOKED` | `401` | Sesi dicabut (logout, reset kata sandi, pemutusan seluruh keluarga token akibat penggunaan ulang refresh token) | Bersihkan state UI lokal; minta pengguna login ulang. |
| `ORGANIZATION_ACCESS_DENIED` | `403` | `X-Organization-Id` tidak ada dalam keanggotaan aktif atau organisasi ditangguhkan | Muat ulang pemilih organisasi `/me/organizations`. |
| `BRANCH_ACCESS_DENIED` | `403` | Pengguna tidak memiliki pemberian akses `MembershipBranch` untuk `X-Branch-Id` (atau daftar akses kosong pada mode `EXPLICIT`) | Beralih ke cabang yang diizinkan. |
| `BRANCH_SCOPE_MISMATCH` | `403` | `branchId` milik resource bentrok dengan header `X-Branch-Id` yang aktif | Peringatkan pengguna atas ketidakcocokan tab/cabang; muat ulang pada URL cabang yang benar. |
| `ENTITLEMENT_REQUIRED` | `403` | Modul dinonaktifkan pada `OrganizationEntitlement` | Tampilkan ajakan upgrade paket; sembunyikan aksi tulis. |
| `SUBSCRIPTION_SUSPENDED` | `403` | Mutasi diblokir karena langganan kedaluwarsa/ditangguhkan (pembacaan riwayat klinis/keuangan tetap diizinkan) | Tampilkan spanduk perpanjangan langganan; pertahankan akses tampilan baca-saja untuk data historis. |
| `SYSTEM_ROLE_IMMUTABLE` | `422` | Upaya mengubah/menghapus `Role` dengan `isSystem = true` | Arahkan untuk mengkloning menjadi peran kustom. |
| `PRIVILEGE_ESCALATION_DENIED` | `403` | Pemanggil mencoba memberikan peran/izin yang melampaui izin efektif miliknya sendiri | Tolak permintaan dan beri tahu admin. |
| `PLATFORM_GRANT_REQUIRED` | `403` | `PLATFORM_ADMIN` mengakses diagnostik tenant tanpa `PlatformAdminAccessGrant` aktif | Minta pembuatan akses break-glass berbatas waktu dengan referensi tiket. |
| `CLINICAL_CONTENT_REDACTED` | `403` | `PLATFORM_ADMIN` dengan akses `METADATA_ONLY` mencoba membaca data klinis | Diblokir sesuai desain (`ADR-0011`). |
| `EMAIL_ALREADY_REGISTERED` | `409` | Email yang didaftarkan pada `POST /auth/register` sudah terdaftar | Arahkan pengguna untuk masuk (`/auth/login`) atau atur ulang kata sandi. |
| `VERIFICATION_TOKEN_INVALID` | `400` | Token verifikasi email tidak valid, sudah dipakai, atau kedaluwarsa | Minta pengguna mengirim ulang tautan verifikasi dari banner ruang kerja. |
| `EMAIL_VERIFICATION_REQUIRED` | `403` | Akun dengan `email_verified_at IS NULL` mencoba aksi sensitif (mengundang staf, mengubah paket langganan) | Tampilkan panduan verifikasi email beserta tombol kirim ulang. |
| `ORGANIZATION_CREATION_NOT_ALLOWED` | `403` | Akun staf undangan (bukan pendaftar baru maupun `ORG_OWNER`) mencoba memanggil `POST /organizations` | Sembunyikan tombol pembuatan bisnis dan arahkan kembali ke ruang kerja staf. |

### 4.2 Penjadwalan, Rawat Inap & Layanan Hewan
| `sub_code` | HTTP | Kondisi Pemicu | Aksi Pemulihan Frontend / Klien |
|---|---:|---|---|
| `BOOKING_CONFLICT` | `409` | Constraint PostgreSQL `excl_appointment_resources_no_overlap` (`btree_gist`) terpicu | Segarkan slot ketersediaan dan pilih slot/resource lain. |
| `INVALID_TIME_RANGE` | `422` | `endsAt <= startsAt` atau `plannedCheckOut <= plannedCheckIn` | Sorot kolom pemilih tanggal/waktu. |
| `BED_ALREADY_OCCUPIED` | `409` | Indeks unik parsial `uq_bed_assignments_active_bed` dilanggar | Segarkan Papan Bangsal (Ward Board) dan pilih tempat tidur yang kosong. |
| `PATIENT_ALREADY_ASSIGNED_BED` | `409` | Indeks unik parsial `uq_bed_assignments_active_admission` dilanggar | Gunakan endpoint pemindahan atomik untuk memindahkan pasien. |
| `BOARDING_ROOM_OCCUPIED` | `409` | Indeks unik parsial `uq_boarding_stays_active_room` dilanggar | Pilih `BoardingFacilityRoom` yang tersedia. |
| `INACTIVE_FACILITY_RESOURCE` | `422` | Target `Ward`, `Room`, `Bed`, atau `BoardingFacilityRoom` tidak aktif (`isActive = false`) atau telah dihapus lunak (soft-deleted) | Segarkan daftar fasilitas dan pilih tempat tidur atau ruangan yang aktif. |

### 4.3 Klinis & Penyimpanan Objek
| `sub_code` | HTTP | Kondisi Pemicu | Aksi Pemulihan Frontend / Klien |
|---|---:|---|---|
| `ENCOUNTER_FINALIZED` | `422` | Upaya mengubah draf SOAP, observasi, diagnosis, rencana perawatan, prosedur, atau melampirkan `FileAsset` baru ke `owner_resource_type = ENCOUNTER` setelah status `FINALIZED`/`AMENDED` | Ubah UI ke mode baca-saja & tawarkan alur **Tambah Amandemen** (lampirkan berkas pasca-finalisasi ke `MEDICAL_AMENDMENT`). |
| `VOID_NOT_ALLOWED_POST_FINALIZATION` | `422` | Upaya memanggil `POST /encounters/:id/void` pada encounter yang sudah difinalisasi | Arahkan klinisi ke `POST /encounters/:id/amendments` (`ENTERED_IN_ERROR`). |
| `ATTESTATION_REQUIRED` | `422` | `POST /encounters/:id/finalize` dikirim tanpa `attestation: true` | Wajibkan centang kotak atestasi klinisi secara eksplisit. |
| `SURGERY_PREOP_GATE_UNMET` | `422` | `POST /surgeries/:id/start` belum memenuhi persetujuan bertanda tangan atau daftar periksa wajib sesuai protokol klinik | Sorot langkah stepper yang belum lengkap. |
| `FINALIZED_FILE_LOCKED` | `422` | Upaya memanggil `DELETE /files/:id` saat `isLockedByFinalizedRecord = true` | Informasikan kepada pengguna bahwa berkas terkunci secara hukum pada rekam medis yang sudah difinalisasi. |
| `UNSUPPORTED_OR_UNSAFE_FILE` | `422` | MIME diblokir (`image/svg+xml`, `text/html`, berkas eksekusi), ketidakcocokan magic-byte, atau gagal pemindaian keamanan | Tolak berkas dan instruksikan mengunggah gambar PDF/PNG/JPEG/ekspor DICOM yang diizinkan. |

### 4.4 Farmasi & Inventaris
| `sub_code` | HTTP | Kondisi Pemicu | Aksi Pemulihan Frontend / Klien |
|---|---:|---|---|
| `PRESCRIPTION_NOT_AUTHORIZED` | `422` | Upaya dispensing dilakukan saat `Prescription.status` masih `DRAFT`/`PENDING_REVIEW`/`CANCELLED` | Arahkan ke tahap peninjauan/otorisasi terlebih dahulu. |
| `PRESCRIPTION_EXPIRED` | `422` | Upaya dispensing dilakukan melewati `Prescription.expiresAt` | Minta klinisi menerbitkan resep baru. |
| `PRESCRIPTION_OVER_DISPENSE` | `422` | `quantityDispensed + requested > quantityPrescribed` | Batasi input hingga sisa kuantitas yang diotorisasi. |
| `BATCH_EXPIRED` | `422` | `ProductBatch.expiresAt < branchLocalDate` yang dipilih | Minta pemilihan batch FEFO valid berikutnya. |
| `BATCH_RECALLED` | `422` | `ProductBatch.isRecalled = true` pada batch yang dipilih | Blokir dispensing; peringatkan apoteker untuk mengkarantina stok. |
| `INSUFFICIENT_STOCK` | `422` | `StockBalance.quantityOnHand` tidak mencukupi untuk pengurangan yang diminta | Tampilkan nilai pasti `available` vs `requested` dari `details`. |
| `WAREHOUSE_BRANCH_MISMATCH` | `422` | `warehouseId` pemenuhan tidak termasuk dalam cabang transaksi yang aktif | Pilih gudang yang sesuai dengan cabang aktif. |

### 4.5 Keuangan, POS, Webhook & Status Umum
| `sub_code` | HTTP | Kondisi Pemicu | Aksi Pemulihan Frontend / Klien |
|---|---:|---|---|
| `DOUBLE_BILLING_CONFLICT` | `422` | `uq_invoice_lines_active_billing_claim` mendeteksi item sumber sudah ditagihkan pada faktur aktif | Tautkan pengguna ke faktur aktif yang sudah ada atau batalkan (void) faktur sebelumnya terlebih dahulu. |
| `INVOICE_HAS_ACTIVE_PAYMENTS` | `422` | `POST /invoices/:id/void` dicoba saat `amountPaid > 0` | Arahkan pengguna ke alur penerbitan `CreditNote` + `Refund`. |
| `PAYMENT_OVER_ALLOCATION` | `422` | Jumlah total alokasi melebihi `Payment.amount` atau sisa saldo faktur | Hitung ulang nominal pembagian alokasi. |
| `REFUND_EXCEEDS_PAYMENT` | `422` | Pengembalian dana yang diminta melebihi sisa `Payment.amount` yang dapat dikembalikan | Batasi pengembalian dana sesuai sisa nominal yang telah dibayarkan. |
| `CASH_SESSION_REQUIRED` | `422` | Pembayaran tunai, penjualan POS, atau pengembalian dana tunai (`CashMovement(REFUND_PAYOUT)`) dicoba tanpa `CashSession` berstatus `OPEN` untuk cabang/kasir | Minta pembukaan shift kasir (`POST /cash-sessions`). |
| `WEBHOOK_URL_BLOCKED_SSRF` | `422` | `WebhookEndpoint.url` keluar bukan HTTPS atau mengarah ke IP loopback/privat/metadata | Tolak URL; wajibkan endpoint HTTPS publik. |
| `INVALID_STATE_TRANSITION` | `422` | Aksi yang diminta tidak valid dari status enum siklus hidup entitas saat ini | Muat ulang status entitas dan segarkan aksi yang tersedia. |
| `STALE_VERSION` | `409` | Dipasangkan dengan `OPTIMISTIC_LOCK_CONFLICT` saat `version` yang dikirim tertinggal dari `version` agregat tersimpan | Muat ulang state agregat terbaru dan tampilkan UI penggabungan/percobaan ulang konflik. |
| `IDEMPOTENCY_PAYLOAD_MISMATCH` | `409` | Dipasangkan dengan `IDEMPOTENCY_CONFLICT` saat `Idempotency-Key` yang sama digunakan ulang dengan hash body permintaan berbeda | Buat `Idempotency-Key` baru untuk operasi yang benar-benar baru. |
| `VOUCHER_INVALID_OR_EXPIRED` | `422` | Kode `PromoVoucher` tidak aktif, di luar rentang `starts_at`/`ends_at`, tidak berlaku di cabang ini, atau di bawah `min_order_amount` | Tampilkan alasan ketidakberlakuan voucher dan biarkan kasir melanjutkan tanpa voucher. |
| `VOUCHER_USAGE_LIMIT_REACHED` | `422` | Batas kuota total (`usage_limit_total`) atau batas per pelanggan (`usage_limit_per_customer`) pada `PromoVoucher` telah tercapai | Informasikan kuota promo telah habis; hapus voucher dari keranjang. |
| `INSUFFICIENT_LOYALTY_POINTS` | `422` | Poin penukaran/pengurangan melebihi `Customer.loyaltyPointsBalance` saat ini | Tampilkan saldo poin tersedia dan batasi input penukaran poin. |
| `WHATSAPP_CHANNEL_DISCONNECTED` | `422` | Percobaan kirim uji atau pengiriman WA gagal karena `TenantWhatsappChannel.connectionStatus != CONNECTED` | Arahkan admin ke halaman Integrasi WA untuk memeriksa kredensial/koneksi kanal. |

---

## 5. Contoh Payload Error Kanonis (`snake_case`)

### Konflik Penguncian Optimistik (`409 OPTIMISTIC_LOCK_CONFLICT` — Simpan Otomatis Draf SOAP)
```json
{
  "error": {
    "code": "OPTIMISTIC_LOCK_CONFLICT",
    "sub_code": "STALE_VERSION",
    "message": "Encounter was updated by another session. Review latest changes before saving.",
    "details": [
      { "expected_version": 3, "current_version": 4, "current_status": "IN_PROGRESS" }
    ],
    "request_id": "9f2e1d0c-aaaa-4bbb-8ccc-112233445566"
  }
}
```

### Konflik Idempotensi (`409 IDEMPOTENCY_CONFLICT`)
```json
{
  "error": {
    "code": "IDEMPOTENCY_CONFLICT",
    "sub_code": "IDEMPOTENCY_PAYLOAD_MISMATCH",
    "message": "Idempotency-Key was already used with a different request payload",
    "details": [{ "header": "Idempotency-Key" }],
    "request_id": "1a2b3c4d-eeee-4fff-8000-abcdef123456"
  }
}
```

### Anti-Enumerasi Lintas Tenant (`404 RESOURCE_NOT_FOUND`)
```json
{
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "sub_code": null,
    "message": "Requested resource was not found",
    "details": [],
    "request_id": "55667788-1111-4222-8333-99990000aaaa"
  }
}
```
