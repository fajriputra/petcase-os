# PetCare OS — Security Architecture & Multi-Tenancy Threat Review (Phase 1)

- **Fase:** Phase 1 — Deep Architecture Audit & Gap Analysis (Non-Implementation)
- **Cakupan Audit Keamanan:** Authentication, RBAC, Hak Akses Organization & Branch, Isolasi Multi-Tenant, Audit Logs, Perlindungan Data Sensitif, Keamanan Akses File, Keamanan API/Webhook, Platform Admin, dan Customer Portal.
- **Kepatuhan Guardrail:** Tidak ada kode/skema/ADR yang dimodifikasi; tidak ada persyaratan regulasi negara tertentu yang dikarang (seluruh persyaratan hukum, privasi data, dan retensi medis/farmasi ditandai eksplisit untuk validasi ahli hukum/kepatuhan kompeten).

---

## Ringkasan Postur Keamanan & Distribusi Temuan

Total **16 temuan keamanan** (`SEC-01` s.d. `SEC-16`) teridentifikasi dari audit mendalam terhadap paket konteks `v1.1.0`:

| Prioritas | Jumlah | Makna Risiko |
|---|---:|---|
| **`BLOCKER`** | **7** | Celah fondasional keamanan/isolasi tenant; wajib ditetapkan keputusannya di Phase 2 (ADR) dan didesain di Phase 3–4 sebelum Slice 1 dibangun. |
| **`HIGH`** | **8** | Risiko kebocoran data sensitif, eskalasi privilese, SSRF, atau lemahnya audit/perlindungan file; wajib ditutup sebelum produksi modul terkait. |
| **`MEDIUM`** | **1** | Hardening permukaan API & mitigasi penyalahgunaan operasional. |
| **`LOW`** | **0** | — |
| **Total** | **16** | |

---

## Bagian 1 — Model Ancaman (*Threat Actors* & Permukaan Serangan)

| Aktor Ancaman | Vektor Serangan Utama pada PetCare OS | Dampak Bisnis / Klinis |
|---|---|---|
| **Pengguna Staf Tenant Nakal / Terkompromi** | Memanipulasi `X-Organization-Id`, `X-Branch-Id`, atau UUID resource milik tenant/cabang lain (IDOR); memanfaatkan token lama setelah membership dicabut; mengubah/menghapus catatan medis final atau manipulasi kas/stok. | Kebocoran data pasien & pendapatan lintas klinik, manipulasi rekam medis, penggelapan kas/obat. |
| **Tenant Admin Nakal** | Mendaftarkan URL jaringan internal/cloud metadata pada `WebhookEndpoint` (**SSRF**); memodifikasi `Role.isSystem`; mengunggah file HTML/SVG/malware lewat fitur lampiran. | Eksfiltrasi kredensial infrastruktur, kompromi lintas tenant, serangan XSS terhadap staf lain. |
| **Penyerang Eksternal (Unauthenticated)** | Brute-force/credential stuffing pada `/auth/login`, pemalsuan atau *replay* webhook `POST /webhooks/payments/:provider`, pencurian JWT dari `localStorage` via XSS, enumerasi keberadaan akun/organisasi. | Pengambilalihan akun klinis, pembebanan pembayaran palsu (*forged payment success*), kebocoran identitas pelanggan. |
| **Operator Platform (*Super Admin*)** | Akses dukungan (*support*) tanpa batas waktu, tanpa persetujuan, atau otomatis membaca catatan medis sensitif lintas organisasi. | Pelanggaran privasi lintas seluruh pelanggan SaaS dan hilangnya kepercayaan pasar. |
| **Pengguna Customer Portal** | Horizontal IDOR (mengakses hewan/invoice pelanggan lain), vertical privilege escalation (memanggil endpoint staf), atau membaca catatan klinis internal yang tidak dimaksudkan untuk pemilik hewan. | Kebocoran data pelanggan lain dan terbukanya catatan medis internal. |

---

## Bagian 2 — Temuan Keamanan Terperinci (`SEC-01` s.d. `SEC-16`)

### 2.1 Authentication & Session Security

