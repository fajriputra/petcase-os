# ADR-0002: Strategi Isolasi Multi-Tenant

- Status: ACCEPTED
- Date: 2026-11-23 (Direvisi & Diterima: 2026-12-16)
- Decision makers: Product Owner
- Supersedes: None
- Superseded by: None

## Konteks

PetCare OS melayani berbagai petshop independen, praktik dokter hewan, klinik, dan rumah sakit hewan di satu platform SaaS bersama. Setiap pelanggan `Organization` memiliki PII pelanggan yang rahasia, rekam medis veteriner, buku besar inventaris, dan transaksi keuangan yang tidak boleh pernah bocor lintas tenant.

## Masalah

Filter `WHERE organization_id = ?` di lapisan aplikasi saja bersifat rapuh: satu predikat yang terlewat, kueri SQL mentah (`$queryRaw`), referensi foreign-key ke UUID milik tenant lain, kunci cache bersama, atau connection pool basis data yang salah dikonfigurasi dapat mengekspos atau merusak rekam medis dan catatan keuangan lintas tenant. Kita memerlukan isolasi tenant berlapis-lapis yang tetap layak secara ekonomis bagi petshop kecil sekaligus memenuhi ekspektasi keamanan rumah sakit tingkat enterprise.

## Keputusan

Mengadopsi **Basis Data & Skema PostgreSQL Bersama dengan Isolasi Multi-Tenant Pertahanan Berlapis (Defense-in-Depth)**:

1. **Kolom `organizationId` Wajib pada Seluruh Tabel Milik Tenant:** Setiap entitas milik tenant—termasuk seluruh tabel anak/penghubung (`RolePermission`, `MembershipRole`, `CustomerContact`, `PrescriptionItem`, `DispensingItem`, `PurchaseOrderLine`, `Room`, `Bed`, `BedAssignment`, `PatientMonitoring`, `Handover`, `InvoiceLine`, `PaymentAllocation`, dll.)—memiliki kolom `organizationId` yang tidak boleh null (non-null).
2. **Composite Tenant-Safe Foreign Keys:** Setiap tabel induk milik tenant yang direferensikan oleh tabel anak milik tenant mendeklarasikan `@@unique([id, organizationId])`, dan tabel anak menegakkan composite foreign keys `(parentId, organizationId) -> parent(id, organizationId)` (`ADR-0012`), sehingga tautan relasional lintas tenant mustahil terjadi di level PostgreSQL.
3. **PostgreSQL Row-Level Security (RLS) Diaktifkan sejak Fondasi (Phase 7):**
   - Lalu lintas aplikasi terhubung melalui role PostgreSQL non-superuser dengan `NOBYPASSRLS`; seluruh tabel milik tenant menggunakan `ENABLE ROW LEVEL SECURITY` dan `FORCE ROW LEVEL SECURITY`.
   - Setiap unit kerja bercakupan tenant dieksekusi di dalam transaksi yang memanggil `SELECT set_config('app.current_organization_id', $orgId, true)` (`SET LOCAL`, bercakupan transaksi—jangan pernah `SET` tingkat sesi), sehingga menjamin keamanan penuh di bawah transaction pooling PgBouncer.
   - Ketiadaan `app.current_organization_id` bersifat fail closed (mengembalikan nol baris / menolak penulisan).
   - Tabel referensi global platform (`users`, `permissions`, `species`, `breeds`, `diagnosis_catalog` global, `plans`) dan `audit_logs` hibrida (`organization_id IS NULL` untuk event platform) memiliki kebijakan yang didokumentasikan secara eksplisit.
   - Role berhak istimewa terpisah ada secara ketat hanya untuk migrasi skema (`migrator`) dan operasi Platform Admin yang diaudit serta dibatasi waktu (`ADR-0011`).
