# PetCare OS — Matriks Dependensi & Jalur Kritis (Fase 6)

- **Tujuan:** Memetakan seluruh ketergantungan antar-Epic, urutan migrasi database (`M00`–`M08`), ketergantungan lintas modul backend, serta ketergantungan integrasi eksternal dan gerbang ahli agar tim engineering dapat bekerja paralel tanpa saling memblokir.

---

## 1. Diagram Jalur Kritis (*Critical Path*) Antar-Epic

```mermaid
flowchart TD
  EP01["EP-01: Fondasi Repo, Prisma 7, RLS & Guard 8-Tahap (M0)"]
  EP02["EP-02: Auth, Onboarding, Cabang/Jam Ops, RBAC & Langganan (M1)"]
  EP03["EP-03: Object Storage Privat, Outbox/BullMQ & Katalog Master (M1)"]
  GATE["GERBANG WAJIB: Uji Isolasi Lintas-Tenant & Multi-Tab (Akhir M1)"]
  EP04["EP-04: Pelanggan & Pasien 360 (M2)"]
  EP05["EP-05: Penjadwalan Anti-Bentrok & Antrean (M2)"]
  EP06["EP-06: Klinis Veteriner, SOAP, Finalisasi & Amandemen (M3)"]
  EP07["EP-07: Inventaris Buku Besar, Blind Opname & Pengadaan (M4)"]
  EP08["EP-08: Farmasi FEFO, MAR & Obat Terkendali (M4)"]
  EP09["EP-09: POS, Sesi Kas, Keuangan, QRIS & Webhook (M5)"]
  EP10["EP-10: Promo/Voucher & Loyalitas Poin (M5)"]
  EP11["EP-11: Grooming & Boarding Komersial (M6)"]
  EP12["EP-12: Rawat Inap, IGD & Bedah 8-Langkah (M6)"]
  EP13["EP-13: Tata Kelola, Audit, WA Gateway, Webhook, Dasbor & Fase 9 (M7)"]
  EP14["EP-14: Fase 2 B2C Direktori Lokasi, Klinik Darurat, Ecommerce/Kurir & Portal"]
  EP15["EP-15: Fase 2 BI/Excel, Lab Dasar & Reservasi Stok"]
  EP16["EP-16: Fase 3 Enterprise Full GL, Bank Darah/ICU, DICOM, AI & Mobile"]

  EP01 --> EP02
  EP01 --> EP03
  EP02 --> EP03
  EP02 --> GATE
  EP03 --> GATE

  GATE --> EP04
  GATE --> EP07
  EP04 --> EP05
  EP05 --> EP06
  EP06 --> EP08
  EP07 --> EP08

  EP06 --> EP09
  EP07 --> EP09
  EP08 --> EP09
  EP09 --> EP10

  EP05 --> EP11
  EP09 --> EP11
  EP06 --> EP12
  EP07 --> EP12
  EP08 --> EP12

  EP09 --> EP13
  EP10 --> EP13
  EP11 --> EP13
  EP12 --> EP13

  EP13 --> EP14
  EP13 --> EP15
  EP14 --> EP16
  EP15 --> EP16
```

---

## 2. Matriks Dependensi Antar-Epic & Peluang Eksekusi Paralel