#### `SEC-01` — Strategi Autentikasi, IdP, & Mekanisme Transport Token Next.js Belum Diputuskan
- **Permasalahan:** `00-PROJECT-CONTEXT.md` §10 #1 mencatat IdP dan strategi sesi sebagai keputusan terbuka. `03-API-CONTRACT.md` §3 mencontohkan header `Authorization: Bearer <access-token>`, sedangkan klien utamanya adalah browser Next.js App Router. Menyimpan token Bearer di `localStorage`/`sessionStorage` rentan terhadap pencurian sesi oleh XSS, sementara pemakaian `HttpOnly; Secure; SameSite` cookie memerlukan arsitektur CSRF protection dan pengaturan CORS/BFF yang eksplisit.
- **Dampak:** Implementasi autentikasi di Slice 1 berisiko salah desain transport sesi dan membuka peluang pembajakan sesi klinis/keuangan.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Tetapkan pilihan IdP (in-app vs external OIDC seperti Keycloak/Auth0/Clerk/Cognito) serta pola sesi web (direkomendasikan **HttpOnly Secure Cookie via Next.js BFF / same-site API dengan proteksi CSRF**, sementara `Bearer` dikhususkan untuk integrasi API/mobile mendatang) melalui kandidat `ADR-0011` pada Phase 2.
- **Dokumen & Modul Terdampak:** `00-PROJECT-CONTEXT.md`, `03-API-CONTRACT.md`, kandidat `ADR-0011`, modul `Platform Core`, Frontend Next.js.

#### `SEC-02` — Ketiadaan Model Sesi, Rotasi Refresh Token, Brute-Force Protection, MFA, & Revokasi Instan
- **Permasalahan:** `schema.prisma` hanya menyimpan `User.passwordHash String?` tanpa `Session`, `RefreshToken`, `PasswordResetToken`, maupun `MfaFactor`. Belum ada kebijakan: algoritma hashing password (mis. Argon2id), deteksi *refresh token reuse*, lockout/rate-limit login & reset password, MFA wajib bagi peran sensitif (`Organization Owner/Admin`, `Veterinarian`, `Pharmacist`, `Platform Operator`), dan mekanisme pencabutan sesi instan ketika `Membership.status` berubah menjadi `SUSPENDED`/`REVOKED` atau `User.isActive = false`.
- **Dampak:** Akun staf yang diberhentikan atau kredensial yang bocor tetap dapat mengakses rekam medis dan transaksi kasir hingga masa berlaku access token habis.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Tambahkan model `Session`/`RefreshToken`/`PasswordResetToken`/`MfaFactor` (jika in-app auth dipilih), gunakan access token berumur pendek (mis. 5–15 menit) + pemeriksaan status sesi/membership via Redis revocation cache, wajibkan Argon2id, dan tetapkan kebijakan MFA berbasis peran pada kandidat `ADR-0011`.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `03-API-CONTRACT.md`, kandidat `ADR-0011`, modul `Platform Core`.

### 2.2 RBAC, Entitlements & Scope Authorization

#### `SEC-03` — Pipeline Evaluasi Otorisasi Berlapis Belum Dibakukan
- **Permasalahan:** `CLAUDE.md`, `ADR-0008`, dan `00-PROJECT-CONTEXT.md` mensyaratkan pengecekan Auth, Principal Type, Membership, Entitlement modul, Branch scope, RBAC Permission, dan Resource policy — namun belum ada kontrak arsitektur baku untuk urutan dan sifat *fail-closed* dari rantai NestJS Guards.
- **Dampak:** Risiko developer lupa memasang salah satu guard pada endpoint tertentu (mis. cek RBAC lulus, tetapi lupa cek `OrganizationEntitlement` atau `Branch` grant), sehingga fitur berbayar atau data cabang lain dapat diakses tanpa izin.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Terapkan **Global Default-Deny Guard Pipeline** di NestJS (endpoint wajib mendeklarasikan scope & permission eksplisit, atau ditolak secara default; pengecualian publik hanya melalui decorator `@PublicEndpoint()` yang diaudit) dan dokumentasikan pada revisi `ADR-0008` & kandidat `ADR-0014`.
- **Dokumen & Modul Terdampak:** `docs/adr/0008-authorization.md`, kandidat `ADR-0014`, `03-API-CONTRACT.md`, seluruh controller & modul backend.

#### `SEC-04` — Risiko Eskalasi Privilese Manajemen Role, Role per Cabang, & Semantik `MembershipBranch` Kosong
- **Permasalahan:** (1) Belum ada aturan anti-eskalasi yang melarang pengguna memodifikasi `Role.isSystem = true` atau memberikan `Permission` yang lebih tinggi dari miliknya sendiri. (2) `MembershipRole` hanya berada di level organisasi sehingga tidak mendukung peran berbeda di cabang berbeda (`AR-08`). (3) Belum ada definisi eksplisit bahwa daftar `MembershipBranch` kosong harus selalu ditolak (*fail-closed*) kecuali ada flag eksplisit akses seluruh cabang.
- **Dampak:** Admin lokal atau kesalahan konfigurasi role dapat mengeskalasi hak akses ke seluruh organisasi atau mengunci/membuka akses cabang secara tidak disengaja.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Kunci `Role.isSystem` agar read-only bagi tenant, terapkan validasi anti-eskalasi pada service manajemen role/membership, putuskan dukungan role per cabang (`OQ-05`), dan tegaskan kebijakan `MembershipBranch` kosong *fail-closed* pada revisi `ADR-0008`.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `docs/adr/0008-authorization.md`, `docs/adr/0003-organization-branch-model.md`, modul `Platform Core`.

