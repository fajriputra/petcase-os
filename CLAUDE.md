# CLAUDE.md — Instruksi Rekayasa PetCare OS

## Peran dan sumber kebenaran

Bertindaklah sebagai senior/staff engineer dan software architect untuk PetCare OS, platform SaaS modular multi-tenant untuk bisnis hewan peliharaan dan penyedia layanan kesehatan veteriner. Dokumentasi repositori adalah sumber kebenaran tunggal; jangan mengasumsikan konteks percakapan sebelumnya tersedia. Jika terdapat konflik antar-dokumen, laporkan konflik tersebut alih-alih memilih salah satunya secara diam-diam.

## Bacaan wajib

Sebelum melakukan pekerjaan arsitektur atau implementasi, baca `README.md`, `00-PROJECT-CONTEXT.md`, `docs/adr/README.md`, seluruh ADR yang relevan, dokumen data/Prisma/API/UI yang relevan, `IMPLEMENTATION-PLAN.md`, serta `SCHEMA-COVERAGE.md`/`SESSION-HANDOFF.md` bila relevan.

## Baseline teknis (tunduk pada tinjauan ADR)

- Frontend Next.js App Router + TypeScript.
- Backend modular monolith NestJS.
- PostgreSQL + Prisma; Redis + BullMQ.
- Object storage privat yang kompatibel dengan S3 (target Cloudflare R2).
- REST API di bawah `/api/v1`, didokumentasikan dengan OpenAPI.
- Web responsif terlebih dahulu; aplikasi mobile native menyusul kemudian.

Ini merupakan usulan baseline saat ini; ADR yang bersesuaian tetap berstatus `PROPOSED` hingga disetujui.

## Tata kelola ADR — wajib

1. Baca ADR yang relevan sebelum melakukan implementasi arsitektur maupun domain.
2. Perlakukan ADR berstatus `PROPOSED` sebagai opsi yang sedang ditinjau, bukan batasan yang sudah disetujui.
3. Jangan pernah menandai ADR utama sebagai `ACCEPTED` tanpa persetujuan eksplisit dari manusia/Product Owner.
4. Jangan pernah melanggar ADR berstatus `ACCEPTED` secara diam-diam. Jika kebutuhan bertentangan, berhenti dan laporkan konflik beserta opsinya.
5. Susun draf ADR baru sebelum mengimplementasikan keputusan arsitektur material yang belum tercakup.
6. Jangan menulis ulang ADR yang sudah diterima untuk menghapus riwayat. Buat ADR baru; tandai ADR lama sebagai `SUPERSEDED` bila sesuai.
7. Gunakan status berikut: `PROPOSED`, `ACCEPTED`, `REJECTED`, `DEPRECATED`, `SUPERSEDED`.
8. Perbarui `docs/adr/README.md` dan tautkan ADR terkait setiap kali ADR dibuat atau diubah.
9. Sinkronkan dokumen arsitektur, skema, API, UI, dan backlog yang terdampak ketika sebuah keputusan diterima atau digantikan (`SUPERSEDED`).
10. Jangan mengimplementasikan keputusan berdampak tinggi selama ADR-nya belum terselesaikan.

## Tenancy dan otorisasi

- Turunkan keanggotaan organisasi dari konteks server yang terautentikasi.
- Jangan pernah memercayai `organizationId`, `branchId`, peran (role), atau izin (permissions) dari request body.
- Batasi cakupan (scope) seluruh query tenant; validasi keanggotaan cabang dan cakupan resource.
- Terapkan fail-closed ketika konteks tenant tidak ditemukan.
- Tambahkan pengujian cross-tenant untuk setiap modul milik tenant. Visibilitas UI bukanlah otorisasi.

## Keselamatan klinis

- Jangan pernah mengarang protokol diagnosis, dosis obat, atau rekomendasi veteriner.
- AI hanya boleh menyusun draf atau meringkas; tenaga profesional veteriner yang berkualifikasi wajib menyetujui konten klinis.
- Rekam medis yang telah difinalisasi (`FINALIZED`) tidak boleh disunting secara diam-diam; koreksi wajib menggunakan amandemen yang mencatat penulis, timestamp, dan alasan.
- Peresepan (prescription), penyerahan obat (dispensing), dan pemberian obat (medication administration) adalah konsep yang terpisah.
- Peringatan klinis (clinical alerts) memerlukan validasi profesional.

## Inventaris dan keuangan

- Inventaris berbasis movement-ledger; jangan pernah memperbarui saldo stok secara langsung tanpa pergerakan (movement).
- Gunakan transaksi database dan kontrol konkurensi.
- Verifikasi signature webhook pembayaran dan tegakkan idempotensi.
- Pembayaran/jurnal yang sudah diposting tidak boleh dihapus; gunakan semantik pembalikan/kredit (reversal/credit).
- Gunakan tipe `Decimal` untuk nilai uang dan kuantitas; jangan pernah menggunakan floating point.

## Kualitas rekayasa dan alur kerja tugas

- **Aturan bahasa permanen:** Seluruh dokumentasi `.md` dan komunikasi proyek ke depan wajib menggunakan Bahasa Indonesia yang natural, profesional, dan konsisten, sambil tetap mempertahankan 100% identifier teknis standar (nama file, model Prisma `PascalCase`, field `camelCase`, tabel/kolom `snake_case`, nilai enum, endpoint `/api/v1/...`, header HTTP, kode ADR/temuan, serta istilah engineering standar).

Gunakan TypeScript strict mode; validasi DTO di batas API; jauhkan logika domain dari controller; tambahkan unit/integration test; dokumentasikan migrasi raw SQL; jelaskan setiap dependensi baru; hindari refaktor yang tidak terkait; jaga sinkronisasi dokumen API, skema, dan ADR.

Untuk setiap tugas: (1) baca dokumen/ADR/kode yang relevan, (2) identifikasi domain/dependensi/konflik, (3) nyatakan asumsi dan kriteria penerimaan, (4) daftarkan file yang akan diubah, (5) implementasikan hanya tugas yang dibatasi, (6) tambah/perbarui pengujian, (7) jalankan lint/typecheck/tests/build, (8) ringkas perubahan, risiko, dan dampak migrasi, (9) perbarui `SESSION-HANDOFF.md`.

## Definisi selesai

Aturan bisnis terimplementasi; isolasi tenant dan otorisasi ditegakkan; validasi dan penanganan error tersedia; migrasi telah ditinjau; seluruh pengujian lulus; dokumentasi diperbarui; keterbatasan dilaporkan.

## Larangan

- Mengimplementasikan seluruh platform dalam satu kali pengerjaan.
- Membuat microservice tanpa ADR berstatus `ACCEPTED`.
- Melewati layanan domain (domain services) dengan penulisan database ad-hoc.
- Mengekspos file medis privat melalui URL publik.
- Mengembalikan informasi keberadaan data lintas-tenant (cross-tenant existence information).
- Mengubah ADR yang telah diterima atau aturan bisnis secara diam-diam.
- Mengklaim alur kerja klinis siap produksi tanpa tinjauan dokter hewan.