| Epic | Bergantung Pada (Hulu Wajib) | Membuka (Hilir) | Dapat Dikerjakan Paralel Dengan |
|---|---|---|---|
| `EP-01` (`M0`) | — | `EP-02`, `EP-03` | — *(Jalur Kritis Utama)* |
| `EP-02` (`M1`) | `EP-01` | `EP-03`, `EP-04`–`EP-13` | `TT-WK-01` (infrastruktur worker di `EP-03`) |
| `EP-03` (`M1`) | `EP-01`, `EP-02` | `EP-04`–`EP-13` | `EP-02` (`FT-08`–`FT-11`) |
| `EP-04` (`M2`) | `EP-02`, `EP-03`, Gerbang M1 | `EP-05`, `EP-06`, `EP-10`, `EP-11` | `EP-07` (`FT-24`–`FT-27` Inventaris/Pengadaan!) |
| `EP-05` (`M2`) | `EP-03`, `EP-04` | `EP-06`, `EP-11` | `EP-07` (Inventaris/Pengadaan) |
| `EP-06` (`M3`) | `EP-03`, `EP-04`, `EP-05` | `EP-08`, `EP-09`, `EP-12` | `EP-07` (Inventaris/Pengadaan) |
| `EP-07` (`M4`) | `EP-02`, `EP-03`, Gerbang M1 | `EP-08`, `EP-09`, `EP-12` | `EP-04`, `EP-05`, `EP-06` *(jalur paralel terbaik bagi Tim Backend #2!)* |
| `EP-08` (`M4`) | `EP-06`, `EP-07` | `EP-09`, `EP-12` | `EP-11` (`FT-39` Grooming dasar) |
| `EP-09` (`M5`) | `EP-02`, `EP-03`, `EP-06`, `EP-07`, `EP-08` | `EP-10`, `EP-11`, `EP-13` | `EP-12` (`FT-41`–`FT-42` Rawat Inap) |
| `EP-10` (`M5`) | `EP-04`, `EP-09` | `EP-13` | `EP-11`, `EP-12` |
| `EP-11` (`M6`) | `EP-03`, `EP-04`, `EP-05`, `EP-09` | `EP-13` | `EP-12` (Rawat Inap & Bedah) |
| `EP-12` (`M6`) | `EP-06`, `EP-07`, `EP-08` | `EP-13` | `EP-11` (Grooming & Boarding), `EP-10` |
| `EP-13` (`M7`) | `EP-02`–`EP-12` | Rilis Produksi MVP + `EP-14`/`EP-15` | Uji QA Fase 9 berjalan inkremental sejak `M1` |
| `EP-14` (`Wave 2`) | `EP-13`, `ADR-0019` (`ACCEPTED`) | `EP-16` | `EP-15` |
| `EP-15` (`Wave 2`) | `EP-13`, `ADR-0016`/`0018` (`ACCEPTED`) | `EP-16` | `EP-14` |
| `EP-16` (`Wave 3`) | `EP-14`, `EP-15`, `ADR-0021` (`ACCEPTED`) | — | Sub-modul Enterprise dapat dirilis terpisah |

---

## 3. Matriks Dependensi Migrasi Database (`M00`–`M08` di `M0`)

Sesuai `02-PRISMA-SCHEMA.md` §3, urutan migrasi PostgreSQL **wajib dieksekusi ketat secara berurutan**:
1. `M00_extensions` (`btree_gist`, `pg_trgm`) → **Prasyarat mutlak** bagi `M04` & `M06`.
2. `M01_prisma_schema` (161 tabel, 59 enum, 167 composite tenant FK Prisma) → **Prasyarat** bagi `M02`–`M08`.
3. `M02_nullable_tenant_fks` (composite FK `MATCH SIMPLE` untuk kolom opsional, termasuk `branch_id`/`credential_id` pada `tenant_whatsapp_channels`, `promo_vouchers`, `loyalty_point_ledgers`, `proof_file_asset_id` pada `payments`, `static_qris_file_asset_id` pada `branches`) → Bergantung pada `M01`.
4. `M03_unique_and_partial_indexes` (`UNIQUE NULLS NOT DISTINCT` & partial unique indexes termasuk `invoice_lines.is_active_claim`, `bed_assignments`, `boarding_stays`, `pet_owners`, `outbox_events`) → Bergantung pada `M01`.
5. `M04_exclusion_constraints` (`excl_appointment_resources_no_overlap`) → Bergantung pada `M00` + `M01`.
6. `M05_check_constraints` (aturan rentang waktu, `day_of_week BETWEEN 0 AND 6`, nominal/kuantitas non-negatif) → Bergantung pada `M01`.
7. `M06_trigram_search_indexes` (`pg_trgm` GIN pada `customers.full_name`, `pets.name`, `products.name`) → Bergantung pada `M00` + `M01`.
8. `M07_roles_append_only_rls` (`petcare_app NOBYPASSRLS`, `REVOKE UPDATE, DELETE` pada seluruh tabel append-only termasuk `loyalty_point_ledgers`, serta `ENABLE/FORCE ROW LEVEL SECURITY` pada 148 tabel tenant/hybrid) → Bergantung pada `M01`–`M06`.
9. `M08_reference_seed` (CountryConfiguration `ID`, Currency `IDR`/`USD`/`SGD`, Species/Breed dasar, 91 `Permission` kanonis, Plan & `PlanEntitlement` bawaan termasuk 14 kode fitur) → Bergantung pada `M01`–`M07`.

---

## 4. Matriks Dependensi Kontrak Antar-Modul Backend (Larangan Coupling `ADR-0001`)

| Modul Pemanggil | Modul Tujuan | Metode Facade Publik Resmi (Dilarang Akses Prisma Langsung) |
|---|---|---|
| `Pharmacy`, `Retail/POS`, `Procurement`, `Surgery`, `Hospital` | `Inventory` | `InventoryService.postMovements(tx, organizationId, branchId, lines[])` |
| `Clinical`, `Pharmacy`, `Hospital`, `Surgery`, `Grooming`, `Boarding`, `Retail/POS`, `Finance` | `FileStorage` | `FileStorageService.lockFilesForRecord(tx, orgId, resourceType, resourceId)` & `assertFileReadyAndOwned(...)` |
| `Retail/POS`, `Finance`, `Customer`, `Clinical` | `PlatformCore` | `DocumentSequenceService.nextNumber(tx, orgId, branchId, seqType)` & `AuditLogService.append(tx, ...)` |
| Seluruh 15 Modul | `Outbox` | `OutboxService.enqueue(tx, organizationId, branchId, eventType, payload)` |
| `Retail/POS`, `Finance` | `PromoLoyalty` | `PromoVoucherService.validateAndRedeem(tx, ...)` & `LoyaltyService.recordPoints(tx, ...)` |
| `Scheduling`, `Grooming` | `PlatformCore (Branch)` | `BranchScheduleService.assertWithinOperatingHours(orgId, branchId, startsAt, endsAt)` |

---

## 5. Matriks Gerbang Persetujuan Eksternal & ADR Lanjutan

| Gerbang / Keputusan | Memblokir Milestone / Gelombang | Pemilik Keputusan |
|---|---|---|
| Persetujuan Backlog Fase 6 & Lanjut ke Fondasi Repo Fase 7 | `M0` (Fase 7) | Product Owner |
| Keputusan Penyedia Payment Gateway Produksi (`OQ-11`: Midtrans vs Xendit) | Rilis Komersial `M5` *(sandbox/mock berjalan tanpa blokir)* | Product Owner + Finance |
| Tinjauan Dokter Hewan & Apoteker (`ADR-0005`, `OQ-15`–`OQ-23`) | Peluncuran Klinis/Pasien Nyata (`M7` / Fase 9) | Dokter Hewan & Apoteker Berlisensi |
| Tinjauan Pajak/Faktur Indonesia (`ADR-0006`, `OQ-24`) | Peluncuran Penagihan Komersial (`M7` / Fase 9) | Konsultan Pajak Indonesia |
| Tinjauan Hukum Residensi Data & Retensi UU PDP (`ADR-0007`, `ADR-0014`, `OQ-25`) | Pemilihan R2 vs S3 Jakarta & Rilis Produksi (`M7` / Fase 9) | Konsultan Hukum / Legal |
| Penyusunan & Persetujuan Kandidat `ADR-0016`, `0018`, `0019`, `0021` | `Wave 2` (`EP-14`, `EP-15`) & `Wave 3` (`EP-16`) | Staff Architect + Product Owner |
