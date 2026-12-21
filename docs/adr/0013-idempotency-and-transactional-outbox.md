# ADR-0013: Penyimpanan Idempotensi API, Transactional Outbox & Keandalan Webhook

- Status: ACCEPTED
- Tanggal: 2026-12-16 (Diterima: 2026-12-16)
- Decision makers: Product Owner
- Menggantikan: Tidak ada
- Digantikan oleh: Tidak ada

## Konteks

`03-API-CONTRACT.md` §3, §6, §14, §16, dan §17 mewajibkan dukungan `Idempotency-Key` yang mengembalikan `409 IDEMPOTENCY_CONFLICT` saat digunakan ulang dengan payload berbeda, webhook penyedia pembayaran yang terverifikasi serta idempoten, dan pola Outbox untuk event domain yang andal. Namun, `schema.prisma` v1.1.0 tidak memuat `IdempotencyRecord`, `PaymentWebhookEvent`, maupun `OutboxEvent`, dan `ADR-0010` sebelumnya hanya mencantumkan outbox sebagai sebuah "pertimbangan".

## Masalah

Percobaan ulang jaringan pada Wi-Fi klinik/petshop atau pengiriman ulang webhook penyedia pembayaran dapat dengan mudah menyebabkan pembayaran ganda, pengembalian dana (refund) ganda, pengurangan stok ganda, atau penyerahan obat (dispensing) ganda jika idempotensi tidak disimpan secara persisten beserta fingerprinting permintaan dan penguncian in-flight. Pada saat bersamaan, memancarkan event langsung ke Redis/BullMQ di luar transaksi PostgreSQL menyebabkan kehilangan event secara diam-diam saat terjadi crash, dan mengizinkan tenant mengonfigurasi URL webhook keluar secara bebas menimbulkan kerentanan SSRF.

## Keputusan

Mengadopsi **Penyimpanan `IdempotencyRecord` Berbasis PostgreSQL, Tabel `OutboxEvent` Wajib, Deduplikasi `PaymentWebhookEvent` Unik, dan Pipeline Webhook Masuk/Keluar yang Diperkeras (Hardened)**:

1. **Penyimpanan Idempotensi API (`IdempotencyRecord`):**
   - Batasi keunikan berdasarkan `(organizationId, endpointKey, idempotencyKey)` di mana `idempotencyKey` berasal dari header HTTP `Idempotency-Key` (wajib pada operasi tulis kritis: `POST /payments`, `POST /payments/:id/refunds`, `POST /invoices/:id/issue`, `POST /invoices/:id/void`, `POST /sales/:id/complete`, `POST /dispensings/:id/confirm`, `POST /inventory/adjustments`, `POST /stock-transfers/:id/ship|receive`, `POST /purchase-orders/:id/receive`).
   - Simpan `requestHash` kanonis (SHA-256 dari payload permintaan yang dinormalisasi), `status` (`IN_PROGRESS`, `COMPLETED`, `FAILED`), `responseStatusCode`, `responseBodyJson`, `lockedUntil`, `expiresAt` (default TTL 24–72 jam; kunci finansial dipertahankan sesuai kebijakan audit).
   - **Perilaku In-flight & Ketidakcocokan:**
     - Kunci sama + `requestHash` berbeda -> `409 IDEMPOTENCY_CONFLICT`.
     - Kunci sama + `requestHash` sama + `IN_PROGRESS` (percobaan ulang bersamaan) -> `409 CONFLICT` (`IDEMPOTENCY_IN_PROGRESS` + `Retry-After`).
     - Kunci sama + `requestHash` sama + `COMPLETED` -> putar ulang (replay) kode status dan body respons tersimpan secara persis tanpa mengeksekusi ulang mutasi domain.
2. **Transactional Outbox Wajib (`OutboxEvent`):**
   - Layanan domain menuliskan `OutboxEvent` (`organizationId`, `branchId?`, `aggregateType`, `aggregateId`, `eventType`, `schemaVersion`, `payload` [hanya referensi minimal—tidak pernah catatan klinis lengkap], `correlationId`, `status: PENDING | PUBLISHED | FAILED`, `attempts`, `nextAttemptAt`, `publishedAt`) di dalam **transaksi PostgreSQL yang sama** dengan penulisan bisnis.
   - Worker relay khusus melakukan polling dengan `FOR UPDATE SKIP LOCKED` (terkunci per batch), memublikasikan ke BullMQ (`ADR-0010`), dan menandai sebagai `PUBLISHED`.
