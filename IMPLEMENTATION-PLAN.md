# PetCare OS — Alur Kerja Claude Code yang Direkomendasikan

ADR terintegrasi sejak awal. 10 ADR yang ada di paket ini merupakan usulan awal, bukan keputusan yang telah disetujui.

## Fase 0 — Ingesti konteks (tanpa pengkodean)

Baca `CLAUDE.md`, seluruh dokumen konteks, `SCHEMA-COVERAGE.md`, `SESSION-HANDOFF.md`, dan `docs/adr/`. Hasilkan `CONTEXT_SUMMARY.md`, `DOMAIN_MAP.md`, `ARCHITECTURE_REVIEW.md`, `OPEN_QUESTIONS.md`, dan `PROPOSED_ADRS.md`. Identifikasi kontradiksi, entitas yang belum ada, risiko tenant, risiko klinis/keuangan, dependensi, dan asumsi. Jangan memodifikasi kode aplikasi, skema Prisma, atau file migrasi.

## Fase 1 — Tinjauan arsitektur dan analisis kesenjangan (tanpa pengkodean fitur)

Tinjau bounded contexts/kepemilikan domain; isolasi tenant dan cabang termasuk integritas relasional; kelengkapan skema, indeks, constraint, dan konkurensi; batas transaksi/idempotensi; finalisasi/amandemen klinis; ledger inventaris dan posting/pembalikan keuangan; otorisasi/validasi API; alur kerja UX; serta asumsi privasi, audit, penyimpanan, dan regulasi. Klasifikasikan temuan sebagai `BLOCKER`, `HIGH`, `MEDIUM`, atau `LOW`. `schema.prisma` awal belum lengkap untuk produksi; validasi terhadap versi Prisma yang dipilih dan tutup kesenjangan cakupan yang terdokumentasi sebelum menjalankan migrasi produksi.

## Fase 2 — Penyusunan, peninjauan, dan persetujuan ADR

1. Tinjau 10 usulan awal di `docs/adr/`.
2. Claude dapat menyempurnakan usulan dan menambahkan ADR yang belum ada, lengkap dengan penjelasan alternatif dan konsekuensinya.
3. Product Owner/tim meninjau setiap keputusan.
4. Hanya ADR yang disetujui secara eksplisit yang berubah menjadi `ACCEPTED`; usulan yang ditolak menjadi `REJECTED`; usulan yang belum diputuskan tetap `PROPOSED`.
5. Jangan mengimplementasikan keputusan berdampak tinggi yang belum terselesaikan.
6. Catat tanggal persetujuan dan pengambil keputusan hanya jika diketahui; jangan pernah mengarang nama atau persetujuan.

Topik berdampak tinggi meliputi tenancy/isolasi, model organisasi/cabang, immutability rekam klinis, ledger inventaris, posting keuangan, otorisasi, serta penyimpanan/keamanan.

## Fase 3 — Finalisasi arsitektur data dan Prisma

Setelah keputusan data yang relevan berstatus `ACCEPTED`: finalisasi inventaris entitas/ERD; definisikan relasi aman-tenant dan composite constraints; definisikan indeks, perilaku penghapusan (delete behavior), dan retensi; definisikan strategi transaksi/konkurensi; lengkapi dan validasi skema Prisma; identifikasi fitur PostgreSQL yang memerlukan migrasi raw SQL; siapkan rencana migrasi dan pemulihan (recovery plan). Sinkronkan `01-DATA-ARCHITECTURE.md`, `02-PRISMA-SCHEMA.md`, `schema.prisma`, dan ADR yang relevan.

## Fase 4 — Kontrak API

Finalisasi endpoint/kepemilikan resource, DTO/validasi, otorisasi tenant/cabang, transisi status, kode error, transaksi/idempotensi/konkurensi, webhook/event/job, serta OpenAPI/versioning.

## Fase 5 — Spesifikasi UI/UX

Finalisasi arsitektur informasi, navigasi berbasis peran, dashboard/alur kerja, formulir/tabel/dialog, status loading/empty/error/permission, perilaku responsif, aksesibilitas, serta affordance konfirmasi dan audit klinis/keuangan.

## Fase 6 — Backlog pengembangan

Pecah cakupan yang telah disetujui menjadi epic/fitur/story/task. Setiap item memerlukan nilai pengguna (user value), pemilik domain, dependensi, kriteria penerimaan, pertimbangan tenant/otorisasi, skenario pengujian, prioritas/kompleksitas, serta tautan ke ADR/dokumen yang relevan.

## Fase 7 — Fondasi repositori

Siapkan struktur repositori, aplikasi Next.js dan NestJS, TypeScript strict mode, validasi environment, lingkungan pengembangan Docker, PostgreSQL/Redis/Prisma, pipeline lint/typecheck/test/build, endpoint health, logging terstruktur dan penanganan error, serta CI. Belum ada modul bisnis pada fase ini.

## Fase 8 — Implementasi vertical-slice