#### `SEC-05` — Belum Dikodifikasinya Matriks Izin Baca vs Tulis Lintas Cabang & Gudang Org-Level
- **Permasalahan:** `Customer` dan `Pet` bersifat *organization-wide*, sedangkan `Encounter`, `Appointment`, `Admission`, dan `Invoice` ber-`branchId`, serta `Warehouse.branchId` bisa `null`. Tidak ada kebijakan tegas apakah staf yang hanya diberi akses Cabang A boleh membaca `Encounter` atau `Invoice` Cabang B, atau memotong stok dari `Warehouse` pusat (`branchId = null`).
- **Dampak:** Ketidakkonsistenan pengecekan cabang antar modul yang membuka celah akses data finansial/operasional lintas cabang.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Definisikan matriks izin *cross-branch read vs write* per domain (mis. kontinuitas klinis pasien boleh dibaca oleh pemegang izin klinis org-wide sambil tetap membatasi operasi tulis dan akses finansial/stok ke cabang yang diizinkan, setelah dikonfirmasi PO di `OQ-06`) serta aturan izin khusus untuk gudang pusat.
- **Dokumen & Modul Terdampak:** `docs/adr/0003-organization-branch-model.md`, `docs/adr/0008-authorization.md`, `03-API-CONTRACT.md`, modul `Clinical`, `Pharmacy`, `Hospital`, `Inventory`, `Finance`.

### 2.3 Isolasi Multi-Tenant & Pencegahan Kebocoran Data Lintas-Tenant

#### `SEC-06` — Ketiadaan Composite Tenant-Safe Foreign Keys & 13 Tabel Anak Tanpa `organizationId`
- **Permasalahan:** Nol (0) dari 41 tabel tenant-owned di `schema.prisma` menerapkan composite FK `(parentId, organizationId) → parent(id, organizationId)` dan 13 tabel anak tidak memiliki `organizationId` (`AR-06`).
- **Dampak:** Kesalahan parameter di service/controller memungkinkan relasi lintas tenant tersimpan sah di PostgreSQL (mis. `MembershipRole` mengaitkan role Org B ke staf Org A, atau `PaymentAllocation` mengaitkan pembayaran Org A ke invoice Org B).
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Denormalisasi `organizationId` ke seluruh tabel anak tenant-owned dan wajibkan composite tenant-safe FK pada Phase 3 (`ADR-0012`).
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, `docs/adr/0002`, kandidat `ADR-0012`, seluruh modul database.

#### `SEC-07` — Keputusan PostgreSQL RLS & Risiko Kebocoran Konteks Tenant di Connection Pool
- **Permasalahan:** `ADR-0002` belum memutuskan adopsi PostgreSQL RLS. Jika RLS diterapkan menggunakan session-level `SET app.current_organization_id` di atas connection pooler (PgBouncer / Prisma pool), koneksi yang dipakai ulang akan **mewariskan konteks Org A ke request Org B** — salah satu celah multi-tenant paling berbahaya. Sebaliknya, jika RLS tidak dipakai, `$queryRaw` atau bug repository tanpa filter `organizationId` bisa membocorkan seluruh tabel.
- **Dampak:** Risiko kebocoran massal data medis dan finansial lintas organisasi.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Putuskan arsitektur RLS di `ADR-0002`: bila RLS aktif, wajib gunakan role DB non-superuser (`NOBYPASSRLS`) + `FORCE ROW LEVEL SECURITY` + `SET LOCAL app.current_organization_id` di dalam transaksi per request (`RESET` otomatis saat commit/rollback); bila ditunda, wajibkan repository tenant-scoped + composite FK + rule CI yang melarang query Prisma tanpa tenant scope dan melarang `$queryRawUnsafe`.
- **Dokumen & Modul Terdampak:** `docs/adr/0002-multi-tenant-isolation.md`, `02-PRISMA-SCHEMA.md`, `Platform Core`, lapisan infrastruktur Prisma/DB.

