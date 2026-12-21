# ADR-0004: Buku Besar Pergerakan Inventaris (Inventory Movement Ledger)

- Status: ACCEPTED
- Date: 2026-11-23 (Direvisi & Diterima: 2026-12-16)
- Decision makers: Product Owner
- Supersedes: None
- Superseded by: None

## Konteks

PetCare OS mengelola produk ritel hewan peliharaan, barang habis pakai veteriner, serta obat-obatan yang dilacak berdasarkan batch/kedaluwarsa di berbagai cabang dan gudang. Perubahan stok berasal dari saldo awal, penerimaan barang pengadaan (procurement goods receipts), penjualan POS, dispensing farmasi, konsumsi bangsal rawat inap, transfer antarcabang, penyesuaian stocktake, retur, dan pembuangan/kerusakan (wastage).

## Masalah

Mengubah langsung satu kolom jumlah stok merusak ketertelusuran audit, mengaburkan penyusutan inventaris (inventory shrinkage), menggagalkan pelacakan kedaluwarsa FEFO/batch, serta menyebabkan overselling atau over-dispensing selama checkout POS dan pemenuhan farmasi yang berlangsung bersamaan. Sementara itu, mengizinkan pembaruan saldo stok secara asinkron eventual memperkenalkan kondisi balapan pembacaan basi (stale-read race conditions) dalam ritel waktu nyata dan dispensing klinis.

## Keputusan

Mengadopsi **Buku Besar `StockMovement` Append-Only dengan Proyeksi `StockBalance` Transaksional Sinkron**:

1. **Sumber Kebenaran Imutabel (Immutable Source of Truth):** Setiap perubahan jumlah stok menyisipkan satu atau lebih baris `StockMovement` yang imutabel yang membawa `organizationId`, `branchId` (nullable untuk gudang pusat), `warehouseId`, `productVariantId`, `batchId` opsional, `quantityDelta` bertanda (`Decimal(20,6)`, `<> 0`), `movementType`, `referenceType`, `referenceId`, `reason`, `idempotencyKey`, `createdBy`, dan `occurredAt`. Izin update dan delete pada `stock_movements` dicabut dari role DB aplikasi.
2. **Pembaruan Saldo Transaksional Sinkron Wajib:** `StockBalance` adalah proyeksi termaterialisasi yang diperbarui **secara sinkron di dalam transaksi PostgreSQL yang sama** dengan penyisipan `StockMovement` (menghapus opsi sebelumnya yang ambigu *"atau secara asinkron"*). Mutasi langsung terhadap `StockBalance` di luar `InventoryService.postMovement()` dilarang.
3. **Konkurensi & Pencegahan Deadlock:** Operasi stok multi-baris (checkout POS, dispensing farmasi, pengiriman/penerimaan transfer) memperoleh kunci baris (`SELECT ... FOR UPDATE`) pada baris `StockBalance` yang terdampak dalam **urutan pengurutan kanonik deterministik** `(warehouseId, productVariantId, batchId NULLS FIRST)` untuk mencegah deadlock PostgreSQL.
4. **Keunikan Aman-Null (`ADR-0012`):** Menegakkan `UNIQUE NULLS NOT DISTINCT (organization_id, warehouse_id, product_variant_id, batch_id)` (PostgreSQL 15+) pada `stock_balances` dan `UNIQUE (organization_id, warehouse_id, product_variant_id, batch_number)` pada `product_batches` sehingga item non-batch tidak pernah menghasilkan baris saldo duplikat.
5. **Koreksi Kompensasi & Rekonsiliasi:** Kesalahan dikoreksi melalui entri `StockMovement` kompensasi (`ADJUSTMENT`, `RETURN`, `WASTAGE`) yang ditautkan ke `StockCount` yang disetujui atau alasan terdokumentasi—tidak pernah melalui pengeditan diam-diam. Pekerjaan rekonsiliasi latar belakang terjadwal (`ADR-0010`) memverifikasi `SUM(stock_movements.quantity_delta) == stock_balances.quantity_on_hand` dan memancarkan peringatan `stock.low`/`stock.expiring` secara asinkron.
6. **Kebijakan Lanjutan yang Dipisahkan:** Reservasi stok (`StockReservation` / `quantityReserved`), akuntansi transfer dalam perjalanan (in-transit), kebijakan override stok negatif, dan lapisan penilaian biaya/valuasi inventaris (`FIFO`/`FEFO`/`Weighted Average`) diatur secara terpisah oleh kandidat `ADR-0016`; `quantityReserved` tetap tidak digunakan/nol hingga `ADR-0016` disetujui.