Urutan yang disarankan:
1. Tenant/identitas: pengguna, organisasi, keanggotaan (membership), cabang, peran/izin (roles/permissions), konteks tenant, audit. Wajibkan pengujian cross-tenant sebelum melanjutkan.
2. Registrasi pelanggan dan pasien.
3. Janji temu (appointment), check-in, dan encounter.
4. Finalisasi encounter, invoice, dan pembayaran.
5. Inventaris: produk, gudang, stok awal, movement ledger, proyeksi saldo, dan stocktake.
6. Farmasi: profil obat, peresepan (prescription), peninjauan (review), pemilihan batch, penyerahan obat parsial (partial dispensing), dan pemberian obat (medication administration).
7. Perluasan ke pengadaan (procurement), POS, perawatan/vaksinasi, bedah, rawat inap, grooming/boarding, laboratorium, keuangan, portal, dan integrasi.

Untuk setiap slice: inspeksi kode, nyatakan rencana/kriteria penerimaan, implementasikan, uji, jalankan lint/typecheck/build, tinjau migrasi, serta perbarui dokumentasi dan serah terima sesi (handoff).

## Fase 9 — Verifikasi dan kesiapan rilis

Jalankan pengujian unit/integrasi/E2E/kontrak; pengujian isolasi tenant dan otorisasi; pengujian konkurensi/idempotensi/webhook duplikat; pengujian migrasi dan backup-recovery; tinjauan keamanan/privasi; pengujian performa/beban (load tests); tinjauan alur kerja veteriner; serta tinjauan regulasi khusus negara, pajak, farmasi, dan privasi oleh tenaga ahli yang berkualifikasi. Jangan melabeli modul sebagai siap produksi sebelum seluruh tinjauan yang relevan lulus.

---

## Prompt 1 — Ingesti konteks awal

```text
Anda adalah staff software architect untuk PetCare OS.

Baca CLAUDE.md, README.md, seluruh dokumen konteks proyek, SCHEMA-COVERAGE.md,
SESSION-HANDOFF.md, dan setiap ADR di docs/adr/.

Jangan memodifikasi kode aplikasi, skema Prisma, migrasi, atau file fitur.

Hasilkan CONTEXT_SUMMARY.md, DOMAIN_MAP.md, ARCHITECTURE_REVIEW.md,
OPEN_QUESTIONS.md, dan PROPOSED_ADRS.md. Tinjau cakupan produk, kepemilikan
domain, isolasi tenant/cabang, model data, API, alur kerja UI, keamanan,
keselamatan klinis, inventaris, keuangan, dan edge case operasional.
Klasifikasikan temuan sebagai BLOCKER/HIGH/MEDIUM/LOW.

Untuk setiap ADR, laporkan status, keputusan, alternatif, konsekuensi, dan
dependensi. Pertahankan ADR yang belum terselesaikan sebagai PROPOSED. Jangan
menandai ADR mana pun sebagai ACCEPTED tanpa persetujuan eksplisit dari Product
Owner. Jangan mengarang protokol klinis, dosis obat, persyaratan regulasi,
nama pengambil keputusan, atau persetujuan.
```

## Prompt 2 — Peninjauan ADR dan persiapan persetujuan

```text
Tinjau docs/adr/ dan hasil tinjauan arsitektur. Untuk setiap ADR yang diusulkan,
validasi konteks/masalah, bandingkan alternatif yang layak, jelaskan konsekuensi
keamanan/integritas data/operasional/skalabilitas, identifikasi dependensi, dan
rekomendasikan ACCEPT / REVISE / REJECT beserta alasannya.
Jangan mengubah ADR mana pun menjadi ACCEPTED. Serahkan keputusan status akhir
kepada Product Owner dan pertahankan pilihan yang belum diputuskan secara
eksplisit.
```

## Prompt 3 — Implementasi milestone yang disetujui

```text
Implementasikan hanya milestone yang disetujui sebagaimana dijelaskan dalam
IMPLEMENTATION-PLAN.md.
Sebelum menulis kode, baca CLAUDE.md, dokumen dan ADR yang relevan, inspeksi
kode/pengujian/migrasi yang ada, periksa konflik terhadap ADR yang berstatus
ACCEPTED, lalu daftarkan file yang akan diubah, rencana implementasi, dan
kriteria penerimaan.
Selama implementasi, patuhi isolasi tenant/cabang, kepemilikan domain, dan ADR
yang berstatus ACCEPTED; validasi input; gunakan transaksi/idempotensi untuk
alur kerja kritis; tambahkan pengujian; jangan mengarang aturan klinis/keuangan
atau mengubah modul yang tidak terkait.
Setelah implementasi, jalankan lint/typecheck/tests/build; laporkan file yang
berubah, dampak migrasi, isu yang belum terselesaikan, dan dampak ADR; perbarui
dokumentasi serta SESSION-HANDOFF.md.
```

## Contoh — keputusan reservasi inventaris baru

Jika suatu kebutuhan memperkenalkan reservasi stok: jelaskan kebutuhan dan alternatifnya; susun draf ADR bernomor berikutnya (mis. `0011-inventory-reservations.md`) dengan status `PROPOSED`; dapatkan persetujuan eksplisit dari Product Owner; tandai `ACCEPTED` hanya setelah disetujui; perbarui arsitektur data/skema/API; buat migrasi; implementasikan API/UI/pengujian; serta perbarui indeks ADR dan serah terima sesi (`SESSION-HANDOFF.md`).