#### `SEC-08` — Vektor Kebocoran Lintas-Tenant di Luar SQL (Redis, BullMQ, `403`/`404`, Referensi Polimorfik)
- **Permasalahan:** (1) Shared Redis & BullMQ (`ADR-0010`) belum memiliki standar prefix tenant `org:{orgId}:...` dan validasi konteks tenant sebelum worker memproses job. (2) Mengembalikan `403 FORBIDDEN` untuk UUID milik tenant lain sementara mengembalikan `404` untuk UUID tak ada membocorkan eksistensi resource lintas tenant (`03-API-CONTRACT.md` §6). (3) Kolom polimorfik (`InvoiceLine.sourceType/sourceId`, `StockMovement.referenceType/referenceId`) tidak dilindungi FK sehingga rawan menautkan ID tenant lain.
- **Dampak:** Kebocoran informasi eksistensi pasien/tagihan lintas klinik, *cache poisoning* lintas tenant, dan eksekusi background job pada organisasi yang salah.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Wajibkan helper pembuat kunci Redis bertenant, validasi ulang `(organizationId, resourceId)` di dalam worker BullMQ, standarkan respons `404 RESOURCE_NOT_FOUND` untuk kegagalan lookup lintas tenant (sambil mencatat `DENIED` di audit internal), dan wajibkan verifikasi kepemilikan tenant saat menyimpan referensi polimorfik.
- **Dokumen & Modul Terdampak:** `03-API-CONTRACT.md`, `docs/adr/0002`, `0010`, modul `Platform Core`, `Finance`, `Inventory`, `Notification`, `Integration`.

### 2.4 Akses Privileged Platform Operator & Batas Customer Portal

