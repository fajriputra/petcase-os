# ADR-0009: Arsitektur REST API

- Status: ACCEPTED
- Tanggal: 2026-11-23 (Direvisi & Diterima: 2026-12-16)
- Decision makers: Product Owner
- Menggantikan: Tidak ada
- Digantikan oleh: Tidak ada

## Konteks

PetCare OS melayani aplikasi web Next.js App Router (klinis desktop/tablet, POS, dasbor pemilik), Customer Portal dan aplikasi mobile di masa depan, serta integrasi pihak ketiga/webhook eksternal.

## Masalah

Tanpa konvensi API yang ketat, batas klien-server rentan terhadap kerusakan nilai moneter akibat floating-point, kerentanan mass-assignment, paginasi kursor yang tidak stabil, cakupan cabang yang ambigu, perubahan pemecah kompatibilitas (breaking changes) tanpa versi, serta penanganan kesalahan yang rapuh pada UI berbahasa Indonesia/internasionalisasi.

## Keputusan

Mengadopsi **REST API Berversi di bawah `/api/v1` dengan Kontrak DTO Ketat, OpenAPI 3.x Codegen, dan Endpoint Aksi Domain Eksplisit**:

1. **Versi URI & Kontrak OpenAPI:** Ekspos seluruh API publik dan aplikasi di bawah `/api/v1`, yang dihasilkan secara otomatis ke OpenAPI 3.x dari dekorator DTO NestJS. Perubahan *breaking* memerlukan `/api/v2` dengan header `Deprecation` dan `Sunset` yang terdokumentasi; CI memverifikasi nol penyimpangan (zero drift) antara keluaran OpenAPI dan klien TypeScript Next.js yang dihasilkan.
2. **Validasi Batas Ketat & Higiene Masukan:**
   - Aktifkan NestJS `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` secara global sehingga field tidak dikenal/berhak khusus (`organizationId`, `status`, `price`, `total`) ditolak dengan `400 VALIDATION_ERROR`.
   - Terapkan daftar izin (allow-list) pada parameter kueri pengurutan/penyaringan (jangan pernah menerima objek `where` Prisma mentah) serta batasi ukuran body JSON/array.
3. **Serialisasi Global Decimal-as-String:** Seluruh nilai moneter (`DECIMAL(20,4)`) dan kuantitas pecahan (`DECIMAL(20,6)`) dikirimkan secara eksklusif sebagai **string numerik basis-10** (misalnya, `"150000.0000"`, `"5.000000"`) di setiap DTO permintaan dan respons—tidak pernah sebagai angka floating-point JSON.
4. **Aksi Siklus Hidup Eksplisit & Header Konkurensi:**
   - Gunakan endpoint aksi eksplisit untuk transisi status kritis (`POST /encounters/:id/finalize`, `POST /dispensings/:id/confirm`, `POST /invoices/:id/issue`, `POST /invoices/:id/void`).
   - Wajibkan `Idempotency-Key` pada endpoint mutasi kritis (`ADR-0013`), optimistic locking (field `version` -> `409 OPTIMISTIC_LOCK_CONFLICT`) pada agregat ber-state, dan sub-kode domain yang dapat dibaca mesin pada `422 BUSINESS_RULE_VIOLATION` (misalnya, `INSUFFICIENT_STOCK`, `BATCH_EXPIRED`, `ENCOUNTER_FINALIZED`).
5. **Header Konteks & Anti-Enumerasi:**
   - `X-Organization-Id` memilih di antara keanggotaan yang terautentikasi; `X-Branch-Id` wajib untuk endpoint bercakupan cabang dan harus menerapkan *fail closed* (`403`/`404`) jika tidak cocok dengan `branchId` sumber daya target (`ADR-0003`).
   - Transpor autentikasi mendukung `HttpOnly Secure Cookie + CSRF` untuk klien web dan `Authorization: Bearer` untuk klien non-browser/mobile/API (`ADR-0011`).
   - Pencarian sumber daya lintas-tenant secara konsisten mengembalikan `404 RESOURCE_NOT_FOUND` (`ADR-0008`).
6. **Paginasi Kursor Deterministik:** Kursor base64url buram (opaque) menyandikan penentu urutan deterministik (tie-breaker) `(sortField, id)` dengan default `limit=25` dan maksimum `limit=100`.

Status diperbarui menjadi `ACCEPTED` pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang Dipertimbangkan

- **GraphQL:** Fleksibel untuk layar UI multi-entitas, tetapi secara signifikan mempersulit otorisasi per-field, proteksi DoS biaya kueri, caching HTTP, penulisan idempoten, dan integrasi webhook/REST pihak ketiga.
- **tRPC / internal RPC:** Ergonomis khusus untuk keterikatan frontend-backend monorepo TypeScript, tetapi tidak cocok sebagai kontrak OpenAPI publik bagi integrasi eksternal dan klien mobile native di masa depan.

## Konsekuensi

- **Positif:** Otorisasi tingkat endpoint yang jelas, penanganan kesalahan yang dapat diprediksi, presisi moneter yang tepat, dokumentasi OpenAPI yang mudah, dan semantik percobaan ulang (retry) yang aman.
- **Trade-off:** Layar pembacaan yang kompleks (misalnya, `/pets/:id/timeline`, Owner Dashboard) memerlukan endpoint read-model yang dirancang secara cermat untuk menghindari terlalu banyak round-trip dari klien.

## Implikasi Keamanan

- Whitelisting DTO yang ketat mencegah mass assignment; rate limiting (`429 RATE_LIMITED`) melindungi endpoint autentikasi, pencarian, dan webhook; preservasi raw body diaktifkan secara selektif untuk verifikasi HMAC webhook pembayaran masuk (`ADR-0013`).

## Skalabilitas dan Operasional

- Paginasi kursor deterministik menghindari pemindaian `OFFSET` berbiaya O(N) pada tabel bervolume tinggi (`stock_movements`, `invoices`, `audit_logs`); setiap respons menyertakan `meta.requestId` yang berkorelasi dengan log terstruktur (`X-Correlation-Id`).

## Catatan Implementasi

- Sinkronkan `03-API-CONTRACT.md` pada Fase 4 untuk melengkapi endpoint yang hilang (`/inventory/adjustments`, `/files/*`, CRUD RBAC, katalog master, void faktur/nota kredit) serta menandai endpoint MVP vs Fase 2+ secara eksplisit.

## Referensi

- `03-API-CONTRACT.md`
- `docs/analysis/ARCHITECTURE_REVIEW.md` (`AR-32`–`AR-35`)
- ADR Terkait: `ADR-0003`, `ADR-0006`, `ADR-0008`, `ADR-0011`, `ADR-0013`
