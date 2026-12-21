# ADR-0006: Pencatatan dan Pembalikan Keuangan (Financial Posting and Reversal)

- Status: ACCEPTED
- Date: 2026-11-23 (Direvisi & Diterima untuk Arsitektur Sub-Ledger: 2026-12-16)
- Decision makers: Product Owner *(Pre-Production Commercial Gate: Validasi penasihat pajak Indonesia & penyedia pembayaran wajib sebelum penagihan langsung)*
- Supersedes: None
- Superseded by: None

## Konteks

PetCare OS menangani penjualan ritel POS, penagihan (invoicing) klinis/farmasi/rumah sakit/layanan, pembayaran terpisah multi-metode (multi-method split payments), webhook payment gateway daring, refund, rekonsiliasi shift kasir, dan pelaporan multi-mata uang. Kesalahan keuangan terjadi dalam operasional klinik dan petshop sehari-hari dan harus dikoreksi tanpa merusak rekonsiliasi atau jejak audit.

## Masalah

Mengedit atau menghapus secara langsung invoice yang telah diterbitkan atau pembayaran yang telah berhasil akan merusak rekonsiliasi kasir, menimbulkan paparan kepatuhan pajak/audit, dan menyebabkan selisih pendapatan diam-diam. Sementara itu, membangun General Ledger pembukuan berpasangan (double-entry) penuh (Chart of Accounts, penutupan periode, jurnal COGS) pada MVP pertama bertentangan dengan `00-PROJECT-CONTEXT.md` §8 dan menunda peluncuran komersial, sedangkan membiarkan batas antara sub-ledger MVP dan GL masa depan tetap ambigu menyebabkan konflik skema dan API.

## Keputusan

Mengadopsi **Sub-Ledger Keuangan Operasional Imutabel dengan Semantik Pembalikan/Kredit pada MVP, Dirancang untuk Integrasi General Ledger Bertahap**:

1. **Batas Cakupan MVP (Menyelesaikan `CF-04`):** Rilis komersial pertama mengimplementasikan **sub-ledger keuangan operasional imutabel** (`Sale`, `Invoice`, `InvoiceLine`, `TaxRate`, `Payment`, `PaymentAllocation`, `Refund`, `CreditNote`, `CashSession`, `CashMovement`, `Expense`, `PaymentWebhookEvent`, `ExchangeRate`, `DocumentSequence`) dan memancarkan event domain keuangan terstruktur melalui Transactional Outbox (`ADR-0013`). General Ledger double-entry penuh (`Account`, `JournalEntry`, `JournalEntryLine`, penutupan periode) **secara eksplisit ditunda hingga pasca-MVP** (konsisten dengan `00-PROJECT-CONTEXT.md` §8) dan akan mengonsumsi event imutabel sub-ledger atau terintegrasi dengan perangkat lunak akuntansi eksternal pada fase berikutnya.
2. **Imutabilitas Siklus Hidup & Semantik Pembalikan:**
   - `Invoice` hanya dapat diedit saat berstatus `DRAFT`. Setelah `ISSUED`, nominal keuangan dan baris item bersifat imutabel. Koreksi menggunakan `VOIDED` eksplisit (hanya jika tidak ada pembayaran neto aktif yang tersisa, disertai `voidedAt`, `voidedByUserId`, `voidReason`) atau dokumen `CreditNote` tertaut.
   - Catatan `Payment` yang telah berhasil tidak pernah diedit atau dihapus; retur/kelebihan bayar membuat catatan `Refund` eksplisit yang tertaut ke `Payment` asli dan `Invoice`/`CreditNote`.
3. **Presisi, Kalkulasi Server & Invarian:**
   - Simpan seluruh nominal moneter sebagai PostgreSQL `DECIMAL(20,4)` dan kuantitas sebagai `DECIMAL(20,6)`; serialisasikan seluruh nilai moneter/kuantitas sebagai string JSON (`ADR-0009`); jangan pernah menggunakan floating point.
   - Server selalu menghitung harga satuan, pajak tingkat baris (`TaxRate`), diskon, subtotal, dan grand total—tidak pernah memercayai total yang dikirim klien.
   - Tegakkan invarian transaksional: `SUM(active PaymentAllocation.amount for payment) <= Payment.amount`, `SUM(active PaymentAllocation.amount for invoice) <= Invoice.grandTotal`, serta perlindungan anti-penagihan-ganda pada referensi sumber yang dapat ditagih (`InvoiceLine.sourceType`/`sourceId`).
   - Simpan snapshot `currencyCode`, `exchangeRate`, dan `exchangeRateAt` pada header moneter untuk pelaporan multi-mata uang (`ADR-0018`).