#### `SEC-09` — Ketiadaan Desain Akses *Break-Glass* Platform Operator (`01-DATA-ARCHITECTURE.md` §2.3)
- **Permasalahan:** `01-DATA-ARCHITECTURE.md` §2.3 mensyaratkan operator platform menggunakan kapabilitas admin terpisah yang *audited*, *time-bound*, dan **tidak otomatis membuka konten medis**. Namun tidak ada tabel `PlatformAdminAccessGrant`, tidak ada alur persetujuan/tiket *just-in-time* (JIT), tidak ada pemisahan akun/endpoint operator dari endpoint tenant, dan tidak ada mask/redaksi bidang medis pada mode dukungan default.
- **Dampak:** Risiko penyalahgunaan akses super-admin internal atau tidak adanya prosedur dukungan darurat yang aman dan dapat dipertanggungjawabkan.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Rancang protokol *Platform Support Break-Glass* pada kandidat `ADR-0011`: identitas operator terpisah + MFA wajib, endpoint `/api/v1/platform/*` terpisah, grant akses ke tenant bersifat *time-bound* (mis. 1–4 jam) dengan alasan/tiket dan (bila disepakati bisnis) notifikasi ke Org Owner, serta **blokir default atas konten SOAP/lampiran medis**.
- **Dokumen & Modul Terdampak:** `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, kandidat `ADR-0011`, modul `Platform Core`, `Governance`.

#### `SEC-10` — Isolasi Identitas & Kontrol Pengungkapan Data untuk Customer Portal
- **Permasalahan:** Customer Portal (`04-UI-UX-WIREFRAMES.md` §12) memberikan akses langsung kepada pemilik hewan/*caregiver* untuk melihat hewan, janji temu, dokumen medis yang dibagikan, dan invoice. Belum ada arsitektur pemisahan principal Customer vs Staff maupun mekanisme flag pengungkapan eksplisit (*explicit disclosure*).
- **Dampak:** Risiko *vertical privilege escalation* (pelanggan memanggil endpoint internal staf) atau terbukanya catatan klinis internal/komentar staf yang tidak boleh dilihat pemilik hewan.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Pisahkan namespace API & tipe principal (`PORTAL_CUSTOMER` vs `TENANT_STAFF`) pada kandidat `ADR-0019`, verifikasi keterkaitan aktif `(customerId, petId, validUntil IS NULL)` pada setiap query portal, dan wajibkan atribut `isSharedWithCustomer = true` (default `false`) untuk seluruh dokumen/ringkasan medis yang dapat tampil di portal.
- **Dokumen & Modul Terdampak:** `04-UI-UX-WIREFRAMES.md`, `01-DATA-ARCHITECTURE.md`, `03-API-CONTRACT.md`, kandidat `ADR-0019`, modul `Customer Portal`, `Patient`, `Clinical`, `Finance`.

### 2.5 Audit Logs & Non-Repudiation

#### `SEC-11` — Proteksi Append-Only, Kelengkapan Atribut, & Redaksi PII pada `AuditLog`
- **Permasalahan:** Tabel `audit_logs` (`schema.prisma:730-745`) tidak memiliki proteksi DB agar aplikasi tidak dapat menjalankan `UPDATE`/`DELETE`, tidak memiliki kolom `actorType` (`USER`/`PLATFORM_ADMIN`/`SYSTEM`/`WEBHOOK`), `outcome` (`SUCCESS`/`DENIED`), `ipAddress`, atau `userAgent`, dan memakai `metadata Json?` bebas tanpa aturan redaksi.
- **Dampak:** Penyerang yang mengompromikan aplikasi dapat menghapus jejaknya; percobaan akses tidak sah (`403`/`404` lintas tenant) tidak terlacak; dan isi SOAP/password/token berisiko tertulis mentah ke kolom JSON audit.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Cabut hak `UPDATE`/`DELETE` pada tabel `audit_logs` untuk DB user aplikasi, tambahkan kolom `actorType`, `outcome`, `ipAddress`, `userAgent`, terapkan serializer *allow-list* ter-redaksi untuk `metadata`, dan dokumentasikan dalam kandidat `ADR-0017`.
- **Dokumen & Modul Terdampak:** `schema.prisma`, `01-DATA-ARCHITECTURE.md`, kandidat `ADR-0017`, modul `Governance`, seluruh modul.

#### `SEC-12` — Arsitektur Audit Akses Baca Rekam Medis (*Medical Read-Audit*)
- **Permasalahan:** `01-DATA-ARCHITECTURE.md` §12 mewajibkan *"Medical record access must be auditable"*. Mencatat setiap operasi `GET` profil pasien, encounter, dan download lampiran ke tabel `audit_logs` transaksional tanpa pemisahan/partisi dapat menghasilkan jutaan baris/bulan dan mengganggu performa tulis transaksi utama.
- **Dampak:** Antara kewajiban audit akses medis diabaikan (risiko privasi/kepatuhan), atau tabel `audit_logs` mengalami pembengkakan dan degradasi performa serius.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Rancang tabel terpisah `medical_access_logs` dengan partisi bulanan PostgreSQL (append-only, retensi terkonfigurasi sesuai validasi ahli hukum `OQ-25`), dicatat secara andal pada setiap akses baca dokumen klinis dan penerbitan signed URL lampiran medis (kandidat `ADR-0017`).
- **Dokumen & Modul Terdampak:** `01-DATA-ARCHITECTURE.md`, `schema.prisma`, kandidat `ADR-0017`, modul `Governance`, `Clinical`, `Patient`, `FileStorage`.

### 2.6 Perlindungan Data Sensitif, Enkripsi & Keamanan API/Webhook

#### `SEC-13` — Enkripsi Kredensial Integrasi, Klasifikasi Data, & Retensi/Pseudonymization
- **Permasalahan:** (1) `IntegrationCredential` (API key payment gateway, webhook signing secret, token WhatsApp/Email) belum memiliki spesifikasi enkripsi (*envelope encryption* AES-256-GCM dengan KMS/key rotation). (2) Belum ada kebijakan TLS wajib antara app ↔ PostgreSQL ↔ Redis dan enkripsi backup. (3) Belum ada alur teknis *pseudonymization* saat pelanggan meminta penghapusan data pribadi tanpa menghapus rekam medis/keuangan yang mungkin wajib dipertahankan secara hukum (`01-DATA-ARCHITECTURE.md` §12, `OQ-25`). (4) Belum ada batasan pengiriman data sensitif ke penyedia AI eksternal (kandidat `ADR-0021`).
- **Dampak:** Kebocoran backup DB langsung membocorkan kredensial payment gateway seluruh tenant; risiko pelanggaran privasi pelanggan atau penghapusan rekam klinis/pajak secara keliru.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Terapkan matriks klasifikasi data (Bagian 4), wajibkan *envelope encryption* untuk semua secret tenant di DB, aktifkan TLS end-to-end dan enkripsi disk/backup, serta kunci persyaratan retensi/residensi/pseudonymization bersama konsultan hukum/privasi (`OQ-25`) sebelum fase produksi.
- **Dokumen & Modul Terdampak:** `01-DATA-ARCHITECTURE.md`, `SCHEMA-COVERAGE.md`, kandidat `ADR-0017`, `ADR-0021`, modul `Integration`, `Customer`, `Governance`.

#### `SEC-14` — Keamanan Inbound Payment Webhook & Perlindungan SSRF pada Outbound Webhook
- **Permasalahan:** (1) `POST /webhooks/payments/:provider` memerlukan verifikasi HMAC terhadap **raw HTTP body** (parser JSON standar NestJS mengubah whitespace/key order sehingga merusak verifikasi tanda tangan kecuali `rawBody: true`), pengecekan timestamp *anti-replay*, serta tabel unik `PaymentWebhookEvent` untuk mencegah pemrosesan ganda. (2) `WebhookEndpoint` yang didaftarkan admin tenant untuk menerima event outbound (§16) rentan terhadap **SSRF (Server-Side Request Forgery)** jika tenant memasukkan URL seperti `http://169.254.169.254/latest/meta-data`, `http://localhost:6379`, atau IP privat RFC 1918/IPv6 loopback — selain belum memiliki standar HMAC outbound signature & larangan konten medis penuh.
- **Dampak:** Penyerang dapat memalsukan status pembayaran lunas (`payment.succeeded`), atau admin tenant nakal dapat memindai jaringan internal/mencuri kredensial cloud server.
- **Prioritas:** `BLOCKER`
- **Rekomendasi Solusi:** Wajibkan `rawBody` + verifikasi tanda tangan konstan-waktu (*timing-safe*) + timestamp window + unique `PaymentWebhookEvent` untuk inbound webhook; dan untuk outbound webhook wajibkan skema HTTPS saja, resolusi DNS + blokir IP privat/loopback/link-local/metadata (*egress proxy/SSRF filter*), HMAC signing + secret rotation, serta DTO allow-list bebas konten medis penuh (`ADR-0013`).
- **Dokumen & Modul Terdampak:** `03-API-CONTRACT.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma`, kandidat `ADR-0013`, modul `Integration`, `Finance`.