3. **Webhook Pembayaran Masuk (`PaymentWebhookEvent`):**
   - Pertahankan `rawBody` HTTP secara persis pada `/api/v1/webhooks/payments/:provider` untuk verifikasi tanda tangan HMAC yang aman terhadap serangan waktu (timing-safe) + jendela toleransi stempel waktu anti-replay.
   - Simpan `PaymentWebhookEvent` dengan `UNIQUE (provider, providerEventId)` di dalam transaksi rekonsiliasi; duplikat mengembalikan `200 OK` secara idempoten tanpa menerapkan ulang alokasi; ketidakcocokan rekonsiliasi (jumlah/mata uang/referensi) menyimpan `status = RECONCILIATION_FAILED` dan memberi peringatan kepada tim operasional alih-alih gagal diam-diam atau memaksakan keberhasilan pembayaran.
4. **Webhook Tenant Keluar (`WebhookEndpoint` & `WebhookDelivery`):**
   - Wajibkan URL khusus HTTPS, resolusi DNS + **daftar blokir IP SSRF** (memblokir loopback, rentang privat RFC 1918, link-local `169.254.0.0/16`, metadata cloud, serta IPv6 ULA/loopback) baik saat pendaftaran maupun saat pengiriman melalui proxy egress/soket tervalidasi.
   - Tandatangani payload keluar dengan rahasia HMAC-SHA256 per-endpoint (disimpan terenkripsi amplop / envelope-encrypted) + header stempel waktu; terapkan percobaan ulang *exponential backoff*, pemutus sirkuit (circuit breaker) / penonaktifan otomatis pada endpoint mati yang persisten, serta allow-list DTO ketat yang mengecualikan rekam medis lengkap.

Status diperbarui menjadi `ACCEPTED` pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang Dipertimbangkan

- **Kunci idempotensi khusus Redis:** Cepat, tetapi rentan kehilangan akibat eviksi/restart dan tidak transaksional dengan commit domain PostgreSQL (jika PostgreSQL berhasil commit dan Redis gagal, percobaan ulang akan menduplikasi penulisan).
- **Publikasi BullMQ langsung tanpa PostgreSQL Outbox:** Skema lebih sederhana, tetapi melanggar jaminan event atomik (`CF-02`).
- **Change Data Capture (Debezium / WAL logical decoding) untuk outbox:** Throughput tinggi pada skala masif, tetapi menambah kompleksitas operasional Kafka/Connect yang belum diperlukan pada skala awal (nantinya tetap dapat mengonsumsi tabel `outbox_events` yang sama tanpa hambatan).

## Konsekuensi

- **Positif:** Menghilangkan pembayaran/dispensing ganda saat percobaan ulang jaringan; menjamin nol kehilangan event domain; melindungi rekonsiliasi pembayaran dan mencegah SSRF.
- **Trade-off:** Menambah tabel `idempotency_records`, `outbox_events`, `payment_webhook_events`, `webhook_endpoints`, dan `webhook_deliveries` serta pembersihan retensi terjadwal untuk baris idempotensi kedaluwarsa/outbox yang telah dipublikasikan.

## Implikasi Keamanan

- `IdempotencyRecord` dibatasi ketat oleh `organizationId` sehingga Org B tidak dapat menyelidiki atau bertabrakan dengan kunci milik Org A; snapshot respons yang disimpan tidak menyertakan rahasia/token.
- Penyaringan SSRF pada webhook keluar mencegah pemindaian jaringan internal dan pencurian kredensial metadata cloud (`SECURITY_REVIEW.md` `SEC-14`).

## Skalabilitas dan Operasional

- Indeks `outbox_events` pada `(status, nextAttemptAt)` (partial index `WHERE status = 'PENDING'`) agar polling relay tetap kecil dan cepat; arsipkan/pangkas baris `PUBLISHED` setelah jendela retensi (misalnya, 7–30 hari).

## Catatan Implementasi

- Tambahkan seluruh 5 tabel keandalan/webhook ke `schema.prisma` pada Fase 3; implementasikan `IdempotencyInterceptor`, `OutboxRelayWorker`, dan klien HTTP aman-SSRF pada Fase 7 / Slice 4.

## Referensi

- `02-PRISMA-SCHEMA.md` (§5)
- `03-API-CONTRACT.md` (§3, §6, §14, §16, §17)
- `docs/analysis/SECURITY_REVIEW.md` (`SEC-14`)
- ADR Terkait: `ADR-0001`, `ADR-0004`, `ADR-0006`, `ADR-0009`, `ADR-0010`, `ADR-0012`