4. **Konteks Tenant yang Diturunkan dari Server:** Identitas tenant selalu diturunkan dari autentikasi server yang terverifikasi dan `Membership` yang aktif (`ADR-0008`, `ADR-0011`); nilai `organizationId` pada request body ditolak/diabaikan.
5. **Isolasi Tenant Non-SQL:** Menegakkan awalan kunci wajib `org:{organizationId}:...` di Redis, awalan `{organizationId}/{assetId}` di penyimpanan objek (`ADR-0007`), propagasi dan verifikasi ulang konteks tenant secara wajib di worker BullMQ (`ADR-0010`), serta respons anti-enumerasi `404 RESOURCE_NOT_FOUND` untuk ID di luar tenant.

Status diperbarui menjadi `ACCEPTED` pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang dipertimbangkan

- **Skema bersama dengan Composite FK + Prisma Extension saja (menunda RLS):** Pengaturan awal Phase 7 lebih sederhana, tetapi membiarkan kueri SQL mentah dan pembacaan tanpa cakupan yang tidak disengaja tidak terlindungi di lapisan mesin basis data, serta memasang ulang RLS pada 100+ tabel pasca-produksi membawa risiko migrasi yang tinggi.
- **Schema-per-tenant:** Pemisahan tabel fisik yang lebih kuat, tetapi migrasi Prisma lintas ratusan atau ribuan skema menjadi rapuh secara operasional dan boros memori di PostgreSQL.
- **Database-per-tenant:** Isolasi maksimum (layak sebagai tingkat Dedicated Enterprise di masa depan melalui ADR selanjutnya), tetapi terlalu mahal dan berat secara operasional bagi petshop dan klinik kecil.

## Konsekuensi

- **Positif:** Tiga penghalang isolasi independen (guard/repositori backend + composite tenant FK + PostgreSQL RLS); mengeliminasi seluruh kelas kebocoran lintas tenant yang tidak disengaja; siap audit tingkat enterprise.
- **Trade-off:** Menambah ketelitian engineering di awal pada Phase 7 (mengelola role DB `migrator` vs `app_user`, pembungkus transaksi `withTenantContext()` untuk permintaan HTTP dan worker BullMQ, serta penanganan cermat terhadap pencarian auth/login sebelum pemilihan organisasi); menambah 16 byte (`UUID`) per baris pada tabel anak.

## Implikasi keamanan

- **Pencegahan Kebocoran Pool Kritis:** `SET` tingkat sesi dilarang keras; hanya `set_config(..., true)` / `SET LOCAL` lokal transaksi yang diizinkan agar koneksi yang di-pool tidak pernah membawa konteks tenant basi lintas permintaan.
- Referensi polimorfik (`InvoiceLine.sourceId`, `StockMovement.referenceId`) tidak dapat menggunakan DB FKs dan harus memvalidasi kepemilikan tenant di domain services sebelum persistensi.
- Pengujian integrasi lintas tenant dan pengujian kebocoran RLS pada connection-pool secara paralel adalah gerbang rilis wajib untuk setiap modul milik tenant (`CLAUDE.md`).

## Skalabilitas dan operasional

- Seluruh indeks tabel tenant diawali dengan `organizationId` untuk mendukung pemangkasan B-tree yang efisien dan partisi tabel di masa depan (`audit_logs`, `medical_access_logs`, `stock_movements`).
- PgBouncer berjalan dalam mode pooling `transaction` yang kompatibel dengan `SET LOCAL`.

## Catatan implementasi

- Sinkronkan `schema.prisma` (`organizationId` pada seluruh tabel anak + composite tenant FKs) dan migrasi kebijakan SQL RLS mentah di Phase 3 (`ADR-0012`).
- Implementasikan `withTenantContext()` dan `withSystemAuthContext()` (bercakupan sempit untuk pencarian login/keanggotaan) di Phase 7 sebelum Slice 1.

## Referensi

- `01-DATA-ARCHITECTURE.md`
- `02-PRISMA-SCHEMA.md`
- `CLAUDE.md`
- `docs/analysis/SECURITY_REVIEW.md` (`SEC-06`, `SEC-07`, `SEC-08`)
- ADR terkait: `ADR-0001`, `ADR-0003`, `ADR-0007`, `ADR-0008`, `ADR-0010`, `ADR-0011`, `ADR-0012`
