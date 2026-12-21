# Architecture Decision Records (ADR)

ADR mencatat keputusan arsitektur penting, konteks, dan konsekuensinya. Dokumen ini merupakan bagian dari sumber kebenaran (source of truth) proyek. ADR dipromosikan dari `PROPOSED` menjadi `ACCEPTED` secara ketat hanya atas persetujuan eksplisit Product Owner / pengambil keputusan.

## Siklus hidup status

- `PROPOSED` — telah disusun; menunggu tinjauan/persetujuan.
- `ACCEPTED` — disetujui secara eksplisit oleh product owner/tim.
- `REJECTED` — telah dipertimbangkan dan tidak diadopsi.
- `DEPRECATED` — tidak lagi berlaku/direkomendasikan, tanpa pengganti langsung.
- `SUPERSEDED` — digantikan oleh ADR yang lebih baru; pertahankan catatan historisnya dan tautkan penggantinya.

## Aturan

1. Susun draf ADR sebelum mengimplementasikan keputusan arsitektur yang material.
2. Jangan pernah menandai ADR sebagai `ACCEPTED` tanpa persetujuan eksplisit dari manusia.
3. ADR yang telah diterima adalah catatan historis. Jangan menulis ulang untuk mengubah keputusannya; buatlah ADR baru.
4. Ketika digantikan, tandai ADR lama sebagai `SUPERSEDED` dan tautkan penggantinya.
5. Perbarui indeks ini dan dokumen arsitektur yang terdampak ketika status/keputusan berubah.
6. Tautkan ADR yang relevan dari tugas implementasi/PR apabila memungkinkan.

## Penamaan

`NNNN-short-kebab-case-title.md`; gunakan nomor berikutnya yang tersedia dan jangan pernah menggunakan ulang nomor yang sudah terpakai.

## Templat

```markdown
# ADR-NNNN: Judul keputusan
- Status: PROPOSED
- Date: YYYY-MM-DD
- Decision makers: TBD
- Supersedes: None
- Superseded by: None

## Konteks
## Masalah
## Keputusan
## Alternatif yang dipertimbangkan
## Konsekuensi
## Implikasi keamanan
## Skalabilitas dan operasional
## Catatan implementasi
## Referensi
```

## Indeks ADR

| ADR | Topik | Status | Tanggal Diterima | Pre-Production Release Gate |
|---|---|---|---|---|
| [0001](0001-modular-monolith.md) | Arsitektur modular monolith | **ACCEPTED** | 2026-12-16 | — |
| [0002](0002-multi-tenant-isolation.md) | Strategi isolasi multi-tenant | **ACCEPTED** | 2026-12-16 | — |
| [0003](0003-organization-branch-model.md) | Model organization dan branch | **ACCEPTED** | 2026-12-16 | — |
| [0004](0004-inventory-ledger.md) | Buku besar pergerakan inventaris (inventory movement ledger) | **ACCEPTED** | 2026-12-16 | — |
| [0005](0005-medical-record-immutability.md) | Imutabilitas rekam medis *(Engineering Baseline)* | **ACCEPTED** | 2026-12-16 | **Mandatory Pre-Production Clinical Gate:** Tinjauan praktisi dokter hewan & hukum (`OQ-15`, `OQ-16`, `OQ-26`) sebelum rilis klinis langsung |
| [0006](0006-financial-posting.md) | Pencatatan dan pembalikan keuangan *(Arsitektur Sub-Ledger)* | **ACCEPTED** | 2026-12-16 | **Mandatory Pre-Production Commercial Gate:** Tinjauan pajak/akuntansi Indonesia (`OQ-24`) & pemilihan penyedia pembayaran (`OQ-11`) |
| [0007](0007-object-storage.md) | Penyimpanan objek privat *(Adapter S3 yang Dapat Dikonfigurasi)* | **ACCEPTED** | 2026-12-16 | **Mandatory Pre-Production Legal Gate:** Tinjauan residensi data (`OQ-25`, pertukaran konfigurasi R2 vs AWS S3 Jakarta) |
| [0008](0008-authorization.md) | RBAC dan otorisasi berbasis cakupan (scoped authorization) | **ACCEPTED** | 2026-12-16 | — |
| [0009](0009-rest-api.md) | Arsitektur REST API | **ACCEPTED** | 2026-12-16 | — |
| [0010](0010-background-processing.md) | Pekerjaan latar belakang (background jobs) dan pemrosesan event | **ACCEPTED** | 2026-12-16 | — |
| [0011](0011-auth-session-and-platform-admin.md) | Autentikasi, strategi sesi/token & break-glass platform admin | **ACCEPTED** | 2026-12-16 | — |
| [0012](0012-database-constraints-and-prisma-governance.md) | Integritas relasional aman-tenant, constraint PostgreSQL kustom, penamaan snake_case & tata kelola Node 24 / Prisma 7 | **ACCEPTED** | 2026-12-16 | — |
| [0013](0013-idempotency-and-transactional-outbox.md) | Penyimpanan idempotensi API, transactional outbox & keandalan webhook | **ACCEPTED** | 2026-12-16 | — |
| [0014](0014-saas-subscriptions-and-entitlements.md) | Langganan SaaS, entitlement fitur modular & kebijakan masa tenggang (lapse policy) | **ACCEPTED** | 2026-12-16 | **Pre-Production Legal Gate:** Verifikasi batas minimum retensi/arsip (`OQ-25`; default: masa tenggang 14 hari, read-only 365+ hari) |

> **Kandidat ADR yang Masih Menunggu Penyusunan Draf (Wave 3–4, lihat `docs/analysis/PROPOSED_ADRS.md` & `docs/analysis/ADR_DEPENDENCY_MAP.md`):**
> `ADR-0015` (Kontrak Pemenuhan Farmasi–Inventaris — memerlukan validasi Dokter Hewan & Apoteker), `ADR-0016` (Reservasi Inventaris, Transfer, Stok Negatif & Penilaian Biaya/Costing), `ADR-0017` (Audit Logging, Audit Pembacaan Medis & Retensi/Privasi Data), `ADR-0018` (Lokalisasi, Multi-Mata Uang, Zona Waktu & Pajak), `ADR-0019` (Isolasi Portal Pelanggan), `ADR-0020` (Kontingensi Jaringan POS), `ADR-0021` (Guardrail AI Asistif).
