# ADR-0001: Arsitektur Modular Monolith

- Status: ACCEPTED
- Date: 2026-11-23 (Direvisi & Diterima: 2026-12-16)
- Decision makers: Product Owner
- Supersedes: None
- Superseded by: None

## Konteks

PetCare OS mencakup 14+ domain bisnis dan klinis (Platform Core, Customer, Patient, Scheduling, Clinical, Pharmacy, Inventory, Procurement, Retail/POS, Hospital, Surgery, Finance, Grooming/Boarding, Governance, Notification, Integration) yang disajikan sebagai satu SaaS modular terpadu. Kita harus memutuskan apakah akan memulai dengan satu modular monolith yang dapat di-deploy secara tunggal atau menguraikan domain-domain tersebut menjadi microservices yang di-deploy secara independen sejak hari pertama.

## Masalah

Alur kerja inti PetCare OS memerlukan konsistensi transaksional ACID yang kuat lintas batas domain—seperti konfirmasi dispensing Pharmacy yang secara atomik mencatat pergerakan stok Inventory, serta penyelesaian penjualan POS yang secara atomik mencatat pengurangan stok, invoice, pembayaran, dan outbox event—sekaligus menjaga kecepatan pengiriman (delivery velocity) tetap tinggi dan beban operasional tetap berkelanjutan bagi tim engineering awal. Monolith naif tanpa batas yang ditegakkan akan cepat merosot menjadi tight coupling di atas Prisma client bersama, sedangkan microservices yang terlalu dini memperkenalkan transaksi terdistribusi (Sagas), mode kegagalan jaringan, dan beban infrastruktur yang tinggi.

## Keputusan

Mengadopsi **NestJS Modular Monolith** dengan batas domain yang ditegakkan secara ketat dan basis data PostgreSQL bersama pada tahap awal:

1. **Kepemilikan Modul yang Eksplisit:** Setiap bounded context memiliki layanan domain (domain services), kebijakan (policies), repositori, dan tabel basis datanya sendiri. Penulisan tabel lintas modul melalui `PrismaService` bersama dilarang keras.
2. **Facade Publik & Pelapisan (Layering):** Modul berinteraksi secara sinkron hanya melalui application facade yang diekspor (`Controller -> Application Service -> Domain Policy -> Tenant-Scoped Repository`). Integrasi lintas modul secara asinkron menggunakan Transactional Outbox (`ADR-0010`, `ADR-0013`).
3. **Propagasi Transaksi ACID Lintas Modul:** Menyediakan `TransactionContext` bersama (Unit-of-Work / `AsyncLocalStorage` yang membungkus `Prisma.TransactionClient`) sehingga operasi multi-domain (misalnya, Pharmacy -> Inventory, Retail -> Inventory -> Finance) dieksekusi secara atomik dalam satu transaksi PostgreSQL tanpa mengekspos internal Prisma melintasi antarmuka modul.
4. **Penegakan Batas Otomatis:** Menegakkan aturan ketergantungan modul asiklik (acyclic) dan larangan impor internal melalui analisis statis CI (ESLint module boundaries / tag Nx).
5. **Pemisahan Runtime:** Server API dan background queue worker (`ADR-0010`) berjalan dari basis kode modular yang sama sebagai proses/kontainer runtime yang dapat diskalakan secara independen.
6. **Kriteria Ekstraksi di Masa Depan:** Mengekstrak suatu domain menjadi layanan independen hanya ketika bottleneck penskalaan yang terukur, mandat regulasi/isolasi, atau irama rilis tim yang independen menjustifikasinya, yang diatur oleh ADR baru.

Status diperbarui menjadi `ACCEPTED` pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang dipertimbangkan

- **Microservices sejak hari pertama:** Memberikan isolasi deployment dan basis data secara fisik, tetapi memaksa penggunaan distributed Sagas untuk dispensing/POS/invoicing, melipatgandakan beban operasional/observabilitas, dan memperlambat pengiriman MVP.
- **Monolith tidak terstruktur (folder fitur dengan akses langsung ke Prisma):** Tercepat pada minggu pertama, tetapi dengan cepat menyebabkan ketergantungan sirkular (circular dependencies), terlewatinya invarian bisnis (misalnya, mutasi langsung pada `StockBalance`), dan biaya refaktor yang tinggi.
- **Modular monolith dengan skema PostgreSQL terpisah per modul:** Pemisahan tabel yang lebih kuat, tetapi mempersulit composite tenant foreign keys lintas modul (`Encounter -> Pet`, `Dispensing -> StockMovement`) dan orkestrasi migrasi Prisma.

## Konsekuensi

- **Positif:** Integritas ACID yang kuat lintas Pharmacy/Inventory/Finance; nol latensi jaringan untuk panggilan modul intra-proses; satu pipeline CI/CD tunggal dan pengembangan Docker lokal yang lebih sederhana.
- **Trade-off:** Memerlukan disiplin enkapsulasi repositori, linting batas modul pada CI, dan disiplin ketat seputar penggunaan `TransactionContext`; seluruh modul API berbagi blast radius tingkat proses (dimitigasi dengan memisahkan proses worker).

## Implikasi keamanan

- Proses runtime bersama berarti kerentanan di satu modul (misalnya, SSRF pada Integration atau penguraian file yang tidak aman) dapat memengaruhi modul lain; mitigasi melalui penyaringan egress yang ketat (`ADR-0013`), unggahan presigned langsung ke penyimpanan (`ADR-0007`), dan runtime worker terpisah (`ADR-0010`).
- Panggilan `PrismaService` langsung lintas modul dapat melewati otorisasi domain dan filter tenant; tegakkan repositori bercakupan tenant (`ADR-0002`) dan aturan lint CI yang melarang akses mentah tabel lintas modul.

## Skalabilitas dan operasional

- Kontainer API NestJS yang stateless dapat diskalakan secara horizontal di belakang load balancer; background worker diskalakan secara independen berdasarkan kedalaman antrean (`ADR-0010`).
- Agregasi pembacaan berat (dasbor pemilik multi-cabang, linimasa pasien) harus menggunakan rentang tanggal yang dibatasi, kueri/proyeksi baca khusus, atau read replica seiring pertumbuhan volume agar latensi OLTP klinis/POS tidak terganggu.

## Catatan implementasi

- Tegakkan pemeriksaan lint batas modul monorepo dan NestJS di CI Phase 7 sebelum menulis modul bisnis.
- Dokumentasikan dan pelihara tabel kepemilikan bounded context kanonik di `01-DATA-ARCHITECTURE.md` dan `docs/analysis/DOMAIN_MAP.md`.

## Referensi

- `00-PROJECT-CONTEXT.md`
- `01-DATA-ARCHITECTURE.md`
- `CLAUDE.md`
- `docs/analysis/DOMAIN_MAP.md`
- `docs/analysis/ADR_REVIEW.md`
- ADR terkait: `ADR-0002`, `ADR-0004`, `ADR-0006`, `ADR-0010`, `ADR-0012`, `ADR-0013`