#### `SEC-15` — Hardening Permukaan API (Mass Assignment, Rate Limiting & Query Injection)
- **Permasalahan:** `03-API-CONTRACT.md` §5 & §6 menyebut `429 RATE_LIMITED` dan larangan menerima objek Prisma `where` mentah dari klien, tetapi belum mendefinisikan kebijakan rate limit bertingkat (per IP, per user, per org, khusus endpoint `/auth/*`, `/webhooks/*`, dan pencarian berat), konfigurasi wajib NestJS `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`, batas ukuran body JSON & panjang array item, serta header keamanan HTTP (CSP, HSTS, X-Content-Type-Options, CORS strict origin).
- **Dampak:** Risiko *mass assignment* (`organizationId`/`price`/`status`), *denial of service* pada endpoint mahal (pencarian/laporan/upload), atau eksploitasi XSS/clickjacking di browser.
- **Prioritas:** `MEDIUM`
- **Rekomendasi Solusi:** Tetapkan standar hardening middleware/pipe dan kebijakan rate limiting berbasis Redis pada Phase 4 & 7.
- **Dokumen & Modul Terdampak:** `03-API-CONTRACT.md`, `docs/adr/0009-rest-api.md`, `IMPLEMENTATION-PLAN.md` (Phase 7), API Gateway / NestJS Core & Next.js.

### 2.7 Keamanan Akses File & Object Storage Privat

#### `SEC-16` — Keamanan Siklus Hidup File Privat di Cloudflare R2 (`ADR-0007`)
- **Permasalahan:** `ADR-0007` melarang bucket publik dan mewajibkan signed URL berumur pendek, tetapi belum memiliki desain pengamanan end-to-end: (1) tabel `FileAsset` dengan metadata ACL (`organizationId`, `branchId`, `resourceType`, `resourceId`, `visibility`, `scanStatus`, `isLockedByFinalizedRecord`); (2) validasi *magic bytes* MIME (bukan sekadar header `Content-Type`) dan pembatasan ukuran file saat presigned PUT; (3) pencegahan **Stored XSS** (larang SVG/HTML aktif atau paksa `Content-Disposition: attachment` + domain storage terisolasi); (4) pemindaian malware (*quarantine → clean*) sebelum file dapat diunduh; (5) penghapusan metadata EXIF/GPS pada foto yang dapat dibagikan eksternal; (6) prefix key wajib `{organizationId}/{uuid}` non-prediktif; (7) TTL signed URL singkat (mis. 60–300 detik) + audit log download file medis; dan (8) verifikasi region/jurisdiction R2 terhadap kebutuhan *data residency* Indonesia (`OQ-25`).
- **Dampak:** Risiko unggahan malware/SVG-XSS, kebocoran foto/lampiran medis lintas tenant, atau penghapusan bukti lampiran dari rekam medis yang sudah difinalisasi.
- **Prioritas:** `HIGH`
- **Rekomendasi Solusi:** Perkuat `ADR-0007` pada Phase 2 dengan alur `POST /files/upload-url → Direct PUT ke R2 → POST /files/:id/confirm (+ scan/validasi) → GET /files/:id/download-url (authZ + audit + short TTL)` serta kunci `FileAsset` saat `Encounter` difinalisasi.
- **Dokumen & Modul Terdampak:** `docs/adr/0007-object-storage.md`, `schema.prisma`, `03-API-CONTRACT.md`, modul `FileStorage`, `Patient`, `Clinical`, `Grooming/Boarding`.

