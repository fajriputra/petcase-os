# ADR-0011: Autentikasi, Strategi Sesi/Token & Break-Glass Platform Admin

- Status: ACCEPTED
- Tanggal: 2026-12-16 (Diterima: 2026-12-16)
- Decision makers: Product Owner
- Menggantikan: Tidak ada
- Digantikan oleh: Tidak ada

## Konteks

`00-PROJECT-CONTEXT.md` §10 #1 mengidentifikasi penyedia identitas (identity provider) dan strategi sesi sebagai keputusan terbuka yang kritis, dan `01-DATA-ARCHITECTURE.md` §2.3 mewajibkan Platform Operator berhak istimewa untuk menggunakan kapabilitas yang diaudit dan berbatas waktu (time-bound) serta tidak secara otomatis mengungkap konten medis. Sementara itu, `03-API-CONTRACT.md` §7 mendefinisikan `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/refresh`, `/auth/forgot-password`, dan `/auth/reset-password`, sedangkan `schema.prisma` saat ini hanya menyimpan `User.passwordHash String?` tanpa model sesi, refresh token, MFA, atau platform-admin.

## Masalah

Tanpa arsitektur autentikasi yang eksplisit, Slice 1 tidak dapat dimulai dengan aman. Menyimpan bearer JWT di `localStorage` browser mengekspos sesi klinis dan keuangan terhadap pencurian XSS; stateless JWT berumur panjang mencegah pencabutan (revocation) segera saat seorang staf ditangguhkan atau diberhentikan; dan flag superuser ad-hoc melanggar prinsip bahwa Platform Operator tidak boleh memperoleh akses diam-diam tanpa batas ke rekam medis tenant.

## Keputusan

Mengadopsi **Inti Identitas Pihak Pertama Dalam Aplikasi (OIDC-Extensible) dengan Transpor Ganda (Web HttpOnly Cookies + API Bearer), Pemeriksaan Pencabutan Wajib, MFA Berbasis Peran, dan Break-Glass Platform Admin Berbatas Waktu**:

1. **Inti Identitas & Principal Multi-Organisasi:**
   - `User` adalah identitas login tingkat platform yang mendukung keanggotaan di banyak `Organization` melalui `Membership`. Hashing kata sandi menggunakan **Argon2id**; `UserIdentity` mendukung federasi OIDC/SSO eksternal di masa depan (Google/Microsoft/Enterprise SAML/OIDC) tanpa memutus ID pengguna.
   - Pengguna membawa klasifikasi principal eksplisit (`TENANT_STAFF`, `PORTAL_CUSTOMER`, `PLATFORM_ADMIN`—dengan isolasi namespace rute yang ketat sehingga sesi pelanggan atau staf tidak dapat melintasi permukaan akses).
2. **Transpor Sesi & Token:**
   - **Klien Web Browser (Next.js App Router):** Melakukan autentikasi menggunakan cookie `HttpOnly; Secure; SameSite=Lax` (sesi akses berumur pendek 10–15 menit + refresh token buram yang dirotasi dan disimpan dalam bentuk hash SHA-256 di `UserSession`) berpasangan dengan proteksi CSRF (double-submit token / validasi Origin) sehingga JavaScript/XSS tidak dapat membaca kredensial.
   - **Integrasi Mobile / API Eksternal di Masa Depan:** Menggunakan token berumur pendek `Authorization: Bearer` + rotasi refresh atau kunci API bercakupan (scoped API keys).
   - **Deteksi Penggunaan Ulang Refresh Token (Refresh Token Reuse Detection):** Penggunaan ulang refresh token yang sudah dirotasi segera mencabut seluruh keluarga sesi dan mencatat peringatan keamanan.
3. **Pencabutan Segera & Proteksi Penyalahgunaan:**
   - Pemeriksaan `User.isActive`, `UserSession.revokedAt`, dan `Membership.status == ACTIVE` menggunakan penyimpanan pencabutan (revocation store) Redis yang cepat (segera diinvalidasi saat logout, reset kata sandi, penangguhan/pencabutan keanggotaan, atau perubahan peran).
   - Terapkan rate limiting brute-force progresif dan penguncian (lockout) pada `/auth/login`, `/auth/forgot-password`, dan `/auth/reset-password`, dengan respons anti-enumerasi pada alur login/reset.
