# PetCare OS — Kontrak Event Asinkron, Outbox, Background Job & Webhook (v1)

- **ADR yang Selaras:** `ADR-0001`, `ADR-0002`, `ADR-0004`, `ADR-0006`, `ADR-0007`, `ADR-0010`, `ADR-0013` (`ACCEPTED`).
- **Prinsip Keandalan Inti:** Domain event kritis **tidak pernah** dipublikasikan langsung ke Redis/BullMQ di dalam handler HTTP. Event disisipkan secara atomik ke dalam tabel PostgreSQL `outbox_events` di dalam transaksi ACID yang sama dengan mutasi domain, lalu diteruskan ke BullMQ (`Redis AOF + noeviction`) oleh proses Worker terpisah yang didedikasikan khusus.

---

## 1. Transactional Outbox & Topologi Antrean BullMQ

### 1.1 Mekanisme Relay Outbox
1. Layanan domain menulis baris ke `outbox_events (status = 'PENDING', next_attempt_at = now())` di dalam `TransactionContext`.
2. `OutboxRelayWorker` khusus melakukan polling menggunakan indeks parsial `uq_outbox_pending_poll`:
   ```sql
   SELECT * FROM outbox_events
   WHERE status = 'PENDING' AND next_attempt_at <= now()
   ORDER BY next_attempt_at ASC, id ASC
   LIMIT 100
   FOR UPDATE SKIP LOCKED;
   ```
3. Relay memasukkan pekerjaan ke antrean BullMQ target dengan `jobId = outboxEvent.id` (mendeduplikasi percobaan ulang relay) dan menandai `outbox_events.status = 'PUBLISHED', published_at = now()`.
4. Baris yang sudah dipublikasikan dibersihkan secara asinkron setelah jendela retensi berakhir (default 14–30 hari).

### 1.2 Antrean Prioritas BullMQ & Kebijakan Operasional
| Nama Antrean | Beban Kerja | Konkurensi | Maks Percobaan / Backoff | Penanganan Kegagalan |
|---|---|---|---|---|
| `petcare.critical` | Relay outbox, outbound webhook, peringatan rekonsiliasi pembayaran, invalidasi cache entitlement langganan | Tinggi (pool worker khusus) | 8 percobaan, eksponensial (5 detik → 1 jam) | Arahkan ke DLQ + peringatan Pager/Ops seketika |
| `petcare.default` | Notifikasi in-app/Email/WhatsApp, pengingat janji temu & vaksin, pemindaian magic-byte/malware/EXIF `FileAsset` | Sedang | 5 percobaan, eksponensial (10 detik → 15 menit) | Arahkan ke DLQ + peringatan dasbor operasional |
| `petcare.bulk` | Pembersihan `FileAsset(PENDING > 24h)` yatim, penghapusan `IdempotencyRecord`/`UserSession` kedaluwarsa, pemeriksaan rekonsiliasi terjadwal `StockMovement` vs `StockBalance`, penyapuan stok menipis/kedaluwarsa | Rendah (dibatasi/throttled) | 3 percobaan, eksponensial (1 menit → 30 menit) | Catat log & kirim ringkasan peringatan operasional |

### 1.3 Aturan Keamanan Worker Wajib
- **Konfigurasi Redis:** BullMQ berjalan pada Redis khusus yang dikonfigurasi dengan `appendonly yes` (AOF) dan `maxmemory-policy noeviction` (terisolasi ketat dari instance cache `allkeys-lru` mana pun).
- **Isolasi Tenant di Worker:** Setiap payload job BullMQ WAJIB menggunakan kunci `snake_case` dan membawa `organization_id` serta `correlation_id`. Worker WAJIB mengeksekusi seluruh panggilan PostgreSQL di dalam `withTenantContext(job.data.organization_id)` (`SET LOCAL app.current_organization_id`) di bawah peran `petcare_app (NOBYPASSRLS)` (`ADR-0002`).
- **Aturan Privasi Klinis:** Payload event dan webhook serbaguna **TIDAK PERNAH** boleh membawa teks bebas SOAP (`subjective`, `objective`, `assessment`, `plan`), detail diagnosis klinis, atau PII pelanggan yang tidak terenkripsi. Selalu kirimkan ID resource minimal dan metadata status yang tidak sensitif.

---

## 2. Katalog Domain Event Kanonis (17 Event)

### Envelope Event Standar (`snake_case` — Disimpan di `outbox_events` & Dikirim ke Outbound Webhook)
```json
{
  "event_id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "event_type": "dispensing.confirmed",
  "schema_version": 1,
  "occurred_at": "2026-12-16T14:45:00.000Z",
  "organization_id": "11111111-2222-4333-8444-555555555555",
  "branch_id": "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  "correlation_id": "99999999-8888-4777-8666-555555555555",
  "data": {}
}
```

