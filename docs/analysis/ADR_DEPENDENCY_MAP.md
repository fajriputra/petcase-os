# PetCare OS — ADR Dependency Map, Conflict Register & Approval Waves (Phase 2)

- **Fase:** Phase 2 — ADR Review & Approval Preparation (Non-Implementation)
- **Basis Acuan:** `docs/adr/0001`–`0010` (`PROPOSED`), `docs/analysis/ADR_REVIEW.md`, `docs/analysis/PROPOSED_ADRS.md`, `docs/analysis/DOMAIN_MAP.md`, `docs/analysis/ARCHITECTURE_REVIEW.md`, `docs/analysis/SECURITY_REVIEW.md`, `docs/analysis/OPEN_QUESTIONS.md`, dan `IMPLEMENTATION-PLAN.md`.
- **Status Tata Kelola:** Seluruh 10 ADR di `docs/adr/` tetap berstatus **`PROPOSED`**. Kandidat `ADR-0011` s.d. `ADR-0021` masih berstatus **`CANDIDATE`** (belum didraf ke `docs/adr/`).

---

## 1. Visualisasi Grafik Ketergantungan & Ketegangan Antar-ADR

Panah padat (`-->`) menandakan **ketergantungan arsitektural langsung** (*upstream → downstream*: keputusan upstream memengaruhi desain downstream). Panah putus-putus (`-.->`) menandakan **ketegangan/konflik lintas-ADR** yang wajib disinkronkan sebelum persetujuan.

```mermaid
flowchart TB
    subgraph W1["Gelombang 1 — Fondasi Sistem, Tenancy & Database (Blocker Phase 3)"]
        A01["ADR-0001\nModular Monolith\n(PROPOSED / REVISE)"]
        A02["ADR-0002\nMulti-Tenant Isolation\n(PROPOSED / REVISE)"]
        A03["ADR-0003\nOrg & Branch Model\n(PROPOSED / REVISE)"]
        A12["ADR-0012*\nDB Constraints & Prisma\n(CANDIDATE / BLOCKER)"]
    end

    subgraph W2["Gelombang 2 — Identitas, Otorisasi, API, Reliabilitas & Storage (Blocker Slice 1 & 4)"]
        A11["ADR-0011*\nAuth, Session & Platform Admin\n(CANDIDATE / BLOCKER)"]
        A14["ADR-0014*\nSaaS Entitlements\n(CANDIDATE / BLOCKER)"]
        A08["ADR-0008\nRBAC & Scoped AuthZ\n(PROPOSED / REVISE)"]
        A09["ADR-0009\nREST API Architecture\n(PROPOSED / REVISE)"]
        A10["ADR-0010\nBackground Jobs & Events\n(PROPOSED / REVISE)"]
        A13["ADR-0013*\nIdempotency & Outbox\n(CANDIDATE / BLOCKER)"]
        A07["ADR-0007\nPrivate Object Storage\n(PROPOSED / REVISE)"]
        A17["ADR-0017*\nAudit & Retention/Privacy\n(CANDIDATE / HIGH)"]
    end

    subgraph W3["Gelombang 3 — Domain Inti: Klinis, Inventaris, Farmasi & Keuangan (Blocker Slice 3–6)"]
        A05["ADR-0005\nMedical Immutability\n(PROPOSED / REVISE)"]
        A04["ADR-0004\nInventory Ledger\n(PROPOSED / REVISE)"]
        A16["ADR-0016*\nReservations, Transfers & Costing\n(CANDIDATE / HIGH)"]
        A15["ADR-0015*\nPharmacy–Inventory Contract\n(CANDIDATE / HIGH)"]
        A06["ADR-0006\nFinancial Posting & Reversal\n(PROPOSED / REVISE)"]
        A18["ADR-0018*\nLocalization, TZ & Tax\n(CANDIDATE / MEDIUM)"]
    end

    subgraph W4["Gelombang 4 — Ekspansi & Ekosistem (Slice 7 & Pasca-MVP)"]
        A19["ADR-0019*\nCustomer Portal Isolation\n(CANDIDATE / MEDIUM)"]
        A20["ADR-0020*\nPOS Network Contingency\n(CANDIDATE / MEDIUM)"]
        A21["ADR-0021*\nAssistive AI Guardrails\n(CANDIDATE / LOW→HIGH)"]
    end

    %% Core upstream -> downstream dependencies
    A01 --> A02 --> A03
    A02 --> A12
    A01 --> A10
    A02 --> A07
    A02 --> A10
    A02 --> A17

    A03 --> A11 --> A08
    A03 --> A14 --> A08
    A03 --> A08
    A08 --> A09
    A08 --> A07
    A07 --> A17

    A09 --> A13
    A10 --> A13

    A08 --> A05
    A07 --> A05
    A17 --> A05
    A12 --> A05

    A03 --> A04
    A12 --> A04
    A01 --> A04
    A04 --> A16
    A04 --> A15
    A05 --> A15
    A08 --> A15

    A03 --> A06
    A13 --> A06
    A09 --> A06
    A06 --> A18

    A05 --> A19
    A08 --> A19
    A11 --> A19
    A04 --> A20
    A06 --> A20
    A09 --> A20
    A05 --> A21
    A17 --> A21

    %% Key Cross-ADR Tensions / Sync Points
    A03 -.->|"branch roles & cross-branch read"| A08
    A04 -.->|"sync balance vs async alerts"| A10
    A04 -.->|"billing vs dispensing order"| A06
    A05 -.->|"finalized attachment lock"| A07
    A05 -.->|"read-only on lapse"| A14
    A09 -.->|"Cookie+CSRF vs Bearer"| A11
```