---

## Bagian 3 — Target Defense-in-Depth Authorization & Request Pipeline

Setiap request API tenant wajib melewati gerbang berurutan dan bersifat **fail-closed** (jika salah satu tahap gagal, eksekusi berhenti seketika dan percobaan akses ditolak dicatat):

```mermaid
flowchart TD
    REQ["Incoming HTTPS Request\n(TLS + Rate Limit + Body Size Limit)"] --> AUTH["1. Authentication Guard\n(Verify Session Cookie + CSRF / Bearer Token\n+ Check Revocation Cache)"]
    AUTH -->|"Invalid / Expired"| E401["401 UNAUTHENTICATED"]
    AUTH --> ACTIVE["2. Principal & Account Guard\n(User.isActive == true\n+ Verify Principal Type:\nTENANT_STAFF vs PORTAL_CUSTOMER vs PLATFORM_ADMIN)"]
    ACTIVE -->|"Wrong Principal Surface"| E403A["403 FORBIDDEN + Audit DENIED"]
    ACTIVE --> ORG["3. Organization Membership Guard\n(Validate X-Organization-Id against Server Memberships\n+ Membership.status == ACTIVE\n+ Organization.status == ACTIVE)"]
    ORG -->|"Missing / Unauthorized Org"| E403B["403 FORBIDDEN + Audit DENIED"]
    ORG --> ENT["4. Module Entitlement Guard\n(Check OrganizationEntitlement & Subscription State\n— allow read-only clinical history per policy)"]
    ENT -->|"Module Disabled"| E403C["403 FORBIDDEN (ENTITLEMENT_REQUIRED)"]
    ENT --> BR["5. Branch Scope Guard\n(Validate X-Branch-Id / Target Branch against MembershipBranch\n— fail closed if empty unless explicit org-wide policy)"]
    BR -->|"Unauthorized Branch"| E403D["403 FORBIDDEN + Audit DENIED"]
    BR --> RBAC["6. RBAC Permission Guard\n(Evaluate Role → Permission for Action)"]
    RBAC -->|"Missing Permission"| E403E["403 FORBIDDEN + Audit DENIED"]
    RBAC --> RES["7. Domain Resource Policy & State Guard\n(Verify resource belongs to Org & Branch,\nCheck Immutability/Finalized State, Optimistic Version)"]
    RES -->|"Out-of-Tenant ID"| E404["404 RESOURCE_NOT_FOUND\n(Anti-Enumeration + Internal Audit DENIED)"]
    RES --> DB["8. Database Defense-in-Depth\n(Tenant-Scoped Repository + Composite Tenant FK\n+ Optional PostgreSQL RLS via SET LOCAL)"]
```

---

## Bagian 4 — Baseline Klasifikasi Data & Aturan Penanganan

> **Catatan Kepatuhan:** Penetapan kewajiban hukum spesifik (masa retensi minimum, residensi data, pelaporan pelanggaran data) **wajib ditinjau ahli hukum/privasi** sesuai yurisdiksi Indonesia dan negara ekspansi (`OQ-25`).

