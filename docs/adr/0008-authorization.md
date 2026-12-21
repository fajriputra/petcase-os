# ADR-0008: RBAC dan Otorisasi Berbasis Cakupan (Scoped Authorization)

- Status: ACCEPTED
- Tanggal: 2026-11-23 (Direvisi & Diterima: 2026-12-16)
- Decision makers: Product Owner
- Menggantikan: Tidak ada
- Digantikan oleh: Tidak ada

## Konteks

PetCare OS melayani beragam peran staf (Organization Owner, Branch Manager, Veterinarian, Veterinary Nurse, Pharmacist, Cashier, Receptionist, Inventory Manager, Groomer) di seluruh organisasi cabang tunggal maupun multi-cabang, bersama pengguna eksternal Customer Portal dan internal Platform Operator.

## Masalah

Pemeriksaan berbasis peran (role-only) yang kasar gagal untuk grup multi-cabang (di mana satu pengguna dapat memegang peran berbeda di berbagai cabang), tidak dapat menegakkan entitlement modul langganan SaaS, berisiko menimbulkan eskalasi hak akses (privilege escalation) jika admin lokal mengubah peran sistem, serta berisiko membocorkan keberadaan sumber daya lintas-tenant apabila respons `403` vs `404` tidak konsisten.

## Keputusan

Mengadopsi **Scoped RBAC dengan Penetapan Peran Opsional Berbasis Cabang dan Pipeline Guard Backend 8-Tahap Global Default-Deny**:

1. **Pipeline 8-Tahap Global Default-Deny:** Setiap rute API dilindungi secara default kecuali dianotasi secara eksplisit dengan `@PublicEndpoint()`. Permintaan dieksekusi secara ketat sesuai urutan dan menerapkan *fail closed* pada gerbang pertama yang gagal:
   1. **Pemeriksaan Autentikasi & Pencabutan (Authentication & Revocation Check)** (`ADR-0011`);
   2. **Pemeriksaan Pengguna Aktif & Tipe Principal (Active User & Principal Type Check)** (`TENANT_STAFF` vs `PORTAL_CUSTOMER` vs `PLATFORM_ADMIN` — permukaan akses tidak pernah bercampur);
   3. **Pemeriksaan Keanggotaan Organisasi (Organization Membership Check)** (`X-Organization-Id` divalidasi terhadap `Membership` aktif & `Organization.status == ACTIVE`);
   4. **Pemeriksaan Entitlement Modul (Module Entitlement Check)** (`OrganizationEntitlement` & kebijakan masa berakhir langganan, `ADR-0014`);
   5. **Pemeriksaan Cakupan Cabang (Branch Scope Check)** (`X-Branch-Id` / target `branchId` divalidasi terhadap `Membership.branchScopeMode` & `MembershipBranch` — hak akses kosong menerapkan *fail closed*, `ADR-0003`);
   6. **Pemeriksaan Izin RBAC (RBAC Permission Check)** (izin efektif untuk organisasi aktif + cabang aktif);
   7. **Kebijakan Sumber Daya Domain & Siklus Hidup (Domain Resource & Lifecycle Policy)** (sumber daya milik organisasi/cabang aktif, aturan immutability/status, optimistic lock `version`);
   8. **Pertahanan Berlapis Basis Data (Database Defense-in-Depth)** (Composite Tenant FK + PostgreSQL RLS `SET LOCAL`, `ADR-0002`).
2. **Penetapan Peran Berbasis Cabang (`MembershipRole`):** `MembershipRole` mencakup `organizationId` dan `branchId String?` opsional (`NULL` = peran berlaku di seluruh organisasi pada cabang-cabang yang diizinkan; non-null = peran berlaku secara khusus di dalam cabang tersebut). Hal ini mendukung staf enterprise yang memegang peran berbeda per cabang (misalnya, Branch Manager di Cabang A, Visiting Veterinarian di Cabang B).
3. **Anti-Privilege-Escalation & Perlindungan Peran Pemilik:**
   - Peran sistem **`ORG_OWNER`** (`Role.isSystem = true` dan `code = 'ORG_OWNER'`) bersifat immutable (tidak dapat diubah) agar pemilik bisnis tidak pernah kehilangan akses administratif.
   - 8 templat peran bawaan lainnya (`BRANCH_MANAGER`, `VETERINARIAN`, `VET_TECH`, `PHARMACIST`, `RECEPTIONIST`, `CASHIER`, `GROOMER`, `INVENTORY_MANAGER`) disalin terpisah per organisasi (`organization_id`, dilindungi `FORCE RLS`) sehingga dapat disesuaikan langsung oleh Pemilik/Admin organisasi tersebut tanpa memengaruhi organisasi lain.
   - Tidak ada pengguna yang boleh menetapkan peran atau himpunan izin yang melebihi izin efektif miliknya sendiri pada cakupan target.