*\*Tanda bintang (`*`) menandakan kandidat ADR baru yang belum ada di `docs/adr/`.*

---

## 2. Matriks Ketergantungan Antar-ADR (10 ADR Eksisting)

| ADR | Status & Rekomendasi | Bergantung pada (Upstream) | Memblokir / Memengaruhi (Downstream) | Titik Sinkronisasi Wajib |
|---|---|---|---|---|
| **`ADR-0001`** Modular Monolith | `PROPOSED` → **`REVISE`** | — *(Root arsitektur)* | Seluruh ADR (`0002`–`0021`), struktur NestJS & monorepo | Pemisahan runtime API vs Worker (`ADR-0010`); propagasi transaksi lintas modul (`ADR-0004`, `ADR-0006`, `ADR-0015`). |
| **`ADR-0002`** Multi-Tenant Isolation | `PROPOSED` → **`REVISE`** | `ADR-0001` | `0003`, `0004`, `0005`, `0006`, `0007`, `0008`, `0010`, `0011*`, `0012*`, `0017*` | Keputusan RLS vs pooling; `organizationId` di 13 tabel anak (`ADR-0012*`); konteks tenant di worker (`ADR-0010`); break-glass operator (`ADR-0011*`). |
| **`ADR-0003`** Org & Branch Model | `PROPOSED` → **`REVISE`** | `ADR-0001`, `ADR-0002` | `0004`, `0005`, `0006`, `0008`, `0009`, `0011*`, `0014*`, `0018*` | Role per cabang vs org-level (`ADR-0008`); baca lintas cabang klinis (`ADR-0005`); gudang pusat `branchId = null` (`ADR-0004`); header `X-Branch-Id` (`ADR-0009`). |
| **`ADR-0004`** Inventory Ledger | `PROPOSED` → **`REVISE`** | `ADR-0001`, `ADR-0002`, `ADR-0003`, `ADR-0012*` | `0006`, `0015*`, `0016*`, `0020*` | Hapus opsi *"or asynchronously"* agar sinkron-transaksional; null-safe unique `StockBalance` (`ADR-0012*`); kontrak `ProductVariant`/`Warehouse` (`ADR-0015*`); reservasi/costing (`ADR-0016*`). |
| **`ADR-0005`** Medical Immutability | `PROPOSED` → **`REVISE`** | `ADR-0002`, `ADR-0003`, `ADR-0007`, `ADR-0008`, `ADR-0012*`, `ADR-0017*` | `0015*`, `0019*`, `0021*` | Kunci lampiran `FileAsset` (`ADR-0007`); akses read-only saat langganan berakhir (`ADR-0014*`); retensi vs penghapusan data pribadi (`ADR-0017*`); **gerbang dokter hewan**. |
| **`ADR-0006`** Financial Posting | `PROPOSED` → **`REVISE`** | `ADR-0001`, `ADR-0002`, `ADR-0003`, `ADR-0009`, `ADR-0013*` | `0018*`, `0020*` | Kunci batas MVP Sub-Ledger vs GL; urutan bayar vs dispensing (`ADR-0004`/`0015*`); `IdempotencyRecord` & `PaymentWebhookEvent` (`ADR-0013*`); **gerbang pajak Indonesia**. |
| **`ADR-0007`** Private Object Storage | `PROPOSED` → **`REVISE`** | `ADR-0002`, `ADR-0008` | `0005`, `0010`, `0017*`, `0019*` | Prefix tenant `{orgId}/`; penguncian file medis final (`ADR-0005`); async scan & orphan cleanup (`ADR-0010`); audit download & cek residensi R2 vs S3 Jakarta (`ADR-0017*`). |
| **`ADR-0008`** RBAC & Scoped AuthZ | `PROPOSED` → **`REVISE`** | `ADR-0002`, `ADR-0003`, `ADR-0011*`, `ADR-0014*` | `0005`, `0006`, `0007`, `0009`, `0015*`, `0019*` | Pipeline guard 8 tahap default-deny; role per cabang (`ADR-0003`); integrasi entitlement (`ADR-0014*`); pemisahan Staff vs Customer Portal vs Platform Admin (`ADR-0011*`, `0019*`). |
| **`ADR-0009`** REST API Architecture | `PROPOSED` → **`REVISE`** | `ADR-0003`, `ADR-0008`, `ADR-0011*` | `0006`, `0013*`, `0020*` | Keselarasan Cookie+CSRF vs Bearer (`ADR-0011*`); header `X-Branch-Id` (`ADR-0003`); `403` vs `404` anti-enumerasi (`ADR-0008`); `Decimal` string global (`ADR-0006`); `Idempotency-Key` (`ADR-0013*`). |
| **`ADR-0010`** Background Jobs & Events | `PROPOSED` → **`REVISE`** | `ADR-0001`, `ADR-0002` | `0006`, `0007`, `0013*` | Wajibkan Transactional Outbox (`ADR-0013*`); konteks tenant/RLS di worker (`ADR-0002`); pemisahan runtime worker (`ADR-0001`); Redis `AOF + noeviction`; bebas catatan medis di payload umum. |

