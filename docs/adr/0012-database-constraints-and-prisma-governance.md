# ADR-0012: Integritas Relasional Aman-Tenant, Constraint PostgreSQL Kustom & Tata Kelola Prisma

- Status: ACCEPTED
- Tanggal: 2026-12-16 (Diterima: 2026-12-16)
- Decision makers: Product Owner
- Menggantikan: Tidak ada
- Digantikan oleh: Tidak ada

## Konteks

`02-PRISMA-SCHEMA.md` §4 mencatat bahwa invarian basis data yang kritis—composite tenant-safe foreign keys, null-safe unique constraints, partial unique indexes, PostgreSQL exclusion constraints, CHECK constraints, trigram search indexes, hak akses append-only, dan kebijakan RLS—tidak semuanya dapat diekspresikan murni dalam Prisma Schema DSL. Selain itu, `schema.prisma` v1.1.0 tidak memiliki `datasource` `url` dan tidak memiliki versi Prisma atau PostgreSQL yang dikunci (pinned).

## Masalah

Mengandalkan semata-mata sintaks skema Prisma dan validasi aplikasi menyisakan celah integritas tingkat basis data yang parah: baris `StockBalance` non-batch duplikat (`NULL != NULL`), reservasi `AppointmentResource` yang tumpang tindih, `BedAssignment` rawat inap yang ditempati ganda, tautan FK lintas-tenant, kuantitas/jumlah negatif yang tidak valid, serta kegagalan kompatibilitas antara Prisma 6 dan Prisma 7.

## Keputusan

Menstandardisasi **Node.js 24 LTS (`v24.x`)**, **PostgreSQL 16 LTS (minimum PostgreSQL 15+)**, dan **Prisma 7.x (`prisma-client` + `@prisma/adapter-pg` + `prisma.config.ts`)** dengan **Strategi Migrasi Hibrida Prisma Schema + Raw SQL Berversi**:

1. **Baseline Runtime, Basis Data & ORM yang Dikunci (Pinned):**
   - **Runtime:** Node.js **24 LTS** (`v24.x`, tervalidasi secara lokal pada `v24.11.1`).
   - **Basis Data:** PostgreSQL **16 LTS** (minimum 15+, dibutuhkan untuk dukungan standar `UNIQUE NULLS NOT DISTINCT`, `btree_gist`, dan `pg_trgm`).
   - **ORM:** Prisma **7.x** (tervalidasi dengan CLI `7.10.1`):
     - `generator client { provider = "prisma-client" output = "./generated/prisma" }` (TypeScript Query Compiler bebas Rust).
     - `datasource db { provider = "postgresql" }` — URL koneksi dikonfigurasi secara eksternal melalui `prisma.config.ts` (`defineConfig`) pada Fase 7, dan koneksi basis data saat runtime dipasok melalui `@prisma/adapter-pg` (`pg.Pool` yang kompatibel dengan transaction pooling PgBouncer & `SET LOCAL` RLS).
     - Mempertahankan `schema.prisma` kanonis yang tervalidasi pada Fase 3, dengan skema multi-file bawaan (`prisma/schema/*.prisma`) yang dikonfigurasi melalui `prisma.config.ts` pada Fase 7 tanpa menduplikasi model.
2. **Composite Tenant-Safe Foreign Keys:**
   - Setiap model induk milik tenant mendeklarasikan `@@unique([id, organizationId])`.
   - Setiap model anak milik tenant membawa `organizationId` non-null dan mereferensikan induknya melalui relasi komposit `fields: [parentId, organizationId], references: [id, organizationId]` dengan `onDelete: Restrict` (untuk tabel historis/operasional/keuangan).
   - Untuk FK opsional milik tenant yang bersifat nullable (misalnya, `ProductBatch` pada `StockMovement`, `Customer` pada `Invoice`, `Branch` pada `Warehouse`), relasi komposit Prisma tidak dapat memasangkan kolom nullable dengan `organizationId` non-null tanpa membuat keduanya nullable—oleh karena itu, Prisma mendefinisikan FK kolom tunggal sementara **migrasi raw SQL pendamping menambahkan PostgreSQL composite FK `MATCH SIMPLE`** (`FOREIGN KEY (optional_parent_id, organization_id) REFERENCES parent(id, organization_id)`), yang mengizinkan `optional_parent_id IS NULL` sembari secara ketat menegakkan kecocokan `organization_id` kapan pun `optional_parent_id IS NOT NULL`!