4. **Penomoran Aman-Konkurensi & Idempotensi Pembayaran:**
   - Hasilkan `invoiceNumber` / `creditNoteNumber` berurutan melalui baris `DocumentSequence` yang dikunci per `(organizationId, branchId?, documentType, fiscalPeriod)`.
   - Tegakkan `Idempotency-Key` (`ADR-0013`) pada penerbitan invoice, pencatatan pembayaran manual, refund, dan penyelesaian penjualan, ditambah unique `(provider, providerEventId)` pada `PaymentWebhookEvent` dan unique `(provider, providerRef)` pada `Payment`.
5. **Pajak yang Dapat Dikonfigurasi & Pre-Production Commercial Release Gate:** Karena `TaxRate` sepenuhnya digerakkan oleh data per negara/tanggal berlaku (nol tarif pajak yang di-hardcode) dan payment gateway beroperasi di balik adapter penyedia `IntegrationCredential` terenkripsi, arsitektur sub-ledger ini berstatus `ACCEPTED` untuk pengembangan dan staging. Aturan pajak/faktur Indonesia (PPN atas jasa veteriner vs barang ritel/obat-obatan, PKP vs non-PKP, pembulatan, persyaratan faktur/kuitansi & credit-note, `OQ-24`) serta aturan penyelesaian (settlement) penyedia pembayaran awal (`OQ-11`) WAJIB lulus tinjauan penasihat pajak/akuntansi yang berkualifikasi sebelum penagihan komersial langsung.

Status diperbarui menjadi `ACCEPTED` (Arsitektur Sub-Ledger Operasional dengan Pre-Production Tax/Provider Release Gate) pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang dipertimbangkan

- **General Ledger Double-Entry Penuh di MVP:** Menyediakan neraca/neraca saldo bawaan secara langsung, tetapi menambah kompleksitas berat pada Chart-of-Accounts, COGS, dan penutupan periode serta melanggar non-goal `00-PROJECT-CONTEXT.md` §8.
- **Invoice/pembayaran mutabel dengan log edit:** Menyederhanakan perbaikan kesalahan kasir, tetapi merusak rekonsiliasi laci kas, keterauditan pajak, dan pencocokan settlement payment gateway.

## Konsekuensi

- **Positif:** Operasional keuangan yang dapat diaudit dan direkonsiliasi selaras dengan linimasa MVP; pemisahan bersih antara penagihan operasional dan modul akuntansi/ERP masa depan; mengeliminasi pencatatan pembayaran webhook duplikat.
- **Trade-off:** Operator harus menggunakan alur kerja Void / Credit Note / Refund secara eksplisit alih-alih mengedit invoice yang telah diterbitkan; akuntansi neraca saldo penuh memerlukan fase pasca-MVP atau ekspor akuntansi eksternal.

## Implikasi keamanan

- Verifikasi tanda tangan HMAC raw-body, pemeriksaan stempel waktu anti-replay, dan rekonsiliasi jumlah/mata uang/merchantRef wajib dilakukan untuk `POST /webhooks/payments/:provider` (`ADR-0013`).
- Tindakan Void, Refund, Credit Note, dan penutupan selisih CashSession memerlukan izin RBAC khusus (`ADR-0008`), ambang batas `ApprovalWorkflow` opsional, dan entri `AuditLog` yang imutabel.

## Skalabilitas dan operasional

- `DocumentSequence` hanya mengunci satu baris counter per cabang/periode selama beberapa milidetik alih-alih memindai tabel `invoices`.
- Antrean rekonsiliasi menampilkan webhook penyedia yang tidak cocok atau gagal untuk ditinjau operator (`ADR-0010`).

## Catatan implementasi

- Sinkronkan `01-DATA-ARCHITECTURE.md` §6.5 dan `02-PRISMA-SCHEMA.md` §5 untuk memperjelas bahwa pencatatan `JournalEntry` adalah konsumen GL pasca-MVP/opsional atas outbox event sub-ledger.
- Tambahkan pengujian integrasi webhook duplikat, split payment, over-allocation, dan partial refund pada Slice 4.

## Referensi

- `00-PROJECT-CONTEXT.md` (§8, §10)
- `01-DATA-ARCHITECTURE.md`
- `02-PRISMA-SCHEMA.md`
- `03-API-CONTRACT.md` (§14)
- `docs/analysis/OPEN_QUESTIONS.md` (`OQ-09`, `OQ-11`, `OQ-24`)
- ADR terkait: `ADR-0001`, `ADR-0002`, `ADR-0003`, `ADR-0004`, `ADR-0009`, `ADR-0010`, `ADR-0013`, `ADR-0018`
