# ADR-0010: Pekerjaan Latar Belakang (Background Jobs) dan Pemrosesan Event

- Status: ACCEPTED
- Tanggal: 2026-11-23 (Direvisi & Diterima: 2026-12-16)
- Decision makers: Product Owner
- Menggantikan: Tidak ada
- Digantikan oleh: Tidak ada

## Konteks

PetCare OS memerlukan eksekusi asinkron yang andal untuk pengingat janji temu/vaksinasi, notifikasi multi-saluran (In-App, Email, WhatsApp/SMS), webhook tenant keluar, tindak lanjut rekonsiliasi pembayaran, pembuatan faktur/laporan PDF, peringatan stok rendah/kedaluwarsa, pemeriksaan rekonsiliasi buku besar (ledger), serta pemindaian malware/pembersihan berkas yatim (orphan cleanup) untuk file privat.

## Masalah

Menjalankan panggilan eksternal yang lambat atau perlu diulang secara sinkron di dalam handler permintaan HTTP menurunkan waktu respons klinis dan POS serta gagal saat gangguan sementara pihak ketiga. Sebaliknya, memasukkan pekerjaan BullMQ ke antrean secara langsung setelah commit PostgreSQL menciptakan mode kegagalan dual-write klasik di mana event hilang secara permanen jika proses crash atau Redis dimulai ulang, dan menjalankan BullMQ pada instans Redis yang dikonfigurasi dengan eviksi LRU secara diam-diam membuang pekerjaan dalam antrean.

## Keputusan

Mengadopsi **PostgreSQL Transactional Outbox + Redis (`AOF + noeviction`) + BullMQ dengan Proses Worker Terpisah yang Didedikasikan**:

1. **Transactional Outbox Wajib (Menyelesaikan `CF-02`):** Event domain kritis (`encounter.finalized`, `prescription.authorized`, `dispensing.confirmed`, `invoice.issued`, `payment.succeeded`, `payment.failed`, `stock.low`, `stock.expiring`, `patient.admitted`, `patient.discharged`, `subscription.changed`, dll.) WAJIB disisipkan ke `outbox_events` di dalam **transaksi PostgreSQL yang sama** dengan mutasi domain (`ADR-0013`). Relay outbox yang andal memublikasikan baris tertunda ke BullMQ dengan semantik pengiriman *at-least-once*.
2. **Runtime Worker Terpisah & Antrean Prioritas:** Jalankan worker BullMQ sebagai proses kontainer yang dapat diskalakan secara independen (berbagi basis kode modular monolith sesuai `ADR-0001`, terpisah dari replika HTTP API) yang dipartisi ke dalam jalur prioritas:
   - `critical`: relay outbox, peringatan rekonsiliasi pembayaran, pengiriman webhook;
   - `default`: notifikasi, pengingat janji temu/vaksin, validasi berkas/pemindaian malware;
   - `bulk`: ekspor laporan, pemrosesan batch PDF, pembersihan berkas R2 yatim (orphan), rekonsiliasi buku besar inventaris.
3. **Durabilitas & Pemisahan Redis:** BullMQ WAJIB berjalan pada Redis yang dikonfigurasi dengan **`appendonly yes` (AOF)** dan **`maxmemory-policy noeviction`** (terisolasi dari instans cache volatil `allkeys-lru` mana pun) sehingga pekerjaan dalam antrean tidak pernah dieviksi secara diam-diam.
4. **Handler Idempoten, Percobaan Ulang Terbatas & DLQ:** Setiap handler pekerjaan harus bersifat idempoten secara ketat; konfigurasikan *exponential backoff* dengan jumlah percobaan terbatas, arahkan pekerjaan yang kehabisan percobaan ke Dead Letter Queue (DLQ) dengan alerting, dan sediakan perkakas replay admin yang diaudit.
5. **Konteks Tenant & Privasi Klinis:** Setiap payload pekerjaan WAJIB menyertakan `organizationId`, `correlationId`, dan `branchId` opsional; worker memvalidasi ulang keberadaan tenant dan mengeksekusi panggilan DB di dalam `withTenantContext()` (`ADR-0002`). Payload event dan webhook TIDAK BOLEH PERNAH membawa catatan SOAP klinis lengkap atau rahasia (secrets) mentah (`03-API-CONTRACT.md` §16).
6. **Klarifikasi Batas Sinkron:** Proyeksi saldo inventaris waktu-nyata (`ADR-0004`) dan mutasi alokasi pembayaran (`ADR-0006`) tetap menjadi **transaksi PostgreSQL sinkron**—tidak pernah ditunda ke BullMQ.

Status diperbarui menjadi `ACCEPTED` pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang Dipertimbangkan

- **Enqueue langsung BullMQ tanpa Transactional Outbox:** Sedikit lebih sedikit komponen bergerak, tetapi rentan kehilangan event secara permanen saat terjadi crash di antara commit PostgreSQL dan penulisan Redis, serta bertentangan dengan `03-API-CONTRACT.md` §17.
- **Antrean bawaan PostgreSQL (`pg-boss` / `Graphile Worker`):** Menghilangkan Redis untuk antrean pekerjaan dengan atomisitas DB tunggal, tetapi menambah beban polling/vacuum ke PostgreSQL utama pada volume pekerjaan tinggi sementara Redis tetap dibutuhkan untuk rate limiting dan caching pencabutan autentikasi.
- **Message broker khusus (RabbitMQ / Kafka):** Overhead operasional berlebihan untuk skala awal modular monolith.

## Konsekuensi

- **Positif:** Nol kehilangan event domain kritis saat crash; latensi API terisolasi; percobaan ulang aman dan observabilitas DLQ; propagasi tenant yang bersih.
- **Trade-off:** Memerlukan pengelolaan relay `outbox_events`, pemantauan lag outbox & kedalaman DLQ, serta penegakan konfigurasi Redis `noeviction` terpisah dari cache volatil.

## Implikasi Keamanan

- Worker berjalan di bawah peran DB aplikasi `NOBYPASSRLS` yang sama dengan konteks tenant `SET LOCAL` eksplisit (`ADR-0002`); worker webhook keluar menegakkan HTTPS ketat dan daftar blokir IP SSRF (`ADR-0013`).
- Payload pekerjaan tidak menyertakan catatan klinis sensitif dan kredensial sehingga berkas snapshot/AOF Redis tidak menjadi penyimpanan data klinis sekunder.

## Skalabilitas dan Operasional

- Konkurensi worker dan jumlah replika diskalakan per jalur antrean (`critical`, `default`, `bulk`).
- Memancarkan metrik untuk `outbox_pending_count`, `outbox_oldest_age_seconds`, `queue_depth`, `job_duration_ms`, dan `dlq_count`.

## Catatan Implementasi

- Tambahkan model `OutboxEvent` pada Fase 3 (`ADR-0013`) dan konfigurasikan entrypoint Docker API + Worker terpisah serta Redis `noeviction` pada Fase 7.

## Referensi

- `02-PRISMA-SCHEMA.md` (§5)
- `03-API-CONTRACT.md` (§16–17)
- `docs/analysis/ADR_REVIEW.md`
- ADR Terkait: `ADR-0001`, `ADR-0002`, `ADR-0004`, `ADR-0006`, `ADR-0007`, `ADR-0013`