| Kelas Data | Contoh Entitas / Field | Penyimpanan & Enkripsi | Log / Webhook / AI | Kontrol Akses & Audit |
|---|---|---|---|---|
| **Kelas 0 — Publik / Referensi Global** | `Species`, `Breed`, `DiagnosisCatalog` global, `Plan` publik | DB standar, TLS in-transit | Boleh di log operasional | Read-only bagi tenant terautentikasi |
| **Kelas 1 — Operasional Internal Tenant** | `Product`, `Warehouse`, `StockBalance`, `Appointment` (tanpa catatan klinis), `Ward`/`Bed` | Tenant-scoped + Composite FK (+ RLS jika dipilih) | ID & kode boleh di webhook/log; tanpa PII | RBAC + Org + Branch scope |
| **Kelas 2 — PII Pelanggan & Staf** | `User.email/phone`, `Customer.fullName/email/phone`, `CustomerAddress`, `CustomerContact` | TLS + enkripsi at-rest; pertimbangkan pseudonymization saat erasure | **Dilarang** di debug log mentah; minimalkan di notifikasi eksternal | Org-scoped RBAC; perubahan kepemilikan hewan wajib diaudit |
| **Kelas 3 — Data Klinis & Medis Sensitif** | `Encounter` (SOAP), `Observation`, `EncounterDiagnosis`, `MedicalAmendment`, `Prescription`, `Consent`, `Surgery`, lampiran R2 medis | Private R2 + signed URL pendek; immutable pasca-finalisasi; terkunci dari default Platform Admin | **Dilarang keras** di webhook umum, debug log, dan pesan WA/SMS; AI hanya bila ada persetujuan & kebijakan privasi (`ADR-0021`) | Izin klinis ketat + **Read-Audit & Mutation-Audit** + Customer Portal hanya jika *explicitly shared* |
| **Kelas 4 — Finansial & Pembayaran** | `Invoice`, `Payment`, `Refund`, `CashSession`, `PaymentWebhookEvent` | Immutable pasca-posting (reversal/credit); `Decimal(20,4)` | Tanpa data kartu/sensitif (PCI berada di provider) | Branch-scoped Finance RBAC + Idempotency + Audit |
| **Kelas 5 — Kredensial & Rahasia Sistem** | `User.passwordHash`, `RefreshToken` hash, `MfaFactor` secret, `IntegrationCredential` (API keys, webhook secrets) | **Argon2id** (password) / **SHA-256** (token) / **Envelope Encryption AES-256-GCM + KMS** (API secrets) | **Dilarang total** muncul di log, API response, error trace, atau webhook | Akses minimum layanan sistem; rotasi kunci terjadwal |

---

## Bagian 5 — Matriks Uji Keamanan & Isolasi Tenant Wajib (Phase 8 & 9 Gate)

Sesuai `CLAUDE.md` (*"Add cross-tenant tests for every tenant-owned module"*) dan `IMPLEMENTATION-PLAN.md` Phase 9, tidak ada modul yang boleh dinyatakan selesai tanpa lulus kategori uji otomatis berikut:

| Kategori Uji | Skenario Wajib (Minimum) | Target Fase |
|---|---|---|
| **Cross-Tenant API Isolation** | Request dari Org A mencoba `GET`/`PATCH`/`POST`/`DELETE` memakai UUID resource milik Org B (termasuk memalsukan header `X-Organization-Id`, body `organizationId`, dan query filter) → wajib ditolak (`403`/`404` tanpa bocor eksistensi). | Setiap Slice (Slice 1–7) |
| **Database Relational Tenant Integrity** | Uji integrasi DB langsung yang mencoba menyisipkan relasi lintas-org (`PetOwner`, `MembershipRole`, `MembershipBranch`, `PaymentAllocation`, `DispensingItem`, `BedAssignment`) → PostgreSQL wajib menolak dengan foreign key violation. | Phase 3 & Slice 1–7 |
| **RLS / Connection Pool Leak Test** | Jika RLS diaktifkan: uji beban paralel Org A & Org B melalui connection pool yang sama untuk memverifikasi nol kebocoran konteks antar transaksi. | Phase 7 & Slice 1 |
| **Branch Scope & Entitlement Bypass** | Staf Branch A mencoba aksi tulis di Branch B, mengakses modul yang tidak ada di `OrganizationEntitlement`, atau mengirim `X-Branch-Id` yang tidak cocok dengan `branchId` resource → wajib `403`/`404`. | Setiap Slice |
| **Auth Revocation & Session Security** | Pencabutan `Membership` (`REVOKED`/`SUSPENDED`) atau `logout` segera menolak akses; reuse refresh token membatalkan seluruh family token; proteksi CSRF aktif jika memakai cookie. | Slice 1 |
| **Clinical & Financial Immutability** | Upaya mengubah `Encounter` (termasuk `Observation`/`Diagnosis`/`Treatment`) setelah `FINALIZED` via endpoint draft atau mengubah/menghapus `StockMovement`/`AuditLog`/`Payment` → wajib ditolak di aplikasi & DB. | Slice 4, 5, 6 |
| **Webhook Security & SSRF** | Inbound payment webhook dengan signature salah, payload dimodifikasi, atau event ID duplikat → ditolak/idempoten; pendaftaran `WebhookEndpoint` ke `127.0.0.1`, `169.254.169.254`, atau IP privat → ditolak. | Slice 4 & 7 |
| **Private File Storage Security** | Akses R2 tanpa signed URL gagal (`403`); user Org B meminta signed URL `FileAsset` milik Org A → `404`; unggahan file menyamar MIME (`.exe`/`.svg` sebagai `image/png`) ditolak. | Slice 2 & 3 |