| Tipe Event | Endpoint / Job Pemicu | Kolom Payload `data` Minimal yang Aman Privasi (`snake_case`) | Konsumen Internal |
|---|---|---|---|
| `appointment.created` | `POST /appointments` | `{ appointment_id, pet_id, starts_at, ends_at, status }` | Notifikasi (konfirmasi pemesanan + pengingat jadwal), Outbound Webhook |
| `appointment.rescheduled` | `POST /appointments/:id/reschedule` | `{ appointment_id, pet_id, previous_starts_at, new_starts_at, new_ends_at }` | Notifikasi (pembaruan pengingat), Outbound Webhook |
| `appointment.cancelled` | `POST /appointments/:id/cancel` | `{ appointment_id, pet_id, cancelled_at }` | Notifikasi (pengingat pembatalan), Outbound Webhook |
| `encounter.finalized` | `POST /encounters/:id/finalize` | `{ encounter_id, pet_id, finalized_at, finalized_by_user_id }` *(TANPA teks SOAP)* | Outbound Webhook, pemicu kesiapan Audit/Penagihan |
| `encounter.amended` | `POST /encounters/:id/amendments` | `{ encounter_id, amendment_id, amendment_type, pet_id, amended_at }` *(TANPA teks klinis)* | Outbound Webhook |
| `prescription.authorized` | `POST /prescriptions/:id/review` | `{ prescription_id, encounter_id, pet_id, authorized_at }` | Notifikasi (peringatan Pharmacy Workbench), Outbound Webhook |
| `dispensing.confirmed` | `POST /dispensings/:id/confirm` | `{ dispensing_id, prescription_id, warehouse_id, confirmed_at, item_count }` | Outbound Webhook, kesiapan Penagihan |
| `patient.admitted` | `POST /admissions` | `{ admission_id, pet_id, acuity_level, admitted_at }` | Notifikasi (daftar kerja keperawatan bangsal), Outbound Webhook |
| `patient.discharged` | `POST /admissions/:id/discharge` | `{ admission_id, pet_id, outcome_status, discharged_at }` *(konsumen membedakan pesan berdasarkan `DISCHARGED` vs `TRANSFERRED` vs `DECEASED`)* | Notifikasi (pemberitahuan pemulangan kepada pemilik), Outbound Webhook |
| `invoice.issued` | `POST /invoices/:id/issue` | `{ invoice_id, invoice_number, customer_id, currency_code, grand_total, due_at }` | Notifikasi (tautan faktur), Outbound Webhook, konsumen GL masa depan |
| `invoice.voided` | `POST /invoices/:id/void` | `{ invoice_id, invoice_number, voided_at }` | Outbound Webhook, konsumen GL masa depan |
| `payment.succeeded` | `POST /payments` atau Payment Webhook | `{ payment_id, payment_method, currency_code, amount, invoice_ids[], succeeded_at }` | Notifikasi (tanda terima), Outbound Webhook, konsumen GL masa depan |
| `payment.failed` | Payment Webhook | `{ payment_id, provider, currency_code, amount, failed_at }` | Notifikasi (peringatan kasir/admin), Outbound Webhook |
| `refund.succeeded` | `POST /payments/:id/refunds` / Webhook | `{ refund_id, payment_id, credit_note_id, currency_code, amount, processed_at }` | Notifikasi (tanda terima pengembalian dana), Outbound Webhook, konsumen GL masa depan |
| `stock.low` | Pemeriksaan pasca-pergerakan / penyapuan | `{ warehouse_id, product_variant_id, quantity_on_hand, reorder_level }` | Notifikasi (peringatan Manajer Inventaris), Outbound Webhook |
| `stock.expiring` | Job penyapuan kedaluwarsa harian | `{ warehouse_id, product_variant_id, product_batch_id, batch_number, expires_at, days_remaining }` | Notifikasi (peringatan Apoteker/Inventaris), Outbound Webhook |
| `subscription.changed` | `POST /subscription/change-plan` / SaaS Webhook | `{ subscription_id, plan_id, status, current_period_end, grace_ends_at }` | Invalidasi cache Redis `org:{orgId}:entitlements`, Outbound Webhook |

---

## 3. Webhook Penyedia Pembayaran Masuk (`POST /api/v1/webhooks/payments/:provider`)

1. **Preservasi Raw Body:** NestJS dijalankan dengan `rawBody: true` sehingga byte mentah dari jaringan (`req.rawBody`) diverifikasi sebelum serialisasi ulang JSON apa pun dilakukan.
2. **Verifikasi Tanda Tangan Kriptografis & Anti-Replay:**
   - Cari `IntegrationCredential` terenkripsi yang aktif untuk `:provider` (didekripsi di memori melalui kunci KMS envelope, tidak pernah dicatat di log).
   - Hitung HMAC yang diharapkan menggunakan `crypto.timingSafeEqual`. Tanda tangan yang tidak valid akan menyimpan `PaymentWebhookEvent(signatureValid = false, status = SIGNATURE_INVALID)` dan mengembalikan `401`/`400` tanpa membocorkan waktu perbandingan rahasia (timing side-channel).
   - Tolak stempel waktu (timestamp) di luar jendela toleransi penyedia (default ±300 detik) apabila header timestamp disertakan.