3. **Migrasi Pendamping Raw SQL Wajib (Dilacak dalam Prisma Migrations):**
   Setiap fitur basis data di luar Prisma DSL di-commit di dalam migrasi SQL Prisma yang berurutan dan didokumentasikan secara eksplisit dalam `02-PRISMA-SCHEMA.md`:
   - **Ekstensi:** `btree_gist`, `pg_trgm`, `pgcrypto` (jika diperlukan).
   - **Null-Safe Unique Indexes (`UNIQUE NULLS NOT DISTINCT`):** `stock_balances(organization_id, warehouse_id, product_variant_id, batch_id)`, `diagnosis_catalog(organization_id, code_system, code)`, `membership_roles(organization_id, membership_id, role_id, branch_id)`.
   - **Partial Unique Indexes:** `bed_assignments(bed_id) WHERE released_at IS NULL` aktif, `bed_assignments(admission_id) WHERE released_at IS NULL` aktif, `boarding_stays(boarding_facility_room_id) WHERE checked_out_at IS NULL` aktif, `pet_owners(organization_id, pet_id) WHERE is_primary = true AND valid_until IS NULL` primer aktif, `payments(provider, provider_ref) WHERE provider_ref IS NOT NULL`, `pets(organization_id, microchip_no) WHERE microchip_no IS NOT NULL AND deleted_at IS NULL`, `product_variants(organization_id, barcode) WHERE barcode IS NOT NULL AND deleted_at IS NULL`, dan anti-double-billing `invoice_lines(organization_id, source_type, source_id) WHERE source_id IS NOT NULL AND is_active_claim = true`.
   - **Exclusion Constraints:** pencegahan tumpang tindih rentang waktu `appointment_resources` (`EXCLUDE USING gist`).
   - **CHECK Constraints:** `ends_at > starts_at`, `quantity > 0`, `amount > 0`, `quantity_delta <> 0`, `quantity_dispensed <= quantity_prescribed`, `quantity_reserved >= 0`, `grand_total >= 0`.
   - **Indeks Pencarian:** indeks GIN `pg_trgm` pada `customers(full_name)`, `pets(name)`, `products(name)`.
   - **Immutability & RLS:** `REVOKE UPDATE, DELETE` pada `audit_logs`, `medical_access_logs`, `stock_movements`, `medical_amendments` untuk `app_user`, ditambah kebijakan `ENABLE/FORCE ROW LEVEL SECURITY` (`ADR-0002`).
4. **Konvensi Penamaan, Konkurensi Optimistik & Stempel Waktu (Timestamp):**
   - **Standar Penamaan:** Model Prisma menggunakan `PascalCase` (tunggal, misalnya `InvoiceLine`); field Prisma menggunakan `camelCase` (misalnya `organizationId`, `createdAt`); nama tabel PostgreSQL (`@@map`) dan nama kolom PostgreSQL (`@map`) secara ketat menggunakan **`snake_case`** (misalnya `invoice_lines.organization_id`, `invoice_lines.created_at`) — 0 identifier tabel atau kolom camelCase dalam DDL PostgreSQL.
   - Agregat kolaboratif ber-state (`Encounter`, `Appointment`, `Prescription`, `Admission`, `Invoice`, `PurchaseOrder`, `StockCount`, `StockTransfer`, `Sale`, `CashSession`, `Dispensing`, `Surgery`, `GroomingBooking`, `BoardingReservation`) menyertakan `version Int @default(1)`.
   - Tabel yang dapat dimutasi menyertakan `createdAt` + `updatedAt` (dan `deletedAt DateTime?` apabila soft-delete berlaku); tabel append-only menyertakan `createdAt`/`occurredAt` saja (tidak pernah `updatedAt`).
