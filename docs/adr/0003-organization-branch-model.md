# ADR-0003: Model Organization dan Branch

- Status: ACCEPTED
- Date: 2026-11-23 (Direvisi & Diterima: 2026-12-16)
- Decision makers: Product Owner
- Supersedes: None
- Superseded by: None

## Konteks

PetCare OS melayani baik petshop/praktik berlokasi tunggal maupun grup klinik/rumah sakit hewan multi-cabang. Kita harus memisahkan batas hukum/penagihan tenant dari lokasi operasional fisik sambil mempertahankan kesinambungan rekam medis pasien lintas cabang dalam grup yang sama.

## Masalah

Memperlakukan setiap cabang sebagai tenant yang terisolasi akan memecah riwayat medis pasien, identitas pelanggan, katalog bersama, dan pelaporan enterprise terkonsolidasi. Sebaliknya, mengabaikan cakupan cabang menyebabkan staf di Cabang A secara tidak sengaja mengedit jadwal, mengurangi inventaris gudang, atau mengubah sesi kas milik Cabang B, serta menimbulkan kekeliruan konteks pada browser multi-tab.

## Keputusan

Mengadopsi **Model Cakupan Organization & Branch Dua Tingkat**:

1. **Organization = Batas Tenant & Penagihan:** `Organization` memiliki langganan/entitlement (`ADR-0014`), katalog master (`Product`, `ProductVariant`, `Service`, `Supplier`), serta identitas `Customer` dan `Pet` (mempertahankan riwayat pasien lintas cabang dalam organisasi yang sama). Tenant berlokasi tunggal secara otomatis menerima satu `Branch` default saat onboarding agar alur kerja UI tetap mulus.
2. **Branch = Cakupan Operasional:** `Branch` membatasi cakupan operasi fisik (`Department`, `Appointment`, `QueueTicket`, `Encounter`, `Admission`, `Ward/Room/Bed`, `Surgery`, `Warehouse` cabang, `Dispensing`, `Sale`, `Invoice`, `Payment`, `CashSession`, `PurchaseOrder`, `Grooming/Boarding`).
3. **Pemberian Akses Cabang Fail-Closed (`MembershipBranch`):**
   - `Membership` menghubungkan `User` ke `Organization` (mendukung pengguna multi-organisasi) dan mendeklarasikan `branchScopeMode: EXPLICIT | ALL_BRANCHES` (default `EXPLICIT`).
   - Dalam mode `EXPLICIT`, himpunan `MembershipBranch` yang kosong memberikan **nol akses cabang (fail closed)**. `ALL_BRANCHES` hanya diberikan secara eksplisit kepada role administratif tingkat seluruh organisasi (misalnya, Organization Owner) agar cabang yang baru dibuat dapat diakses tanpa pengisian ulang manual.
4. **Matriks Baca vs Tulis Lintas Cabang (Dalam Organisasi yang Sama):**
   - **Pembacaan tingkat seluruh organisasi (dengan izin role yang valid):** `Customer`, `Pet`, dan **rekam kesinambungan klinis pasien** (`PetAllergy`, `PetCondition`, `PetWeightRecord`, `VaccinationRecord`, riwayat `Encounter`, riwayat `Prescription`, ringkasan `Admission`) dapat dibaca lintas cabang dalam organisasi yang sama agar dokter hewan di Cabang B dapat menangani pasien yang sebelumnya ditangani di Cabang A dengan aman.
   - **Penulisan bercakupan cabang & isolasi operasional:** Membuat/mengedit encounter, appointment, admission, dispensing, pergerakan stok, invoice, pembayaran, dan sesi kas dibatasi secara ketat hanya pada cabang yang diberikan kepada pengguna aktif. Membaca dokumen keuangan cabang lain (`Invoice`, `Payment`, `CashSession`) dan stok lokal cabang memerlukan pemberian akses eksplisit untuk cabang tersebut atau `ALL_BRANCHES`.