*(Amandemen poin 3 disetujui oleh Product Owner pada 2026-12-21 untuk fleksibilitas operasional UMKM/klinik per tenant.)*
4. **Anti-Enumerasi & Audit Akses Ditolak:**
   - Pencarian yang menargetkan ID yang tidak ada di dalam organisasi aktif pemanggil mengembalikan `404 RESOURCE_NOT_FOUND` (tidak pernah mengungkap keberadaan sumber daya lintas-tenant) sembari menuliskan rekaman internal `AuditLog (outcome: DENIED)`.
   - Penyembunyian navigasi UI semata-mata untuk kenyamanan, tidak pernah menjadi batas otorisasi.

Status diperbarui menjadi `ACCEPTED` pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang Dipertimbangkan

- **Peran tingkat organisasi saja (`MembershipRole` tanpa `branchId`):** Skema sedikit lebih sederhana, tetapi memaksa grup multi-cabang membuat akun pengguna duplikat ketika seorang staf memiliki tanggung jawab berbeda di berbagai cabang.
- **Mesin Kebijakan Eksternal (OPA / SpiceDB / Zanzibar ReBAC):** Sangat ekspresif, tetapi memperkenalkan infrastruktur terpisah, lompatan jaringan (network hops), dan kompleksitas operasional sinkronisasi state yang tidak sebanding dengan kebutuhan awal.

## Konsekuensi

- **Positif:** Keamanan *fail-closed* yang seragam di seluruh endpoint; mendukung kesederhanaan cabang tunggal dan fleksibilitas peran enterprise multi-cabang; menegakkan entitlement SaaS secara langsung pada batas backend.
- **Trade-off:** `MembershipRole` memerlukan keunikan yang aman terhadap nilai null (null-safe uniqueness) `(organizationId, membershipId, roleId, branchId)` (`ADR-0012`); entri cache otorisasi (`org:{orgId}:authz:member:{membershipId}`) harus segera diinvalidasi saat terjadi perubahan peran, hak akses cabang, keanggotaan, atau entitlement.

## Implikasi Keamanan

- Invalidasi segera terhadap izin yang di-cache dan pemeriksaan sesi aktif memastikan staf yang ditangguhkan/dicabut segera kehilangan akses (`ADR-0011`).
- Customer Portal (`PORTAL_CUSTOMER`) dan Platform Operator (`PLATFORM_ADMIN`) diisolasi ke dalam kelas principal dan namespace rute yang terpisah (`ADR-0011`, `ADR-0019`).

## Skalabilitas dan Operasional

- Snapshot izin Redis ber-TTL pendek dengan kunci `org:{orgId}:authz:...` disertai pub/sub eksplisit atau invalidasi langsung menghindari join RBAC multi-tabel yang berulang pada setiap permintaan API.

## Catatan Implementasi

- Lakukan seeding kode `Permission` kanonis dan templat `Role.isSystem` per `BusinessType` pada Slice 1.
- Wajibkan pengujian otomatis lintas-tenant, lintas-cabang, bypass entitlement, dan eskalasi hak akses (privilege-escalation) untuk setiap modul.

## Referensi

- `01-DATA-ARCHITECTURE.md`
- `03-API-CONTRACT.md`
- `CLAUDE.md`
- `docs/analysis/SECURITY_REVIEW.md` (`SEC-03`, `SEC-04`, `SEC-05`)
- ADR Terkait: `ADR-0002`, `ADR-0003`, `ADR-0009`, `ADR-0011`, `ADR-0012`, `ADR-0014`, `ADR-0019`