4. **Autentikasi Multi-Faktor (`MfaFactor`):**
   - Mendukung TOTP MFA (`MfaFactor` + kode pemulihan yang di-hash). MFA **wajib untuk `PLATFORM_ADMIN`** sejak hari pertama, serta ditegakkan secara kuat/dapat dikonfigurasi sebagai wajib bagi peran `Organization Owner/Admin`, `Veterinarian`, dan `Pharmacist` sebelum penggunaan klinis produksi.
5. **Break-Glass Platform Operator (`PlatformAdminAccessGrant`):**
   - Platform Operator diautentikasi pada endpoint `/api/v1/platform/*` yang terisolasi dengan MFA wajib dan tidak pernah memegang `Membership` tenant secara implisit.
   - Mengakses metadata operasional tenant memerlukan pembuatan `PlatformAdminAccessGrant` eksplisit, diaudit, dan **berbatas waktu** (`expiresAt`, `reason`/`ticketRef` wajib, `scope: METADATA_ONLY | CLINICAL_EMERGENCY_APPROVED`, `grantedBy`, persetujuan/notifikasi opsional dari pemilik tenant).
   - Secara default (`METADATA_ONLY`), teks klinis (`Encounter` SOAP, `MedicalAmendment`, unduhan `FileAsset` klinis) tetap **disamarkan/diblokir (redacted/blocked)**.

Status diperbarui menjadi `ACCEPTED` pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang Dipertimbangkan

- **IdP Terkelola Eksternal (Auth0 / Clerk / AWS Cognito) sejak hari pertama:** Mempercepat UI login awal dan login sosial, tetapi menimbulkan masalah skalabilitas biaya SaaS per-MAU (khususnya dengan volume tinggi pemilik hewan peliharaan di Customer Portal), ketergantungan vendor (vendor lock-in) untuk perpindahan keanggotaan/cabang multi-organisasi, serta tambahan latensi pada sinkronisasi pencabutan.
- **Keycloak yang di-host mandiri (Self-hosted):** IAM enterprise kaya fitur, tetapi menambah overhead operasional JVM yang berat untuk deployment awal yang ramping.
- **Stateless JWT berumur panjang di `localStorage`:** Sederhana untuk dikodekan, tetapi rentan terhadap pencurian token XSS dan tidak mampu mencabut akses staf yang diberhentikan secara segera.

## Konsekuensi

- **Positif:** Kontrol penuh atas perpindahan keanggotaan multi-organisasi, pencabutan instan, nol biaya IdP eksternal per-MAU, ekstensibilitas OIDC yang bersih melalui `UserIdentity`, serta privasi klinis yang kuat terhadap penyalahgunaan operator internal.
- **Trade-off:** Tim bertanggung jawab atas alur reset kata sandi, TOTP MFA, pembersihan sesi, dan pengujian keamanan endpoint autentikasi (dimitigasi dengan pustaka standar teruji untuk Argon2id/TOTP dan pengujian keamanan Fase 8–9).

## Implikasi Keamanan

- Kata sandi disimpan semata-mata sebagai hash Argon2id; refresh token, token reset, dan kode pemulihan MFA disimpan semata-mata sebagai hash kriptografis (tidak pernah plaintext); rahasia TOTP dienkripsi saat disimpan (at rest) melalui enkripsi amplop (envelope encryption).
- Seluruh kegagalan autentikasi, event MFA, reset kata sandi, dan pemberian akses break-glass platform dicatat dalam `AuditLog` yang bersifat append-only.

## Skalabilitas dan Operasional

- Verifikasi akses berumur pendek yang dipadukan dengan pencarian pencabutan Redis menjaga overhead autentikasi di bawah satu milidetik; baris `UserSession` dan `PasswordResetToken` yang kedaluwarsa dibersihkan oleh pekerjaan terjadwal BullMQ (`ADR-0010`).

## Catatan Implementasi

- Tambahkan `UserSession`, `PasswordResetToken`, `MfaFactor`, `UserIdentity`, dan `PlatformAdminAccessGrant` ke `schema.prisma` pada Fase 3; sinkronkan dokumentasi cookie/CSRF vs Bearer pada `03-API-CONTRACT.md` (Fase 4).

## Referensi

- `00-PROJECT-CONTEXT.md` (§10 #1, #2)
- `01-DATA-ARCHITECTURE.md` (§2.3)
- `03-API-CONTRACT.md` (§2, §3, §7)
- `docs/analysis/SECURITY_REVIEW.md` (`SEC-01`, `SEC-02`, `SEC-09`)
- ADR Terkait: `ADR-0002`, `ADR-0003`, `ADR-0008`, `ADR-0009`, `ADR-0019`