5. **Gudang Pusat / Tingkat Organisasi (`Warehouse.branchId = null`):** Gudang pusat tanpa cabang hanya dapat diakses oleh keanggotaan yang memiliki izin inventaris pusat secara eksplisit (atau `ALL_BRANCHES`) dan berinteraksi dengan gudang cabang melalui `StockTransfer` (`ADR-0016`).
6. **Konteks Cabang yang Aman untuk Multi-Tab:** Klien web mengikat konteks organisasi dan cabang aktif pada rute URL/state tab (bukan sekadar cookie global yang dapat berubah) dan mengirimkan header eksplisit `X-Organization-Id` dan `X-Branch-Id` yang divalidasi terhadap `branchId` sumber daya di server (`ADR-0009`).

Status diperbarui menjadi `ACCEPTED` pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang dipertimbangkan

- **Cabang sebagai tenant terpisah:** Menyederhanakan pencakupan lokal, tetapi menghancurkan riwayat medis lintas cabang, menduplikasi pelanggan/produk, dan merusak pelaporan grup terkonsolidasi.
- **Hierarki multi-level penuh (`Holding -> Legal Entity -> Region -> Branch -> Department`) di MVP:** Mendukung konglomerasi multi-NPWP, tetapi menambah kompleksitas pajak/skema/autentikasi yang berlebihan pada tahap awal; entitas hukum terpisah dapat beroperasi sebagai akun `Organization` tersendiri di MVP.
- **Isolasi baca klinis khusus cabang secara ketat:** Mencegah klinisi Cabang B melihat alergi atau resep sebelumnya dari Cabang A, sehingga menimbulkan risiko keselamatan pasien bagi grup klinik multi-cabang.

## Konsekuensi

- **Positif:** Kesinambungan pasien yang mulus lintas cabang; isolasi operasional, stok, dan kas yang kuat per cabang; dukungan yang bersih bagi bisnis cabang tunggal maupun multi-cabang pada satu model.
- **Trade-off:** Setiap endpoint harus mengklasifikasikan dirinya sebagai `ORG_WIDE`, `ORG_READ_BRANCH_WRITE`, atau `BRANCH_SCOPED`, dan konsistensi cabang lintas sumber daya (misalnya, `Admission.branchId` cocok dengan `Ward.branchId`, `Dispensing.branchId` cocok dengan `Warehouse.branchId`) harus ditegakkan di domain services serta constraint DB jika memungkinkan.

## Implikasi keamanan

- Ketidakcocokan `X-Branch-Id` dengan `branchId` sumber daya target harus bersifat fail closed (`403`/`404`) dan mencatat event audit `DENIED` (`ADR-0008`).
- Pembacaan klinis lintas cabang tetap memerlukan izin baca klinis dan dicatat dalam log audit akses baca medis (`ADR-0017`).

## Skalabilitas dan operasional

- Tabel operasional membawa composite indexes yang diawali dengan `(organizationId, branchId, ...)` untuk kueri cabang tunggal yang cepat.
- Zona waktu tingkat cabang (`Branch.timezone` yang jatuh kembali ke `Organization.timezone`) mengatur tanggal bisnis lokal untuk jadwal dan rekonsiliasi kas harian (`ADR-0018`).

## Catatan implementasi

- Sinkronkan `branchScopeMode` pada `Membership`, `Department` di bawah `Branch`, dan pemeriksaan layanan lintas cabang pada Phase 3–4.
- Tegakkan perutean org/branch bercakupan URL pada spesifikasi UI/UX Phase 5.

## Referensi

- `01-DATA-ARCHITECTURE.md`
- `03-API-CONTRACT.md`
- `04-UI-UX-WIREFRAMES.md`
- `docs/analysis/ADR_REVIEW.md`
- ADR terkait: `ADR-0002`, `ADR-0004`, `ADR-0005`, `ADR-0006`, `ADR-0008`, `ADR-0009`, `ADR-0014`, `ADR-0018`