3. **Deduplikasi Basis Data (`UNIQUE (provider, provider_event_id)`):**
   - Sisipkan `PaymentWebhookEvent` di dalam transaksi rekonsiliasi.
   - Jika terjadi konflik keunikan (`23505`), segera kembalikan `200 OK` (`status = IGNORED_DUPLICATE`) tanpa memutasi `Payment` maupun `Invoice`.
4. **Rekonsiliasi Nominal, Mata Uang & Referensi:**
   - Cocokkan referensi merchant penyedia dengan `Payment` internal (serta `organizationId`), lalu verifikasi kesesuaian tepat `Decimal(20,4)` `amount` dan kode ISO `currencyCode`.
   - Jika tidak cocok: simpan `PaymentWebhookEvent(status = RECONCILIATION_FAILED, errorDetail)`, kirim peringatan operasional, dan kembalikan `200 OK` (mengakui penerimaan agar penyedia menghentikan percobaan ulang tanpa batas sekaligus mencegah penyelesaian pembayaran palsu).
   - Jika cocok: secara atomik tetapkan `Payment.status = SUCCEEDED`, `succeededAt`, kunci & alokasikan `PaymentAllocation`, perbarui `Invoice.amountPaid`/`status`, tulis `AuditLog` + `OutboxEvent(payment.succeeded)`, tandai `PaymentWebhookEvent(status = PROCESSED)`, commit, dan kembalikan `200 OK`.

---

## 4. Kontrak Keamanan & Pengiriman Outbound Tenant Webhook

1. **Pertahanan SSRF Saat Registrasi & Pengiriman (`ADR-0013`):**
   - `WebhookEndpoint.url` WAJIB menggunakan `https://` (`http://` tanpa enkripsi ditolak dengan `422 WEBHOOK_URL_BLOCKED_SSRF`).
   - Baik pada saat registrasi (`POST`/`PATCH /webhook-endpoints`) maupun tepat sebelum membuka koneksi TCP di worker (mencegah DNS rebinding), lakukan resolusi DNS dan **blokir**:
     - IPv4 loopback (`127.0.0.0/8`), privat RFC 1918 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local & metadata cloud (`169.254.0.0/16`), CGNAT (`100.64.0.0/10`), multicast/dicadangkan.
     - IPv6 loopback (`::1`), link-local (`fe80::/10`), ULA (`fc00::/7`), IPv6 pemetaan IPv4 privat (`::ffff:127.0.0.1`, dll.).
   - Nonaktifkan redirect HTTP (`redirect: 'error'`) dan terapkan batas waktu koneksi/baca yang ketat (`5s` koneksi, `10s` total).
2. **Penandatanganan HMAC-SHA256 Keluar:**
   - Setiap pengiriman menyertakan header berikut:
     ```http
     X-PetCare-Event-Id: <event_id>
     X-PetCare-Event-Type: <event_type>
     X-PetCare-Timestamp: <unix-epoch-seconds>
     X-PetCare-Signature: t=<unix-epoch-seconds>,v1=<hex-hmac-sha256(timestamp + "." + rawJsonBody, decryptedSigningKey)>
     ```
3. **Percobaan Ulang, Pencatatan & Circuit Breaker:**
   - Setiap percobaan menambahkan baris `WebhookDelivery` yang tidak dapat diubah (`attemptNumber`, `httpStatusCode`, `responseExcerpt` terpotong ≤ 1 KB, `durationMs`).
   - Ulangi pada error jaringan, `429`, atau `5xx` (hingga 8 percobaan dengan exponential backoff); jangan ulangi `4xx` (kecuali `408`/`429`).
   - Setelah `20` kegagalan pengiriman berturut-turut, circuit breaker menetapkan `WebhookEndpoint.isActive = false`, `disabledAt = now()`, dan memberi tahu Admin Organisasi.

---

## 5. Privasi & Deduplikasi Notifikasi Multi-Kanal

- **Adaptor Kanal:** `IN_APP` (selalu aktif, disimpan di `NotificationDelivery`), `EMAIL`, serta `WHATSAPP`/`SMS` yang dapat dikonfigurasi (adaptor pasar Indonesia).
- **Idempotensi:** Setiap pengingat/notifikasi terjadwal menghitung `NotificationDelivery.idempotencyKey` secara deterministik (misalnya, `appt-reminder-24h:{appointmentId}`) yang didukung oleh `@@unique([organizationId, idempotencyKey])` sehingga percobaan ulang worker tidak pernah mengirim pesan WhatsApp/SMS ganda.
- **Aturan Privasi Kanal Eksternal:** Templat untuk `EMAIL`, `WHATSAPP`, dan `SMS` WAJIB hanya berisi metadata operasional (nama hewan, nama cabang klinik, waktu janji temu, nomor/tautan faktur) dan **TIDAK PERNAH** memuat diagnosis klinis, temuan laboratorium, atau catatan SOAP sensitif.