5. **Kebijakan Migrasi Zero-Downtime:** Perubahan skema produksi mengikuti pola expand-and-contract (perubahan aditif terlebih dahulu, `CREATE INDEX CONCURRENTLY` bila diperlukan, skrip rollback teruji, replay DB bersih di CI, tidak pernah mengedit migrasi yang sudah diterapkan).

Status diperbarui menjadi `ACCEPTED` pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang Dipertimbangkan

- **Prisma DSL murni tanpa migrasi raw SQL:** Perkakas lebih sederhana, tetapi gagal mencegah saldo stok duplikat `NULL`, pemesanan tumpang tindih, tempat tidur rawat inap terisi ganda, nilai negatif, dan penegakan RLS.
- **Tetap pada Prisma 6 (`prisma-client-js`) + Node 22 LTS:** Menghindari migrasi driver-adapter Prisma 7 (`@prisma/adapter-pg` & `prisma.config.ts`), tetapi memerlukan upgrade *breaking* di kemudian hari; mengadopsi Node 24 LTS + Prisma 7.x sejak greenfield menghindari churn migrasi di masa depan dan menghilangkan overhead biner Rust query engine.
- **Raw SQL / Drizzle / Knex sebagai pengganti Prisma:** Kontrol SQL lebih langsung, tetapi menyimpang dari baseline Prisma yang telah ditetapkan dalam `00-PROJECT-CONTEXT.md` dan `02-PRISMA-SCHEMA.md`.

## Konsekuensi

- **Positif:** Basis data menegakkan invarian kritis terkait tenant, konkurensi, klinis, inventaris, dan keuangan secara independen dari bug aplikasi; `MATCH SIMPLE` menyelesaikan composite tenant FK nullable PostgreSQL secara bersih.
- **Trade-off:** Setiap migrasi harus ditinjau sebagai SQL (`prisma migrate dev --create-only` sebelum diterapkan) dan diuji terhadap instans PostgreSQL 15+/16 bersih di CI; Prisma `db push` dilarang untuk staging/produksi.

## Implikasi Keamanan

- Composite tenant FK `MATCH SIMPLE` menjamin bahwa bahkan referensi opsional yang nullable (`customerId`, `batchId`, `branchId`, `appointmentId`) tidak akan pernah dapat menunjuk ke rekaman organisasi lain ketika terisi.
- Pemisahan peran DB eksplisit (`migrator` vs `app_user NOBYPASSRLS`) mencegah kompromi aplikasi mengubah skema, kebijakan RLS, atau log append-only.

## Skalabilitas dan Operasional

- Indeks GIN `pg_trgm` menjaga pencarian nama/produk bercakupan tenant tetap cepat tanpa memperkenalkan Elasticsearch terlalu dini; tabel append-only bervolume tinggi (`audit_logs`, `medical_access_logs`, `stock_movements`) disusun untuk partisi deklaratif PostgreSQL di masa depan.

## Catatan Implementasi

- Validasi `schema.prisma` dengan `prisma@7 validate` di bawah Node.js 24 LTS pada Fase 3 sebelum migrasi apa pun dihasilkan.
- Konfigurasikan `prisma.config.ts` dan `@prisma/adapter-pg` (meneruskan `pg.Pool` ke `PrismaClient` dengan pengaturan build NestJS yang kompatibel TypeScript/ESM secara eksplisit) pada Fase 7.
- Pertahankan katalog lengkap migrasi pendamping raw SQL yang diperlukan dalam `02-PRISMA-SCHEMA.md` dan `docs/analysis/DATABASE-REVIEW.md`.

## Referensi

- `01-DATA-ARCHITECTURE.md` (§7–10)
- `02-PRISMA-SCHEMA.md`
- `schema.prisma`
- `docs/analysis/ARCHITECTURE_GAP_ANALYSIS.md` (Bagian 2)
- ADR Terkait: `ADR-0002`, `ADR-0004`, `ADR-0005`, `ADR-0006`, `ADR-0013`