Status diperbarui menjadi `ACCEPTED` pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang dipertimbangkan

- **Buku besar append-only + proyeksi saldo eventual asinkron:** Throughput tulis teoretis lebih tinggi, tetapi tidak aman untuk checkout POS dan dispensing farmasi akibat pembacaan saldo basi yang memungkinkan overselling atau pengeluaran batch yang kedaluwarsa/habis.
- **Tabel saldo mutabel tanpa buku besar pergerakan:** CRUD sederhana, tetapi tidak dapat diterima untuk ketertelusuran farmasi veteriner, audit selisih stocktake, dan rekonsiliasi keuangan.
- **Perhitungan saldo event-sourced murni saat pembacaan (tanpa tabel `StockBalance`):** Menghilangkan pemeliharaan proyeksi, tetapi agregasi `SUM()` atas jutaan pergerakan menurunkan latensi baca POS/dispensing.

## Konsekuensi

- **Positif:** Konsistensi kuat yang mencegah oversell/over-dispensing; jejak audit penuh yang dapat dibangun ulang dari buku besar; pencarian stok saat ini dalam O(1); checkout multi-item bebas deadlock.
- **Trade-off:** Transaksi tulis menahan kunci tingkat baris singkat pada saldo SKU/batch yang terdampak; memerlukan propagasi `TransactionContext` (`ADR-0001`) agar Pharmacy, Retail, dan Procurement mencatat stok secara atomik bersama dokumen bisnisnya.

## Implikasi keamanan

- Cabut `UPDATE` dan `DELETE` pada `stock_movements` untuk role basis data aplikasi guna mencegah pemalsuan atau penyembunyian penyusutan inventaris/obat.
- Tegakkan `organizationId`, otorisasi gudang-cabang (`ADR-0003`), dan keunikan `idempotencyKey` (`ADR-0013`).
- Stock opname buta (`StockCount`) harus menghilangkan `systemQuantity` dan `variance` dalam respons DTO backend selama penghitungan sedang berlangsung.

## Skalabilitas dan operasional

- Indeks `stock_movements` pada `(organizationId, warehouseId, productVariantId, occurredAt)` dan `(organizationId, referenceType, referenceId)`; indeks `product_batches` pada `(organizationId, productVariantId, expiresAt)` untuk laporan kedaluwarsa FEFO.
- Pekerjaan rekonsiliasi latar belakang berkala mendeteksi penyimpangan proyeksi apa pun; tabel pergerakan mendukung partisi berbasis waktu di masa depan.

## Catatan implementasi

- Seluruh pengurangan stok dispensing Pharmacy harus menyelesaikan `(warehouseId, productVariantId, batchId?, baseUnit)` secara bersih sesuai kandidat `ADR-0015`.
- Tambahkan pengujian integrasi pengurangan stok konkuren & deadlock multi-baris pada Slice 5 dan Slice 6.

## Referensi

- `01-DATA-ARCHITECTURE.md`
- `02-PRISMA-SCHEMA.md`
- `schema.prisma`
- `docs/analysis/ARCHITECTURE_REVIEW.md` (`AR-13`, `AR-14`, `AR-21`, `AR-24`)
- ADR terkait: `ADR-0001`, `ADR-0002`, `ADR-0003`, `ADR-0010`, `ADR-0012`, `ADR-0013`, `ADR-0015`, `ADR-0016`