---

## 3. Register Konflik & Ketegangan Lintas-ADR / Lintas-Dokumen

Seluruh konflik aktual yang ditemukan antara 10 ADR eksisting dan dokumen spesifikasi lainnya:

| ID Konflik | Pihak yang Berkonflik | Deskripsi Konflik | Prioritas | Resolusi yang Direkomendasikan |
|---|---|---|---|---|
| **`CF-01`** | `00-PROJECT-CONTEXT.md` §5 & `01-DATA-ARCHITECTURE.md` vs `docs/adr/0001`–`0010` & `CLAUDE.md` | Judul *"Locked decisions"* dan *"Final Data Architecture"* bertentangan dengan status seluruh 10 ADR yang masih `PROPOSED`. | `BLOCKER` | Proses revisi & persetujuan formal ADR pada Phase 2, lalu sinkronkan status/judul kedua dokumen konteks. |
| **`CF-02`** | `ADR-0010` vs `03-API-CONTRACT.md` §17 & `02-PRISMA-SCHEMA.md` §5 | `ADR-0010` menyebut transactional outbox hanya sebagai *"consideration"*, sedangkan `03-API-CONTRACT.md` §17 mewajibkannya dan `02-PRISMA-SCHEMA.md` §5 memasukkannya ke transaksi stok & encounter. | `BLOCKER` | Ubah Outbox menjadi **wajib** di revisi `ADR-0010` & kandidat `ADR-0013` (kecuali Anda memilih opsi PG-native queue). |
| **`CF-03`** | `ADR-0004` vs `02-PRISMA-SCHEMA.md` §5 | `ADR-0004` mengizinkan proyeksi `StockBalance` diperbarui *"transactionally **or asynchronously**"*, bertentangan dengan `02-PRISMA-SCHEMA.md` §5 yang mewajibkan pembaruan sinkron dalam satu transaksi dengan row lock. | `BLOCKER` | Hapus opsi *"or asynchronously"* pada revisi `ADR-0004`; kunci sinkron-transaksional untuk mencegah oversell/over-dispensing. |
| **`CF-04`** | `ADR-0006` & `00-PROJECT-CONTEXT.md` §8 vs `01-DATA-ARCHITECTURE.md` §6.5 & `02-PRISMA-SCHEMA.md` §5 | `ADR-0006` & §8 menunda full double-entry General Ledger dari MVP, tetapi `02-PRISMA-SCHEMA.md` §5 dan `01-DATA-ARCHITECTURE.md` §6.5 menyertakan posting `JournalEntry` pada alur payment callback. | `HIGH` | Kunci di revisi `ADR-0006`: MVP memakai Immutable Operational Sub-Ledger + GL-ready Outbox events; perbarui `02-PRISMA-SCHEMA.md` §5 agar menandai journal posting sebagai *post-MVP / optional GL module*. |
| **`CF-05`** | `ADR-0003` & `schema.prisma` (`MembershipRole`) vs Kebutuhan Multi-Branch Enterprise (`ADR-0008`) | `MembershipRole` saat ini mengikat role hanya di level organisasi (terpisah dari `MembershipBranch`), sehingga tidak bisa memberi role berbeda di cabang berbeda. | `HIGH` | Putuskan di `OQ-05` dan selaraskan model `MembershipRole` pada revisi `ADR-0003` & `ADR-0008`. |
| **`CF-06`** | `03-API-CONTRACT.md` §3 (`Authorization: Bearer`) vs Keamanan Browser Next.js App Router (`SEC-01`) | Header `Bearer` mentah rawan XSS jika disimpan di `localStorage` browser, sedangkan `HttpOnly Secure Cookie` membutuhkan CSRF & BFF. | `BLOCKER` | Selesaikan pada kandidat `ADR-0011` dan sinkronkan `ADR-0009` + `03-API-CONTRACT.md` §3 (Cookie+CSRF untuk web, Bearer untuk API/mobile). |
| **`CF-07`** | `ADR-0005` (Immutability Medis) vs `ADR-0007` (Object Lifecycle) & Kandidat `ADR-0014` (SaaS Expiry) & `ADR-0017` (Customer Erasure) | Penghapusan file R2, pemblokiran tenant menunggak, atau permintaan hapus data pemilik hewan berpotensi melanggar integritas & retensi rekam medis final. | `HIGH` | Tetapkan aturan eksplisit lintas 4 ADR: lampiran medis final terkunci (`isLockedByFinalizedRecord`), tenant kedaluwarsa mendapat akses *read-only*/ekspor medis, dan erasure memakai *pseudonymization* tanpa menghapus rekam medis wajib. |
| **`CF-08`** | `ADR-0004` (`StockBalance.quantityReserved` di `schema.prisma`) vs `IMPLEMENTATION-PLAN.md` (Reservation Belum Diputuskan) | `schema.prisma` sudah memasukkan kolom `quantityReserved` tanpa tabel `StockReservation` atau ADR yang disetujui. | `HIGH` | Tegaskan di revisi `ADR-0004` bahwa reservasi stok diatur penuh oleh kandidat `ADR-0016` sebelum fitur reservasi diaktifkan. |
| **`CF-09`** | `ADR-0002` (Shared DB + RLS) vs `ADR-0010` (Background Workers) & `ADR-0011*` (Platform Admin) | Jika RLS aktif di PostgreSQL, background worker dan dukungan operator platform akan gagal/terblokir kecuali memiliki mekanisme konteks transaksi `SET LOCAL` / *break-glass* yang dirancang sejak awal. | `BLOCKER` | Selaraskan rancangan `withTenantContext()` pada `ADR-0002`, `ADR-0010`, dan `ADR-0011*` secara bersamaan sebelum Phase 3. |

---

## 4. Pemetaan ADR ke Modul, Dokumen, Vertical Slice & Gerbang Validasi Ahli

| ADR | Modul / Bounded Context Terdampak | Dokumen yang Harus Disinkronkan Pasca-Persetujuan | Memblokir Vertical Slice (`IMPLEMENTATION-PLAN.md` Phase 8) | Gerbang Validasi Ahli Eksternal |
|---|---|---|---|---|
| `ADR-0001` | Seluruh 14+ modul NestJS | `00-PROJECT-CONTEXT.md`, `01-DATA-ARCHITECTURE.md`, `IMPLEMENTATION-PLAN.md` | **Phase 7 Foundation & Slice 1–7** | — |
| `ADR-0002` | Seluruh modul tenant-owned + Worker + Cache | `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma` | **Phase 3 Schema & Slice 1–7** | — |
| `ADR-0003` | `Platform`, `Scheduling`, `Clinical`, `Pharmacy`, `Hospital`, `Inventory`, `Retail`, `Finance`, `Reporting` | `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md` | **Phase 3 Schema & Slice 1–7** | — |
| `ADR-0004` | `Inventory`, `Pharmacy`, `Retail`, `Procurement`, `Hospital`, `Surgery` | `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma`, `03-API-CONTRACT.md` | **Phase 3 Schema & Slice 5, 6, 7** | — |
| `ADR-0005` | `Clinical`, `Hospital`, `Surgery`, `FileStorage`, `Governance`, `Customer Portal` | `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md` | **Phase 3 Schema & Slice 3, 4, 7** | **Wajib: Dokter Hewan** (`OQ-15`, `OQ-16`) + **Hukum** (`OQ-26`) |
| `ADR-0006` | `Finance`, `Retail`, `Clinical`, `Pharmacy`, `Hospital`, `Grooming/Boarding`, `Integration`, `Reporting` | `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma`, `03-API-CONTRACT.md` | **Phase 3 Schema & Slice 4, 7** | **Wajib: Konsultan Pajak / Akuntansi Indonesia** (`OQ-24`) |
| `ADR-0007` | `FileStorage`, `Patient`, `Clinical`, `Grooming/Boarding`, `Finance`, `Customer Portal` | `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md` | **Phase 3 Schema & Slice 2, 3, 7** | **Wajib: Hukum / Privasi (*Data Residency*)** (`OQ-25`) |
| `ADR-0008` | Seluruh modul API & UI | `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md` | **Phase 3 Schema & Slice 1–7** | — |
| `ADR-0009` | Seluruh REST controllers & Frontend API Client | `03-API-CONTRACT.md`, `IMPLEMENTATION-PLAN.md` | **Phase 4 API & Slice 1–7** | — |
| `ADR-0010` | `Notification`, `Integration`, `Finance`, `Inventory`, `Scheduling`, `FileStorage` | `02-PRISMA-SCHEMA.md`, `03-API-CONTRACT.md`, `IMPLEMENTATION-PLAN.md` | **Phase 3/7 & Slice 4, 5, 7** | — |
| `ADR-0011*` | `Platform Core`, `Governance`, Frontend Auth | `00-PROJECT-CONTEXT.md`, `schema.prisma`, `03-API-CONTRACT.md` | **Phase 3 Schema & Slice 1** | — |
| `ADR-0012*` | Seluruh modul database | `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma`, `SCHEMA-COVERAGE.md` | **Phase 3 Schema (Hard Blocker)** | — |
| `ADR-0013*` | `Platform`, `Finance`, `Inventory`, `Pharmacy`, `Integration`, `Notification` | `02-PRISMA-SCHEMA.md`, `schema.prisma`, `03-API-CONTRACT.md` | **Phase 3 Schema & Slice 4, 5, 6** | — |
| `ADR-0014*` | `Platform Core`, seluruh modul (Entitlement Guard), Frontend Navigation | `00-PROJECT-CONTEXT.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md` | **Phase 3 Schema & Slice 1** | **Disarankan: Hukum** (akses rekam medis pasca-lapse `OQ-03`) |
| `ADR-0015*` | `Pharmacy`, `Inventory`, `Clinical`, `Hospital` | `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md` | **Phase 3 Schema & Slice 6** | **Wajib: Dokter Hewan & Apoteker** (`OQ-21`–`OQ-23`) |
| `ADR-0016*` | `Inventory`, `Procurement`, `Pharmacy`, `Retail` | `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md` | **Phase 3 Schema & Slice 5, 7** | — |
| `ADR-0017*` | `Governance`, `Clinical`, `Patient`, `Customer`, `FileStorage` | `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md` | **Phase 3 Schema & Slice 1, 3** | **Wajib: Hukum / Privasi Indonesia** (`OQ-25`) |
| `ADR-0018*` | `Finance`, `Inventory`, `Scheduling`, `Reporting`, `Platform` | `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `03-API-CONTRACT.md` | **Phase 3–4 & Slice 4** | **Wajib: Konsultan Pajak** (`OQ-24`) |
| `ADR-0019*` | `Customer Portal`, `Patient`, `Clinical`, `Scheduling`, `Finance` | `01-DATA-ARCHITECTURE.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md` | **Slice 7 (Customer Portal)** | **Dokter Hewan** (`OQ-20`) |
| `ADR-0020*` | `Retail` (POS), `Inventory`, `Finance`, Frontend POS | `00-PROJECT-CONTEXT.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md` | **Slice 7 (atau MVP jika POS masuk MVP)** | — |
| `ADR-0021*` | `AI Assistance`, `Clinical`, `Governance` | `00-PROJECT-CONTEXT.md`, `CLAUDE.md` | **Pasca-MVP (sebelum fitur AI apa pun)** | **Wajib: Dokter Hewan & Hukum/Privasi** (`OQ-14`) |

---

## 5. Jalur Kritis (*Critical Path*) & Gelombang Persetujuan ADR

Agar proyek bergerak cepat tanpa melanggar aturan `CLAUDE.md` #10 (*tidak mengimplementasikan keputusan berdampak tinggi saat ADR belum disetujui*), persetujuan ADR disarankan dibagi dalam **4 gelombang bertahap**:

1. **Gelombang 1 — Prasyarat Mutlak Membuka Phase 3 (Skema Fondasi & Slice 1–2):**
   - Revisi & persetujuan: `ADR-0001`, `ADR-0002`, `ADR-0003`, `ADR-0008`, `ADR-0009`.
   - Draf & persetujuan ADR baru: `ADR-0011*` (Auth/Session/Platform-Admin), `ADR-0012*` (DB Constraints/Prisma/PG 15+), `ADR-0014*` (SaaS Entitlements).
   - *Hasil:* Fondasi multi-tenancy, autentikasi, otorisasi, entitlement, dan skema Slice 1–2 siap difinalisasi di Phase 3.
2. **Gelombang 2 — Prasyarat Membuka Skema Transaksional & Reliabilitas (Slice 3–5):**
   - Revisi & persetujuan: `ADR-0004`, `ADR-0006`, `ADR-0007`, `ADR-0010`.
   - Draf & persetujuan ADR baru: `ADR-0013*` (Idempotency & Outbox), `ADR-0016*` (Reservations/Transfers/Costing), `ADR-0017*` (Audit & Privacy/Retention), `ADR-0018*` (Localization/TZ/Tax).
   - *Catatan:* Validasi ahli pajak (`OQ-24`) dan hukum/residensi (`OQ-25`) dimulai paralel agar tidak menghambat produksi Slice 4.
3. **Gelombang 3 — Prasyarat Membuka Modul Klinis Final & Farmasi (Slice 4 & 6 — Dengan Gerbang Ahli Klinis):**
   - Revisi & persetujuan: `ADR-0005` (Medical Record Immutability).
   - Draf & persetujuan ADR baru: `ADR-0015*` (Clinical Sign-Off & Pharmacy–Inventory Contract).
   - *Syarat:* **Wajib disertai validasi dokter hewan dan apoteker** atas `OQ-15`, `OQ-16`, `OQ-21`, `OQ-22`, `OQ-23` sebelum ditandai `ACCEPTED` untuk produksi.
4. **Gelombang 4 — Ekspansi Pasca-Inti (Slice 7 & Rilis Lanjutan):**
   - Draf & persetujuan ADR baru: `ADR-0019*` (Customer Portal), `ADR-0020*` (POS Contingency/Offline), `ADR-0021*` (Assistive AI).
