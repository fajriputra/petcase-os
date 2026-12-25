# Buku Panduan & Skenario QA Testing Lengkap — Pawsnora

Dokumen ini adalah panduan pengujian menyeluruh (*Happy Path*, *Edge Case*, dan *Worst-Case / Security / Failure*) untuk **seluruh 101 halaman rute frontend (+ 6 rute SEO/metadata & 5 redirect URL lama)**, **36 controller backend**, **9 peran sistem**, **3 paket SaaS**, **CMS Pemilik SaaS**, hingga **infrastruktur produksi AWS EC2 + S3**.

Dirancang khusus agar Mas bisa langsung mencentang (`[x]`) satu per satu saat melakukan pengujian mandiri di **localhost** maupun **produksi (`https://pawsnora.com`)**.

---

## Panduan Penggunaan & Legenda Status

| Simbol | Arti |
|---|---|
| `[ ]` | Belum diuji manual oleh Mas |
| `[x]` | Sudah diuji & lulus |
| `[!]` | Ditemukan bug — catat URL, akun uji, langkah reproduksi, screenshot, & header `X-Correlation-Id` |
| `✅ E2E` | Sudah terverifikasi lulus di pengujian Playwright lokal (Batch 1–8) |
| `🧪 LIVE` | Wajib/disarankan diuji manual langsung di browser / sandbox eksternal / server EC2 |

### Standar Kualitas Wajib di Setiap Halaman UI
Setiap kali membuka halaman baru (publik, dashboard bisnis, maupun `/platform`), pastikan 6 hal ini terpenuhi:
1. **100% Bahasa Indonesia** dan **nol token enum mentah ber-underscore (`_`)** di teks/badge/status yang tampil ke pengguna (mis. `RATING TERBAIK`, bukan `RATING_TERBAIK`).
2. **Spasi & responsivitas rapi** di desktop (`1280×720`) maupun mobile (`390×844`) — tidak terlalu renggang, tidak mepet, tanpa overflow horizontal tak terduga.
3. **Input pencarian & filter ke API memakai *debounce*** (~350ms) — tidak spam request per ketikan tombol.
4. **Combobox data panjang** memakai *infinite scroll* (default 10) dan pencarian langsung ke API (*debounced*).
5. **Halaman publik tamu (`GUEST`)** tidak memanggil `/api/v1/me` atau `/api/v1/auth/refresh` (nol error `401`/`403` di DevTools Network).
6. **Tidak ada error merah** di DevTools Console maupun HTTP `>= 500` di DevTools Network.

---

## Bagian 0 — Matriks Akun Uji & Persiapan Lingkungan

### Perintah Seed Data Demo (Idempoten — Aman Dijalankan Berulang)
- **Lokal:** `pnpm --filter @petcare/api prisma:seed:demo`
- **Server EC2:** `./scripts/deploy-ec2.sh demo`
- **Kata sandi seluruh akun demo bisnis & pawrent:** `PetCare#2026`
- **Akun Pemilik SaaS (`SAAS_ADMIN`):** `hellopawsnora@gmail.com` / `PawsnoraAdmin!2026` *(atau sesuai `PLATFORM_ADMIN_EMAIL` & `PLATFORM_ADMIN_PASSWORD` di `.env`)*

### Daftar Lengkap Akun Uji
| Grup | Label | Email | Peran | Cakupan Bisnis / Cabang |
|---|---|---|---|---|
| **Publik** | `GUEST` | *(Tanpa login)* | Pengunjung | Beranda, direktori, toko, booking tamu, pelacak `/portal` |
| **SaaS Owner** | `SAAS_ADMIN` | `hellopawsnora@gmail.com` | `PLATFORM_ADMIN` | `/platform/*` (wajib MFA TOTP) |
| **Bisnis 1 · Pro (ACTIVE)**<br>`klinik-nusantara`<br>*(3 Cabang: `MAIN` Kemang, `BNT` Bintaro, `BDG` Bandung)* | `OWNER_PRO` | `pemilik@demo.petcare.test` | `ORG_OWNER` | Semua 3 cabang |
| | `MGR_PRO` | `manajer.kemang@demo.petcare.test` | `BRANCH_MANAGER` | `MAIN`, `BNT` |
| | `STAFF_VET` | `drh.rina@demo.petcare.test` | `VETERINARIAN` | `MAIN` saja |
| | `NURSE_PRO` | `perawat.kemang@demo.petcare.test` | `VET_NURSE` | `MAIN` saja |
| | `PHARM_PRO` | `apoteker.klinik@demo.petcare.test` | `PHARMACIST` | `MAIN`, `BDG` |
| | `RECEP_PRO` | `resepsionis@demo.petcare.test` | `RECEPTIONIST` | `MAIN`, `BNT` |
| | `STAFF_CASHIER` | `kasir.bintaro@demo.petcare.test` | `CASHIER` | `BNT` saja *(uji batas cabang)* |
| | `GROOM_PRO` | `groomer.bandung@demo.petcare.test` | `GROOMER` | `BDG` saja |
| **Bisnis 2 · Enterprise (ACTIVE)**<br>`rs-hewan-sentosa`<br>*(3 Cabang: `JKT-PST` Menteng, `SBY-TMR` Surabaya, `DPS-SNR` Bali WITA)* | `OWNER_RS` | `direktur@rs-sentosa.test` | `ORG_OWNER` | Semua 3 cabang |
| | `MGR_RS` | `manajer.sby@rs-sentosa.test` | `BRANCH_MANAGER` | `SBY-TMR` saja |
| | `VET_RS` | `drh.bedah@rs-sentosa.test` | `VETERINARIAN` | `JKT-PST`, `SBY-TMR` |
| | `ICU_RS` | `perawat.icu@rs-sentosa.test` | `VET_NURSE` | `JKT-PST` saja |
| | `PHARM_RS` | `apoteker.rs@rs-sentosa.test` | `PHARMACIST` | Semua 3 cabang |
| | `INV_RS` | `gudang.rs@rs-sentosa.test` | `INVENTORY_MANAGER` | Semua 3 cabang |
| | `CASH_RS` | `kasir.rs@rs-sentosa.test` | `CASHIER` | `JKT-PST` saja |
| | `RECEP_RS` | `resepsionis.bali@rs-sentosa.test` | `RECEPTIONIST` | `DPS-SNR` saja *(zona WITA)* |
| **Bisnis 3 · Starter (ACTIVE)**<br>`meow-woof-petshop`<br>*(1 Cabang: `JKT-PIK`, maks 1 cabang & 5 staf)* | `OWNER_STARTER` | `owner@meowwoof.test` | `ORG_OWNER` | `JKT-PIK` |
| | `CASH_STARTER` | `kasir@meowwoof.test` | `CASHIER` | `JKT-PIK` |
| | `GROOM_STARTER` | `groomer@meowwoof.test` | `GROOMER` | `JKT-PIK` |
| | `INV_STARTER` | `inventaris@meowwoof.test` | `INVENTORY_MANAGER` | `JKT-PIK` |
| **Bisnis 4 · Trial 14 Hari**<br>`pawtopia-hotel`<br>*(2 Cabang: `YGY-SLM` Sleman, `SMG-TGH` Semarang)* | `OWNER_TRIAL` | `owner@pawtopia.test` | `ORG_OWNER` | `YGY-SLM`, `SMG-TGH` |
| | `MGR_TRIAL` | `manajer@pawtopia.test` | `BRANCH_MANAGER` | `YGY-SLM`, `SMG-TGH` |
| | `GROOM_TRIAL` | `groomer.jogja@pawtopia.test` | `GROOMER` | `YGY-SLM` saja |
| | `CASH_TRIAL` | `kasir.semarang@pawtopia.test` | `CASHIER` | `SMG-TGH` saja |
| **Pawrent (`PORTAL_CUSTOMER`)** | `PAWRENT_1` | `nadia.pawrent@demo.petcare.test` | Pemilik Hewan | `+6281390000001` — Mochi & Ciko (`klinik-nusantara` Gold, `meow-woof-petshop` Silver) |
| | `PAWRENT_2` | `dimas.pawrent@demo.petcare.test` | Pemilik Hewan | `+6281390000002` — Bruno & Luna (`rs-hewan-sentosa` Platinum, `pawtopia-hotel` Bronze) |

---

# ZONA A — SISI PUBLIK, SEO, DIREKTORI, STOREFRONT & PORTAL PAWRENT

## Modul 1 — Beranda, Halaman Informasi, Redirect & SEO Teknis
**Rute:** `/`, `/app`, `/about`, `/help`, `/privacy`, `/terms`, `/robots.txt`, `/sitemap.xml`, `/opengraph-image`, `/stores/[orgSlug]/[branchCode]/opengraph-image`, `/icon`, `/manifest.webmanifest`, serta redirect lama `/aplikasi`, `/bantuan`, `/hapus-akun`, `/tentang`, `/toko/[orgSlug]/[branchCode]`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **PUB-01** | `✅ E2E` | Buka `/` sebagai `GUEST`. Cek hero, logo Pawsnora, bagian cabang terdekat, 3 kartu harga paket, toggle **Bayar Bulanan ↔ Bayar Tahunan** (hemat 2 bulan), tabel perbandingan 13 baris, dan badge channel Midtrans — semua sesuai data live dari CMS (`/public/cms/site-config`). | Ubah harga/kuota paket atau nonaktifkan 1 channel Midtrans di `/platform/cms` lalu refresh `/` → harga & badge langsung berubah otomatis tanpa deploy ulang. | Matikan API backend sejenak lalu buka `/` → halaman tetap merender mulus memakai fallback tanpa 500 atau React Hydration Error. |
| `[ ]` | **PUB-02** | `✅ E2E` | Uji klik 3 tombol CTA harga di `/` (**Pilih Starter**, **Mulai Uji Coba 14 Hari — Klinik Pro**, **Pilih Rumah Sakit & Jaringan**) saat toggle Tahunan aktif → diarahkan ke `/auth/register?plan=...&billing=YEARLY` dan banner paket terpilih tampil. | Tutup tab, buka `/auth/register` ulang tanpa query string → intent paket dari `localStorage` tetap diingat sampai onboarding selesai. | Kirim query acak `/auth/register?plan=PAKET_PALSU&billing=HARI` → dinormalisasi aman tanpa crash/error JS. |
| `[ ]` | **PUB-03** | `✅ E2E` | Buka `/about`, `/help`, `/app`, `/privacy`, `/terms`, serta Footer di seluruh halaman publik → teks profil, email dukungan, WhatsApp, jam layanan, FAQ (klik buka/tutup satuan & **Buka/Tutup Semua**) seluruhnya tampil dinamis. | Cek seluruh link internal & link redirect lama: `/aplikasi` → `/app`, `/bantuan` → `/help`, `/hapus-akun` → `/account-deletion`, `/tentang` → `/about`, `/toko/klinik-nusantara/MAIN` → `/stores/klinik-nusantara/MAIN`. | Buka URL tidak dikenal `/halaman-ngawur-404` → tampil halaman 404 kustom rapi (bukan 500) dengan tombol kembali ke beranda. |
| `[ ]` | **PUB-04** | `✅ E2E` `🧪 LIVE` | Buka `/robots.txt` (memblokir `/org/`, `/platform`, `/select-org`, `/auth/`, `/me/`, `/portal`, `/api/`), `/sitemap.xml` (hanya memuat cabang `is_listed=true`, kota aktif, dan artikel tayang), `/opengraph-image` (PNG 1200×630), dan `/manifest.webmanifest`. | Uji URL halaman cabang & artikel di **Google Rich Results Test** / WhatsApp link preview (`🧪 LIVE`) → valid `VeterinaryCare`/`PetStore` + `AggregateRating` bintang + `BreadcrumbList` + `Article` + `FAQPage`. | Pastikan cabang dengan `is_listed=false` dan artikel CMS berstatus `Draf` **TIDAK PERNAH** muncul di `/sitemap.xml`. |
| `[ ]` | **PUB-05** | `✅ E2E` | Buka DevTools Network (Clear) sebagai `GUEST`, lalu navigasi `/` → `/discover` → `/stores/klinik-nusantara/MAIN` → kembali ke `/discover` → `/account-deletion`. | Periksa tab Network: **0 panggilan** ke `/api/v1/me` atau `/api/v1/auth/refresh`, tidak ada `401`/`403` berulang, dan `/api/v1/public/branches/...` selalu `200 OK`. | Pasang cookie sampah `pc_csrf=abc` lalu akses `/account-deletion` → jika 401 terjadi, ditangani rapi menampilkan tombol **Masuk ke Akun Anda** tanpa crash/hydration mismatch. |

---

## Modul 2 — Direktori Lokasi, Peta Interaktif, Produk Global, IGD 24 Jam & Panduan
**Rute:** `/discover`, `/discover/[city]`, `/discover/[city]/[category]`, `/discover/products`, `/emergency`, `/guides`, `/guides/[slug]`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **DIR-01** | `✅ E2E` | Buka `/discover`. Uji filter Wilayah Berjenjang (Provinsi → Kota → Kecamatan → Kelurahan), filter kategori layanan, filter rating/IGD/24 Jam, dan ketik cepat di kolom pencarian (pastikan hit API ter-debounce 350ms). | Pilih Provinsi → Kota → Kecamatan → lalu ganti Provinsi ke provinsi lain → Kota/Kecamatan/Kelurahan otomatis di-reset agar tidak terjadi kombinasi filter mustahil. | Ketik karakter aneh `'; DROP TABLE branches;--` atau `<script>alert(1)</script>` di kolom search → ter-escape aman, respon `200` (hasil kosong), nol SQL/XSS error. |
| `[ ]` | **DIR-02** | `✅ E2E` `🧪 LIVE` | Klik **Gunakan lokasi saya** (izinkan GPS) → cabang terurut berdasarkan jarak km, peta interaktif responsif penuh (width 100% wrapper), daftar kanan scrollable dengan *infinite scroll* (8 item/batch), dan daftar kartu bawah terpaginasi (default 4, bisa ubah 4/8/12/20). | Klik **Refresh (`F5`)** atau pindah ke `/guides` lalu kembali ke `/discover` → status GPS, koordinat, dan filter radius tetap persisten otomatis tanpa perlu klik ulang. | Tolak izin lokasi GPS di browser → tampil pesan ramah, daftar tetap tampil penuh, dan filter kota manual tetap bekerja 100%. |
| `[ ]` | **DIR-03** | `✅ E2E` | Klik chip kota aktif di bawah direktori (menampilkan jumlah cabang live, mis. `/discover/kota-jakarta-selatan`), lalu klik chip kategori (`/discover/kota-jakarta-selatan/klinik-hewan`, `petshop`, `grooming`, `pet-hotel`, `igd-24-jam`). | Cek `<title>`, meta description, canonical URL, dan H1 berubah sesuai kota + kategori untuk ranking SEO lokal. | Buka `/discover/kota-khayalan-999` atau `/discover/jakarta/kategori-ngawur` → tidak 500; tampil Empty State informatif + daftar kota aktif. |
| `[ ]` | **DIR-04** | `✅ E2E` | Buka `/discover/products`. Cari produk berdasarkan nama/SKU, filter kota, dan klik salah satu produk menuju toko cabang terkait. | Muat ulang dalam <90 detik untuk memverifikasi respons cepat; lalu matikan `accepts_ecommerce` pada cabang di dashboard → produk cabang tsb segera hilang dari `/discover/products`. | Cari kata kunci yang tidak ada → Empty State bersih tanpa error. |
| `[ ]` | **DIR-05** | `✅ E2E` | Buka `/emergency`. Verifikasi hanya cabang dengan `is_emergency_ready=true` (mis. Kemang Utama, RS Sentosa Menteng/Surabaya/Bali, Dago Bandung) yang tampil, dengan tombol **Hubungi IGD (`tel:`)** dan **Rute Google Maps**. | Aktifkan GPS → urutan otomatis dari IGD terdekat dalam km. | Jika seluruh cabang IGD di luar radius pilihan → tetap menampilkan alternatif IGD terdekat / pesan darurat yang jelas. |
| `[ ]` | **DIR-06** | `✅ E2E` | Buka `/guides`, filter berdasarkan kategori, buka `/guides/[slug]`. Cek atribusi **Dokter Hewan Mitra** (link profil cabang), daftar poin checklist, FAQ terstruktur, artikel terkait, & rekomendasi cabang terdekat. | Buat artikel baru di `/platform/cms` dengan status `Tayang` → langsung tampil di `/guides` & `/guides/[slug]`; ubah ke `Draf` → langsung hilang dari `/guides` & `/guides/[slug]` mengembalikan 404. | Buka `/guides/slug-tidak-ada` → mengembalikan halaman 404 rapi tanpa 500. |

---

## Modul 3 — Etalase Cabang Publik, Toko Online, Booking 24/7 & Ulasan Terverifikasi
**Rute:** `/stores/[orgSlug]/[branchCode]`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **STR-01** | `✅ E2E` | Buka `/stores/klinik-nusantara/MAIN` & `/stores/klinik-nusantara/BNT`. Verifikasi breadcrumb menampilkan **Nama Klinik — Nama Cabang** (bukan `BNT`), galeri foto multi-sisi (klik perbesar lightbox), video embed, jam operasional 7 hari, promo voucher aktif (klik salin kode), & peta rute Google Maps. | Buka cabang yang belum punya foto/video/promo → bagian kosong disembunyikan rapi tanpa gambar rusak. | Buka cabang dengan `is_listed=false` atau slug/kode palsu (`/stores/klinik-nusantara/RAHASIA`) → 404 (tidak membocorkan cabang privat). |
| `[ ]` | **STR-02** | `✅ E2E` `🧪 LIVE` | Di Tab **Toko Online**, tambah ≥2 produk ke keranjang, ubah qty `+`/`-`, pilih metode pengiriman (Ambil di Toko / Kurir Internal / Kurir Pihak Ketiga Biteship), isi alamat & wilayah tujuan Indonesia (dengan kode area Biteship). Cek ongkir di preview **sama persis** dengan `shipping_fee` setelah order dibuat. | Refresh browser (`F5`) sebelum checkout → isi keranjang tetap persisten per cabang; pindah ke cabang lain → keranjang terpisah per cabang (tidak tercampur). | Simulasikan Biteship down/key kosong (`🧪 LIVE`) → checkout tetap berjalan mulus memakai tarif estimasi fallback cabang (tidak memblokir penjualan). |
| `[ ]` | **STR-03** | `✅ E2E` `🧪 LIVE` | Uji 3 variasi konfigurasi metode bayar cabang:<br>1. Cabang punya Midtrans → tampil **QRIS Dinamis**.<br>2. Cabang hanya unggah QRIS Statis → tampil **QRIS Statis**.<br>3. Cabang belum pasang keduanya → hanya tampil **Bayar di Lokasi / Saat Terima**. | Cek saat checkout `QRIS_STATIC` berhasil → langsung tampil gambar QRIS cabang + nominal + form unggah bukti transfer di kartu sukses order. | Tembak langsung `POST /api/v1/public/storefront/orders` memaksa `payment_method: "QRIS_DYNAMIC"` pada cabang tanpa Midtrans → ditolak backend `422`. |
| `[ ]` | **STR-04** | `✅ E2E` `🧪 LIVE` | Setelah checkout `QRIS_STATIC`, unggah foto bukti bayar JPG/PNG/WebP + catatan pengirim dari kartu sukses order, lalu coba ganti bukti bayar melalui pelacak `/portal` sebelum dikonfirmasi lunas. | Unggah foto berukuran 3–4 MB → lolos tanpa error `413 Payload Too Large` (Caddy & API limit memadai). | 1. Unggah file > 5 MB → ditolak FE & BE.<br>2. Rename file `.svg` berisi `<script>` / `.exe` menjadi `.jpg` lalu upload → ditolak *magic-byte validation* (`422`).<br>3. Upload bukti bayar saat order sudah `PAID` / `CANCELLED` → ditolak `422`. |
| `[ ]` | **STR-05** | `🧪 LIVE` | Buat order `QRIS_DYNAMIC` tanpa dibayar → cek stok masuk `stock_reservations` di dashboard. Tunggu >60 menit (atau jalankan worker) → status berubah `CANCELLED` & reservasi stok dilepas otomatis. | Pastikan order `QRIS_STATIC` yang sudah unggah bukti bayar dan order `PAY_ON_DELIVERY` **tidak** ikut dibatalkan otomatis setelah 60 menit. | Pesan qty melebihi stok tersedia → ditolak `422 INSUFFICIENT_STOCK` tanpa mengurangi/mengunci stok. |
| `[ ]` | **STR-06** | `✅ E2E` | Buka Tab **Booking Layanan**, pilih layanan cabang (harga tampil), pilih spesies dari Combobox Master Spesies (`/public/species`), pilih tanggal/jam, isi data pemilik & hewan → terima kode `BKG-...`. | Uji booking saat sudah login sebagai `PAWRENT_1` → data nama/telepon/email terisi rapi dan langsung muncul di `/portal`. | Nonaktifkan `accepts_online_booking` pada cabang → tab tampil Empty State & `POST /public/bookings` ditolak `422`. |
| `[ ]` | **STR-07** | `✅ E2E` | Buka Tab **Ulasan**. (1) Kirim ulasan dengan kode `ORD-...`/`BKG-...`/struk asli → lencana **Terverifikasi**. (2) Kirim tanpa kode → lencana **Ulasan Pengunjung**. Cek rating rata-rata cabang langsung ter-update. | Gunakan kode `ORD-...` / `BKG-...` yang sama 2× → ditolak `409 CONFLICT`. | 1. Kode palsu `ORD-PALSU` → ditolak `422`.<br>2. Manipulasi API kirim `verified_source_type: "ONLINE_ORDER"` tanpa kode → dipaksa server jadi `UNVERIFIED_VISITOR`.<br>3. Tamu sama kirim ulasan tanpa kode 2× dalam 24 jam → `409`.<br>4. Spam 6× dalam 5 menit dari 1 IP → `429 RATE_LIMITED` + header `Retry-After`. |

---

## Modul 4 — Portal Pemilik Hewan, Privasi UU PDP & Kesiapan Mobile App API
**Rute:** `/portal`, `/account-deletion`, API `POST /auth/login` (`transport: "BEARER"`), `/me/devices`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **PRT-01** | `✅ E2E` | Buka `/portal` sebagai `GUEST` (tanpa login). Lacak nomor pesanan `ORD-...` (tampil status, timeline kurir, & form upload bukti bayar jika `QRIS_STATIC` pending) dan lacak kode booking `BKG-...`. | Lacak order yang sudah `SHIPPED` → tampil nomor resi & riwayat tracking kurir. | Masukkan nomor pesanan/booking acak `ORD-000000` → pesan error ramah tanpa membocorkan informasi order milik orang lain. |
| `[ ]` | **PRT-02** | `✅ E2E` | Login sebagai `PAWRENT_1` (`nadia.pawrent@demo.petcare.test`) → buka `/portal`. Cek semua tab: **Ringkasan & Tautkan HP**, **Buku Vaksin & Kunjungan Dokter (Health Passport)**, **Pesanan & Booking Saya**, **Grooming & Foto Pet Hotel Live**, **Kartu Member QR (`PCO-MBR-...`) & Poin**, serta **Chat & Tele-Triage Cabang**. | Uji tombol **Tautkan Nomor HP** dengan akun pawrent baru yang nomornya belum terdaftar di klinik manapun → tampil Empty State ramah dengan CTA menuju `/discover`. | Pastikan stream SSE `GET /api/v1/realtime/portal-stream` mengembalikan `200` (bukan `403`) dan menerima notifikasi realtime saat staf membalas chat atau memperbarui progres grooming. |
| `[ ]` | **PRT-03** | `✅ E2E` | Di tab Pesanan/Booking selesai di `/portal`, klik **Beri Ulasan** → kirim ulasan terverifikasi. Lalu di tab **Chat & Tele-Triage Cabang**, kirim pesan teks + unggah foto ke cabang dan terima balasan staf secara realtime. | Kirim ulasan kedua kali untuk transaksi sama dari `/portal` → ditolak `409 CONFLICT`. | Unggah file non-gambar ke chat portal → ditolak validasi ukuran & tipe file. |
| `[ ]` | **PRT-04** | `✅ E2E` | Uji API Mobile App (Postman/curl): `POST /api/v1/auth/login` dengan `{ email, password, transport: "BEARER" }` → panggil `GET /api/v1/me` dengan `Authorization: Bearer <token>` (tanpa `X-CSRF-Token`, pastikan `transport === "BEARER"`), lakukan `POST /api/v1/auth/refresh` (body `refresh_token`), lalu `POST`/`GET`/`DELETE /api/v1/me/devices` untuk `ANDROID`/`FCM` & `IOS`/`APNS`. | Daftarkan token push yang sama 2× oleh user sama → idempoten (update `last_seen_at`, bukan error duplikat). | **Refresh Token Replay Attack:** Pakai ulang `refresh_token` lama yang sudah dirotasi → seluruh rantai sesi langsung dicabut (`401 SESSION_REVOKED`). |
| `[ ]` | **PRT-05** | `✅ E2E` | Login akun uji disposable → buka `/account-deletion` → isi alasan → klik **Ajukan Penghapusan Akun** → konfirmasi dialog → status berubah **Menunggu Masa Tenggang 14 Hari** → klik **Batalkan Permintaan** → status kembali normal. | Buka `/account-deletion` tanpa login (`GUEST`) → tidak memanggil `/me/account-deletion` (`0` error `401`) dan menampilkan CTA **Masuk ke Akun Anda**. | Coba ajukan penghapusan akun 2× saat permintaan sudah aktif → ditolak bersih (tidak menggandakan jadwal purge). |

---

# ZONA B — AUTENTIKASI, KEAMANAN AKUN, ONBOARDING & LANGGANAN SAAS

## Modul 5 — Autentikasi, OAuth Google, Passkey WebAuthn & MFA TOTP
**Rute:** `/auth/register`, `/auth/login`, `/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/google/callback`, `/me/security`, `/select-org`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **AUT-01** | `✅ E2E` `🧪 LIVE` | Buka `/auth/register`: uji daftar **Pemilik Bisnis** (diarahkan ke `/onboarding`) dan daftar **Pemilik Hewan** (diarahkan ke `/portal`). Uji klik link verifikasi email (`/auth/verify-email?token=...`, `🧪 LIVE`), lalu uji `/auth/forgot-password` → `/auth/reset-password?token=...` → login dengan sandi baru. | Daftar dengan email yang sudah terdaftar → tampil pesan inline + tautan ke Login & Lupa Sandi (tidak 500). | 1. Pakai token verifikasi/reset kedaluwarsa atau dipakai 2× → ditolak `VERIFICATION_TOKEN_INVALID`.<br>2. Coba login dengan password lama setelah reset → `401`.<br>3. Coba login salah password 5–10× berturut-turut → **Progressive Lockout** aktif (`423`/`429`). |
| `[ ]` | **AUT-02** | `🧪 LIVE` | Uji **Lanjutkan dengan Google** di `/auth/login` & `/auth/register` pada domain live (`https://pawsnora.com` — baik akun baru maupun akun lama). Di `/me/security`, klik **Tambah Passkey** (biometrik perangkat) → logout → login 1-klik **Masuk dengan Passkey** → hapus Passkey. | Uji klik **Masuk pakai Email OTP** di `/auth/login` (`🧪 LIVE`) → masukkan kode 6 digit dari email → berhasil masuk. | Manipulasi `state` atau `code` pada URL `/auth/google/callback?code=palsu&state=palsu` → ditolak aman dan dikembalikan ke `/auth/login` dengan pesan jelas. |
| `[ ]` | **AUT-03** | `✅ E2E` `🧪 LIVE` | Login → buka `/me/security` → klik **Aktifkan MFA TOTP** → muncul **QR Code**, kunci manual Base32, dan daftar **Kode Pemulihan Darurat** → pindai di Google Authenticator / Authy → input 6 digit → klik **Konfirmasi & Aktifkan** → badge berubah **MFA TOTP Aktif** & sesi langsung ter-upgrade `mfa_verified: true`. Logout & login ulang → wajib melewati form kode 6 digit MFA. | Uji masuk memakai 1 **Recovery Code** → berhasil 1×, dan recovery code yang sama tidak bisa dipakai kedua kalinya. Cek tombol Kembali di `/me/security` mengarah tepat ke `/platform` (Admin SaaS), `/portal` (Pawrent), atau `/select-org` (Staf). | Masukkan kode TOTP salah (`000000`) → ditolak `422` tanpa mengaktifkan MFA. Klik submit login sangat cepat saat halaman baru dibuka → tombol terkunci hingga React terhidrasi sehingga password tidak pernah bocor ke URL `GET ?email=...&password=...`. |
| `[ ]` | **AUT-04** | `✅ E2E` | Saat sudah login sebagai staf, coba buka `/auth/login` atau `/auth/register` → Guest Guard otomatis mengalihkan ke workspace. Buka `/select-org?chosen=1` → cek seluruh bisnis yang diikuti & klik pindah bisnis. | Login dengan 1 akun yang punya akses >1 bisnis (atau buat bisnis ke-2) → `/select-org` menampilkan pilihan bisnis dengan badge paket & peran masing-masing. | Kirim request mutasi (`POST`/`PATCH`/`DELETE`) memakai cookie sesi `pc_access` **TANPA** header `X-CSRF-Token` atau dari `Origin` asing → ditolak keras `403 CSRF_TOKEN_INVALID`. |

---

## Modul 6 — Onboarding, Uji Coba 14 Hari, Checkout Midtrans & Upgrade/Downgrade Paket
**Rute:** `/onboarding`, `/org/[orgSlug]/settings/subscription`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **BIL-01** | `✅ E2E` | Akun baru masuk `/onboarding` → pilih tipe bisnis (Petshop/Grooming/Klinik/RS/Hotel/Campuran), pilih paket uji coba (`Starter`/`Pro`/`RS`), isi nama bisnis, pilih kota dari Combobox Indonesia (cari ketik), buka **Ubah otomatis** (slug, cabang, negara, zona waktu, mata uang) → klik **Buat bisnis & mulai uji coba 14 hari** → langsung masuk dashboard dengan banner Trial 14 Hari aktif, 7 hari jam buka, dan 9 peran staf siap pakai. | Kembali ke `/onboarding` dengan akun yang SAMA untuk membuat bisnis ke-2 → muncul banner **Anti-Abuse** (*uji coba 14 hari berlaku 1× untuk bisnis pertama*), bisnis ke-2 langsung diarahkan ke `/settings/subscription` untuk pembayaran Midtrans (tanpa trial gratis kedua). | Isi slug bisnis yang sudah dipakai tenant lain (mis. `klinik-nusantara`) → API `409`, panel pengaturan lanjutan terbuka otomatis & menyorot kolom slug. |
| `[ ]` | **BIL-02** | `🧪 LIVE` `✅ E2E` | Buka `/org/[slug]/settings/subscription`. Cek panel **Checkout Langganan Pawsnora** memiliki 3 kolom penuh (Paket, Siklus Bulanan/Tahunan, Metode Pembayaran Midtrans dinamis tanpa kolom Penyedia Gateway). Terbitkan tagihan untuk **QRIS** (gambar QR), **GoPay** (QR + tombol Buka Aplikasi GoPay), **ShopeePay**, **VA Mandiri** (1 nomor VA langsung tanpa pecah bill code/key), **VA BCA/BNI/BRI/Permata/CIMB**, dan **Alfamart/Indomaret**. Uji expand/collapse instruksi & tombol salin. | Saat ada tagihan `PENDING`, ubah pilihan paket/siklus/metode → tombol berubah **Batalkan Tagihan Lama & Terbitkan Baru** → klik → tagihan lama otomatis dibatalkan di Midtrans & tagihan baru terbit. Uji klik tombol **Batalkan Tagihan** → status menjadi `Cancelled`. | 1. Bayar di **Sandbox Midtrans** (GoPay `_blank` / VA / QRIS) → kembali ke tab browser → rekonsiliasi otomatis (atau via webhook SSE) langsung mengubah status ke `ACTIVE`, keluar dari layar instruksi, & memunculkan toast *Settlement* tanpa polling 5 detik.<br>2. Biarkan countdown timer mencapai `00:00` → otomatis `Expired` & dibatalkan di Midtrans. |
| `[ ]` | **BIL-03** | `🧪 LIVE` | Login `OWNER_STARTER` (`meow-woof-petshop` · `ACTIVE` di Starter). Buka `/settings/subscription`, klik **Upgrade via Checkout** pada `Klinik Hewan Pro` → cek estimasi **Potongan Kredit Prorata** sisa hari aktif tampil otomatis → lunasi di Sandbox Midtrans → paket langsung aktif, kuota cabang naik jadi 3, & menu Klinis/Farmasi/Lab/Webhook otomatis muncul di sidebar secara realtime. | Cek panel **Riwayat Tagihan & Kuitansi** → tagihan lunas menampilkan tombol **Kuitansi PDF** (`SETTLEMENT`), tagihan lain menampilkan **Invoice PDF** (bebas label mentah `CLINIC_PRO`). | Tembak langsung API `POST /subscription/change-plan` untuk upgrade dari Starter ke Pro tanpa bayar → ditolak backend `402`/`422 PAYMENT_REQUIRED_FOR_UPGRADE`. |
| `[ ]` | **BIL-04** | `✅ E2E` `🧪 LIVE` | Login `OWNER_PRO` (`klinik-nusantara`, 3 cabang aktif, `MAIN` = Cabang Utama). Klik **Downgrade Paket** pada Starter → dialog menampilkan 2 opsi: **Terapkan Sekarang** vs **Jadwalkan di Akhir Periode**, lengkap dengan pratinjau cabang yang akan dinonaktifkan & modul yang akan ditutup.<br>• Uji **Jadwalkan di Akhir Periode** → muncul banner kuning jadwal → klik **Batalkan Jadwal Downgrade**.<br>• *(Pada akun uji disposable berbayar aktif dengan 2 cabang)* Uji **Terapkan Sekarang** → cabang non-utama otomatis nonaktif, Cabang Utama tetap aktif, dan modul Klinis/Lab/Farmasi langsung hilang dari sidebar & matrix RBAC. | Login `OWNER_STARTER` (`meow-woof-petshop`) → coba buka langsung URL `/org/meow-woof-petshop/clinical/encounters`, `/pharmacy`, `/laboratory`, atau `/hospital` → tampil halaman **Modul Terkunci** + CTA upgrade, dan API mengembalikan `403 ENTITLEMENT_REQUIRED`. | Saat kuota cabang 1/1 (Starter), coba tambah cabang baru di `/settings/branches/new` → ditolak batas kuota paket. |
| `[ ]` | **BIL-05** | `🧪 LIVE` | Uji siklus worker langganan: tagihan H-3 & H-1 jatuh tempo mengirim notifikasi pengingat tanpa duplikasi; lewat jatuh tempo masuk `PAST_DUE` (banner masa tenggang 7 hari); lewat masa tenggang masuk `SUSPENDED` (banner merah). | Saat berstatus `SUSPENDED`, buka rekam medis historis, daftar faktur, & halaman `/settings/subscription` → **tetap bisa dibaca & diekspor** (jaminan perlindungan data 365 hari) serta bisa melakukan checkout untuk aktif kembali. | Saat `SUSPENDED`, coba buat transaksi POS / janji temu / resep baru → ditolak keras `403 SUBSCRIPTION_SUSPENDED`. |

---

# ZONA C — DASHBOARD BISNIS OPERASIONAL HARIAN

## Modul 7 — Dashboard Cabang, Ringkasan Multi-Cabang & Live Chat
**Rute:** `/org/[orgSlug]/dashboard`, `/org/[orgSlug]/overview`, `/org/[orgSlug]/chat`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **DSH-01** | `✅ E2E` | Login `OWNER_PRO` → buka `/org/klinik-nusantara/dashboard`. Cek KPI hari ini, antrean, stok menipis, lalu ganti **Cabang aktif** di header (`Kemang Utama` → `Bintaro` → `Bandung`) → seluruh data & query `?branch=` langsung berpindah cabang. | Login `OWNER_TRIAL` (`pawtopia-hotel`) → cek banner biru **Uji Coba Gratis 14 Hari** + sisa hari + tombol **Aktifkan Paket** tampil di atas dashboard. | Login `STAFF_CASHIER` (`kasir.bintaro@demo.petcare.test`, akses `BNT` saja) → paksa ubah URL menjadi `?branch=MAIN` → ditolak isolasi cabang & dikembalikan ke `BNT`. |
| `[ ]` | **DSH-02** | `✅ E2E` | Buka `/org/klinik-nusantara/overview` dengan `OWNER_PRO` → cek ringkasan performa komparatif lintas 3 cabang (omzet, kunjungan, stok). | Buka `/org/rs-hewan-sentosa/overview` dengan `OWNER_RS` → cek cabang lintas zona waktu (WIB & WITA Bali). | Login `STAFF_CASHIER` atau `GROOM_PRO` (tanpa izin `org.settings.read`) → menu Ringkasan Multi-Cabang tersembunyi & akses URL langsung diblokir. |
| `[ ]` | **DSH-03** | `✅ E2E` `🧪 LIVE` | Buka `/org/klinik-nusantara/chat`. Pilih percakapan dari `PAWRENT_1`, kirim balasan teks, klik ikon kamera untuk unggah lampiran foto (≤5 MB), lalu tandai status selesai / buka kembali. | Buka 2 jendela browser berdampingan (`PAWRENT_1` di `/portal` & `OWNER_PRO` di `/chat`) → pesan masuk muncul realtime tanpa refresh halaman. | Putuskan koneksi internet 5 detik lalu sambungkan kembali → SSE otomatis reconnect tanpa pesan ganda. Upload file >5 MB atau bukan gambar → ditolak toast error. |

---

## Modul 8 — CRM Pelanggan & Pasien 360
**Rute:** `/org/[orgSlug]/customers`, `/new`, `/[customerId]/edit`, `/org/[orgSlug]/patients`, `/new`, `/[petId]`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **CRM-01** | `✅ E2E` `🧪 LIVE` | Di `/customers`, klik **Pelanggan baru** (`/customers/new`) → isi nama, telepon, email, pilih wilayah Indonesia berjenjang (`IndonesiaRegionFields` termasuk Biteship Area) → Simpan. Cari pelanggan via kotak search (debounced), klik **Ubah** (`/customers/[id]/edit`), perbarui nomor HP/alamat → Simpan. | Uji tombol **Anonimisasi UU PDP** pada pelanggan uji disposable → nama/telepon/email/alamat disamarkan permanen, sementara riwayat transaksi & data medis historis tetap utuh. | Submit form kosong atau email/nomor HP tidak valid → validasi inline Zod tampil rapi tanpa request 400 tak perlu. |
| `[ ]` | **CRM-02** | `✅ E2E` | Di `/patients`, klik **Pasien baru** (`/patients/new`) → pilih pemilik (combobox async), spesies, ras (terfilter sesuai spesies), nama anabul, tanggal lahir, jenis kelamin, mikrochip → Simpan. Buka detail **Pasien 360** (`/patients/[petId]`) dan uji semua tab: **Ringkasan (Alergi & Kondisi Kronis)**, **Berat Badan**, **Kepemilikan** (tambah co-owner / transfer pemilik), & **Linimasa Lintas Cabang**. | Tambah catatan alergi obat (mis. Penisilin) & berat badan baru → grafik/daftar langsung terbarui. | Login staf dengan izin baca saja (`patient.read` tanpa `patient.owner.manage` / `patient.timeline.read`) → tab terbatas tersembunyi & API mengembalikan `403`. |

---

## Modul 9 — Penjadwalan Janji Temu & Papan Antrean Walk-In
**Rute:** `/org/[orgSlug]/appointments`, `/new`, `/org/[orgSlug]/queues`, `/new`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **SCH-01** | `✅ E2E` | Buka `/appointments` → klik **Buat Janji Temu** (`/appointments/new`) → pilih pasien, layanan, dokter/ruangan (resource), tanggal & jam mulai/selesai → Simpan → klik **Konfirmasi** → klik **Check-In** (otomatis terbit tiket antrean) → uji **Jadwalkan Ulang** & **Selesaikan / Batalkan**. | Cek pada cabang Bali (`DPS-SNR` di `rs-hewan-sentosa`) → jam tampil dalam zona waktu WITA (`Asia/Makassar`). | 1. Isi jam selesai ≤ jam mulai → ditolak validasi & DB `CHECK` (`23514`).<br>2. Buat 2 janji temu **jam tumpang tindih** pada dokter/ruangan sama (termasuk klik paralel 2 tab) → ditolak keras oleh PostgreSQL `EXCLUDE USING gist` (`409 BOOKING_CONFLICT`). |
| `[ ]` | **SCH-02** | `✅ E2E` | Buka `/queues` → klik **Tambah Antrean** (`/queues/new`) → pilih pasien, jenis layanan (tertarik dinamis dari katalog cabang), prioritas (`0` normal) → Simpan. Klik **Panggil** → **Mulai Layani** → **Selesai**. | Buat tiket antrean dengan **Prioritas Darurat (`10`)** saat sudah ada antrean normal menunggu → otomatis naik ke urutan teratas papan antrean. | Panggil pasien yang statusnya sudah `COMPLETED` atau `CANCELLED` → ditolak transisi status tidak valid. |

---

## Modul 10 — Kasir POS, Shift Kas, Mode Siaga Offline & Riwayat Penjualan
**Rute:** `/org/[orgSlug]/pos`, `/org/[orgSlug]/pos/history`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **POS-01** | `✅ E2E` | Buka `/pos` → klik **Buka Shift Kasir** (isi saldo modal awal, mis. Rp 500.000) → catat mutasi kas masuk/keluar → lakukan transaksi → klik **Tutup Shift** dengan nominal uang fisik → verifikasi perhitungan selisih (*variance*) akurat. | Coba lakukan checkout POS sebelum membuka shift kasir → diblokir dengan peringatan wajib buka shift terlebih dahulu. | Coba buka shift kasir kedua saat shift pertama pada kasir/cabang sama masih `OPEN` → ditolak (aturan 1 shift aktif). |
| `[ ]` | **POS-02** | `✅ E2E` `🧪 LIVE` | Tambah produk/jasa ke keranjang POS (cek gudang otomatis terfilter sesuai cabang aktif). Cek dropdown metode bayar otomatis membedakan **QRIS Dinamis** (Midtrans) vs **QRIS Statis Cabang** sesuai konfigurasi cabang. Scan/ketik kode **Kartu Member QR (`PCO-MBR-...`)** (`🧪 LIVE`) → diskon tier member terpasang otomatis. Input kode voucher promo → bayar tunai/QRIS → cetak struk **Termal 58mm** & **80mm**. | Buka `/pos/history` → cari transaksi berdasarkan nomor struk/pelanggan → klik cetak ulang struk & uji retur/void (bila punya izin). | 1. Qty melebihi stok gudang cabang → transaksi gagal penuh (*atomic rollback*), stok tidak pernah negatif.<br>2. Voucher kedaluwarsa / habis kuota / beda cabang → ditolak `422`.<br>3. Klik tombol **Bayar** 2× sangat cepat → `Idempotency-Key` mencegah transaksi & potong stok dobel. |
| `[ ]` | **POS-03** | `🧪 LIVE` | **Mode Siaga Offline:** Saat di `/pos`, aktifkan *Offline* di Chrome DevTools Network → tampil indikator mode offline → simpan transaksi tunai ke antrean offline lokal (IndexedDB) → nyalakan jaringan (*Online*) kembali → klik **Sinkronkan Antrean** → transaksi terkirim ke server tanpa duplikasi. | Refresh halaman saat masih ada antrean offline belum tersinkron → data antrean lokal tetap aman di IndexedDB. | Sinkronkan ulang transaksi offline yang sama 2× → `Idempotency-Key` mengembalikan transaksi eksisting tanpa menggandakan penjualan. |

---

## Modul 11 — Keuangan, Faktur, Biaya COA, Promo/Loyalitas & Akuntansi Double-Entry
**Rute:** `/org/[orgSlug]/finance`, `/org/[orgSlug]/accounting`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **FIN-01** | `✅ E2E` `🧪 LIVE` | Buka `/finance` Tab **Faktur**. Cek daftar faktur, klik **Cetak A4**, terbitkan faktur `DRAFT` → `ISSUED` (mendapat nomor resmi). Uji catat pembayaran parsial (`PARTIALLY_PAID`) → lunas (`PAID`), serta uji **Nota Kredit** & **Refund** (`🧪 LIVE`). | Uji **Void** pada faktur `DRAFT`/`ISSUED` yang belum ada pembayaran → status menjadi `Dibatalkan` & klaim penagihan dilepas. | 1. Coba ubah nominal/hapus faktur pasca-`ISSUED` lewat API → ditolak trigger immutability PostgreSQL (`23514`).<br>2. Void faktur yang sudah ada pembayaran → ditolak `INVOICE_HAS_ACTIVE_PAYMENTS`.<br>3. Refund melebihi nominal terbayar → ditolak `REFUND_EXCEEDS_PAYMENT`. |
| `[ ]` | **FIN-02** | `✅ E2E` | Buka Tab **Biaya Operasional**: catat biaya baru memilih **Kategori Beban (COA)** dari combobox live `/expenses/categories` (terhubung ke akun beban GL). Buka Tab **Promo & Loyalitas**: buat voucher promo (cek pilihan cabang, tipe %/Rp, minimal belanja, kuota total, batas/pelanggan, tanggal aktif) dan simpan konfigurasi **4 Level Member (Bronze–Platinum)**. | Cek voucher yang dibuat untuk cabang tertentu tidak bisa dipakai di cabang lain, sedangkan voucher `Semua Cabang` berlaku lintas cabang. | Isi nominal biaya `0` atau negatif, atau tanggal promo `Berakhir < Mulai` → ditolak validasi. |
| `[ ]` | **ACC-01** | `✅ E2E` `🧪 LIVE` | Buka `/accounting` (`OWNER_RS` atau `OWNER_PRO`).<br>• Tab **Bagan Akun (COA):** Klik **Muat COA Standar Indonesia** + tambah akun kustom baru.<br>• Tab **Jurnal Umum:** Buat draf jurnal manual seimbang (Debit = Kredit) → klik **Posting** (immutable) → uji **Balik Jurnal (Reverse)** → klik **Auto-Post Faktur & Biaya**.<br>• Tab **Laporan Keuangan:** Verifikasi **Laba Rugi**, **Neraca (badge `Seimbang`)**, & **Neraca Saldo**.<br>• Tab **e-Faktur DJP:** Catat e-Faktur PPN 11% → klik **Ekspor CSV DJP**. | Uji **Tutup Periode Akuntansi** (`POST /accounting/periods/:id/close`, `🧪 LIVE`) → cek status periode menjadi `CLOSED`. | 1. Tembak API buat jurnal **tidak seimbang** (`Debit ≠ Kredit`) → ditolak `422 JOURNAL_UNBALANCED`.<br>2. Posting jurnal pada tanggal dalam periode yang sudah ditutup → ditolak `422 PERIOD_CLOSED`.<br>3. Coba edit jurnal yang sudah `POSTED` → ditolak (wajib melalui **Balik Jurnal**). |

---

## Modul 12 — Inventaris FEFO, Gudang, Transfer Antar-Cabang, Opname Buta & Pengadaan
**Rute:** `/org/[orgSlug]/inventory`, `/products/new`, `/adjustments/new`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **INV-01** | `✅ E2E` | Di `/inventory`:<br>• Tab **Produk & Varian:** Tambah produk baru (`/inventory/products/new`) dengan SKU, tipe, lacak batch & kedaluwarsa.<br>• Tab **Saldo & Pergerakan:** Buka `/inventory/adjustments/new` (pastikan dropdown gudang terfilter cabang aktif!) → lakukan penyesuaian stok masuk (+batch & expiry) → cek saldo & riwayat mutasi.<br>• Tab **Gudang & Rak:** Tambah gudang & lokasi rak/chiller vaksin. | Tambah 2 batch berbeda tanggal kedaluwarsa untuk obat sama → pastikan saat transaksi/dispensing, sistem otomatis memotong batch yang kedaluwarsa lebih cepat (**FEFO**). | Penyesuaian stok keluar melebihi saldo tersedia → ditolak `422 INSUFFICIENT_STOCK` (saldo tidak pernah minus). |
| `[ ]` | **INV-02** | `✅ E2E` `🧪 LIVE` | • Tab **Pindah Stok:** Buat transfer dari Gudang Cabang 1 → Gudang Cabang 2 → klik **Kirim (Transfer Out)** → klik **Terima (Transfer In)** → cek saldo berkurang di asal & bertambah di tujuan.<br>• Tab **Reservasi Stok:** Cek reservasi aktif dari order online.<br>• Tab **Opname Stok:** Pastikan gudang terfilter cabang aktif, aktifkan **Mode Blind Opname**, klik **Buat opname** → input hitungan fisik → klik **Ajukan** → klik **Setujui & posting**. | Verifikasi pada Mode Blind Opname, kolom saldo sistem **tidak dikirim oleh server** sampai status berubah menjadi `SUBMITTED`. | Login staf gudang tanpa izin `inventory.count.approve` → tombol **Setujui & posting** tersembunyi dan endpoint `/approve` menolak `403` (pemisahan tugas penghitung vs penyetuju). |
| `[ ]` | **INV-03** | `✅ E2E` `🧪 LIVE` | Tab **Pengadaan & Pemasok:** Tambah pemasok baru → buat **Purchase Order (PO)** (`🧪 LIVE`) → klik **Setujui PO** (`procurement.po.approve`) → terima barang (**GRN** dengan batch & tanggal kedaluwarsa) → cek saldo stok bertambah otomatis → uji **Retur ke Pemasok**. | Cek penerimaan parsial GRN (sebagian qty) lalu terima sisa qty pada GRN kedua. | 1. Coba terima GRN dari PO yang masih berstatus `DRAFT` (belum disetujui) → ditolak.<br>2. Terima qty melebihi qty PO → ditolak validasi bisnis. |

---

## Modul 13 — Salon Grooming & Pet Hotel / Boarding
**Rute:** `/org/[orgSlug]/pet-services`, `/grooming/new`, `/rooms/new`, `/reservations/new`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **PET-01** | `✅ E2E` | Buka `/pet-services` Tab **Antrean Grooming** → klik **Jadwalkan Grooming** (`/grooming/new`) → simpan → jalankan progres status tombol: **Check-In** → **Mulai Grooming** → **Selesai**. Cek status grooming tampil live di `/portal` milik pawrent terkait. | Catat kondisi awal bulu/kulit & unggah foto hasil grooming. | Buat jadwal grooming yang bentrok waktu pada meja/groomer sama → ditolak anti-bentrok. |
| `[ ]` | **PET-02** | `✅ E2E` | Buka Tab **Boarding & Kamar** (`OWNER_TRIAL` / `pawtopia-hotel`):<br>1. Di `/rooms/new`, klik **Tambah tipe kamar kustom** (mis. *Private Villa*, Rp 250.000/hari) → langsung terpilih di combobox → simpan kamar baru.<br>2. Di `/reservations/new`, buat reservasi dengan centang **Wajib DP (Uang Muka)** (mis. Rp 50.000).<br>3. Klik **Konfirmasi DP** → badge menjadi `DP Lunas` → klik **Check-In** & pilih kamar kosong.<br>4. Di kartu **Hewan Sedang Menginap**, klik **Catat Laporan** (isi nafsu makan, aktivitas, obat, & unggah foto harian) → cek foto muncul di `/portal` → klik **Check-Out** → kamar kembali `Kosong`. | Cek badge ketersediaan kamar langsung berubah `Kosong` → `Terisi (Nama Hewan)` → `Kosong` secara real-time. | 1. Klik **Check-In** saat status masih **Menunggu DP** → ditolak keras (`BOARDING_DEPOSIT_REQUIRED`) di drawer Check-In.<br>2. Coba check-in hewan lain ke kamar yang sudah terisi → ditolak (`BOARDING_ROOM_OCCUPIED`).<br>3. Isi tanggal `Rencana check-out ≤ Rencana check-in` → ditolak validasi. |

---

## Modul 14 — E-Commerce Cabang, Kurir Biteship, Galeri Foto & Kit Promosi
**Rute:** `/org/[orgSlug]/ecommerce`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **ECO-01** | `✅ E2E` `🧪 LIVE` | Tab **Pesanan & Kurir:** Lihat pesanan masuk, buka panel **Bukti Pembayaran QRIS Statis** → klik **Konfirmasi Lunas** → ubah status (`Dikemas` → `Dikirim` → `Selesai`) → uji tombol **Pesan Kurir & Terbitkan Resi** (auto-booking Biteship, `🧪 LIVE`). | Uji webhook masuk `POST /api/v1/public/webhooks/shipping/biteship` (`🧪 LIVE`) dengan status `picked` / `dropping_off` / `delivered` → timeline di dashboard & `/portal` terbarui otomatis. | Ubah status pesanan ke **Dibatalkan (`CANCELLED`)** → verifikasi reservasi stok pada tab Inventaris langsung dilepas kembali ke stok tersedia. |
| `[ ]` | **ECO-02** | `✅ E2E` | Tab **Booking Online Masuk:** Klik **Konfirmasi** atau **Tolak** (dengan alasan penolakan), lalu klik **Konversi ke Janji Temu** → otomatis membuat pelanggan/pasien (bila baru) & menjadwalkan di `/appointments`. Tab **Ulasan Pelanggan:** Tulis & kirim balasan resmi cabang, cek balasan tampil di halaman publik `/stores/...`, dan cek panel **Google Reviews Sync**. | Uji filter/tampilan lencana `Ulasan Pawsnora` vs `Google Reviews` pada daftar ulasan. | Coba klik konversi ulang pada booking yang sudah berstatus `CONVERTED` atau `REJECTED` → tombol tidak aktif & API menolak `INVALID_STATE_TRANSITION`. |
| `[ ]` | **ECO-03** | `✅ E2E` `🧪 LIVE` | Tab **Pengaturan Direktori & Toko:** Aktifkan toggle tampil di direktori, booking online, & toko online; pilih kurir dari katalog live Biteship; unggah foto galeri multi-sisi (atur cover & hapus foto); tambah tautan video profil; uji **Cetak Poster QR Cabang (A5/A4)** & salin **Kode Widget Embed**. | Cek bagian status **Mitra Unggulan** di sisi tenant bersifat *read-only* (hanya dikendalikan Pemilik SaaS di `/platform/tenants`). | 1. Unggah foto galeri ke-13 (batas maks 12 foto/cabang) → ditolak `422`.<br>2. Manipulasi body `PUT /ecommerce/store-profile` dengan `is_featured: true` → diabaikan/ditolak server. |

---

# ZONA D — MODUL KLINIS, RUMAH SAKIT HEWAN, BEDAH, AI & PENGATURAN BISNIS

## Modul 15 — Rekam Medis Klinis (SOAP, Vaksinasi, Persetujuan, Rujukan & Ringkasan Pulang)
**Rute:** `/org/[orgSlug]/clinical/encounters`, `/new`, `/[encounterId]`, `/vaccinations`, `/consents/[consentId]/sign`, `/referrals`, `/discharges`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **MED-01** | `✅ E2E` | Login `OWNER_RS` atau `STAFF_VET` → buka `/clinical/encounters/new` → pilih pasien & keluhan utama → klik **Buka catatan pemeriksaan**. Di halaman detail (`/encounters/[id]`): isi **Subjective, Objective, Assessment, Plan**, tambah **Observasi Tanda Vital**, tambah **Diagnosis** & **Prosedur** → klik **Simpan draf** → klik **Finalisasi** → centang kotak atestasi klinis → klik **Kunci & finalisasi sekarang** → pastikan halaman tetap stabil (nol crash!) dan panel **Catatan Amandemen Medis** muncul → klik **Tambah amandemen** → simpan amandemen baru. | Klik **Cetak ringkasan** → layout cetak rapi tanpa sidebar/tombol aksi (`print:hidden`). Cek riwayat kunjungan & amandemen langsung muncul di Pasien 360. | Coba ubah teks SOAP atau hapus kunjungan yang sudah `FINALIZED`/`AMENDED` lewat API `PATCH`/`DELETE` → ditolak keras oleh trigger PostgreSQL `trg_encounters_immutability` (`23514` / `ENCOUNTER_FINALIZED`). |
| `[ ]` | **MED-02** | `✅ E2E` `🧪 LIVE` | • Buka `/clinical/vaccinations` → pilih pasien, nama vaksin, nomor batch/lot, tanggal booster berikutnya → **Simpan Catatan Vaksinasi** → klik **Cetak Sertifikat A4** → verifikasi vaksin juga muncul di Buku Vaksin Digital `/portal`.<br>• Buka `/clinical/referrals` → pilih pasien, tujuan dokter/RS, alasan, ringkasan klinis (≥10 karakter) → **Terbitkan Surat Rujukan** → **Cetak Surat Rujukan A4**.<br>• Buka `/clinical/discharges` → isi diagnosis & instruksi perawatan rumah → **Simpan Ringkasan Pulang** → **Cetak A4**.<br>• *(Jika ada formulir consent)* Buka `/clinical/consents/[id]/sign` (`🧪 LIVE`) → gambar tanda tangan di kanvas → klik **Simpan Tanda Tangan**. | Terbitkan surat rujukan pada pasien yang belum pernah memiliki 1 pun kunjungan klinis → API mengembalikan pesan ramah `422` meminta membuka kunjungan klinis terlebih dahulu. | Login akun paket `PETSHOP_STARTER` (`OWNER_STARTER`) lalu coba buka `/clinical/*` → modul terkunci (`403 ENTITLEMENT_REQUIRED`). |

---

## Modul 16 — Laboratorium & Farmasi FEFO / Racikan / MAR / Narkotika
**Rute:** `/org/[orgSlug]/laboratory`, `/new`, `/[orderId]`, `/org/[orgSlug]/pharmacy`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **LAB-01** | `✅ E2E` | Buka `/laboratory/new` → pilih pasien, nama panel (mis. *Hematologi Lengkap*), prioritas (`ROUTINE`/`STAT`) → simpan → di `/laboratory/[orderId]`: catat **Sampel** (mis. *Darah EDTA 2 mL*), input **Parameter Hasil** (kode `WBC`, nilai `11.4`, satuan `10^9/L`, rujukan `5.5-19.5`, flag `Normal`/`High`/`Critical`), lalu klik **Verifikasi & Kunci Hasil** → konfirmasi dialog → status menjadi **Terverifikasi** dengan banner terkunci permanen + uji **Cetak Hasil Lab**. | Cek prioritas `STAT` dan flag `Critical` menampilkan badge merah kontras agar segera diperhatikan dokter. | 1. Coba tambah sampel/ubah parameter setelah order berstatus `VERIFIED` → form terkunci & API menolak.<br>2. Login staf tanpa izin `laboratory.verify` → tombol Verifikasi tersembunyi & `POST /verify` ditolak `403`. |
| `[ ]` | **PHR-01** | `✅ E2E` `🧪 LIVE` | Buka `/pharmacy` (`PHARM_RS` atau `OWNER_RS`):<br>• Tab **Antrean Resep:** Tinjau resep dokter → klik **Otorisasi resep** (`pharmacy.prescription.authorize`) → uji **Serahkan Obat / Dispensing FEFO** (`🧪 LIVE`) & klik **Cetak Etiket**.<br>• Tab **Pemberian Obat (MAR):** Catat jadwal & eksekusi pemberian obat pasien rawat inap (`🧪 LIVE`).<br>• Tab **Katalog Obat & Racikan:** Cek daftar obat & buat formula obat racikan (*compounding*, `🧪 LIVE`).<br>• Tab **Kedaluwarsa & Narkotika:** Cek peringatan obat mendekati kedaluwarsa, uji aksi **Batch Recall**, & cek **Buku Besar Narkotika / Obat Terkendali**. | Verifikasi bahwa mengotorisasi resep **tidak** memotong stok gudang; stok hanya berkurang saat tahap **Dispensing** dilakukan. | 1. Coba dispensing resep yang belum diotorisasi → ditolak `PRESCRIPTION_NOT_AUTHORIZED`.<br>2. Dispensing melebihi jumlah resep → ditolak `PRESCRIPTION_OVER_DISPENSE`.<br>3. Coba dispense dari batch yang sudah kedaluwarsa atau terkena recall → ditolak (`BATCH_EXPIRED` / `BATCH_RECALLED`). |

---

## Modul 17 — Rawat Inap, IGD Triase & Rumah Sakit Lanjutan (ICU, Bank Darah, Radiologi)
**Rute:** `/org/[orgSlug]/hospital`, `/wards/new`, `/admissions/new`, `/admissions/[admissionId]`, `/emergency/new`, `/org/[orgSlug]/hospital-advanced`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **HSP-01** | `✅ E2E` | Buka `/hospital` (`OWNER_RS`):<br>1. Klik **Bangsal Baru** (`/hospital/wards/new`) → buat bangsal/ruang/bed (termasuk opsi bangsal **Isolasi**).<br>2. Klik **Rawat Inap Baru** (`/hospital/admissions/new`) → pilih pasien, kondisi (`Stabil`/`Kritis`), pilih tempat tidur kosong, isi alasan → simpan.<br>3. Klik **Buka Rekam Rawat** (`/admissions/[id]`) → catat **Pemantauan Tanda Vital** (Suhu, Nadi, Respirasi), catatan perawat/visite, lalu pilih hasil (`Pulang`/`Dirujuk`) & klik **Selesaikan Rawat Inap** → cek tempat tidur otomatis dilepas kembali menjadi `Kosong`. | Cek riwayat penempatan tempat tidur menampilkan waktu masuk & waktu dilepas secara lengkap. | 1. Coba tempatkan pasien kedua pada bed yang masih berstatus `Terisi` → ditolak `BED_ALREADY_OCCUPIED`.<br>2. Coba tempatkan pasien sama di 2 bed aktif sekaligus → ditolak `PATIENT_ALREADY_ASSIGNED_BED`. |
| `[ ]` | **HSP-02** | `✅ E2E` | Di `/hospital` Tab **IGD & Triase**, klik **Catat Kasus IGD** (`/hospital/emergency/new`) → pilih pasien, tingkat prioritas triase (`CRITICAL`/`SERIOUS`/`GUARDED`/`STABLE`), keluhan darurat → simpan → pastikan kasus muncul teratas sesuai urgensi triase. | Login `ICU_RS` (`perawat.icu@rs-sentosa.test`) → hanya melihat cabang `JKT-PST` dan dapat mencatat pemantauan rawat inap & triase. | Akses `/hospital` memakai akun paket `CLINIC_PRO` (`OWNER_PRO`) atau `PETSHOP_STARTER` (`OWNER_STARTER`) → terkunci entitlement `module.hospital` (`403`). |
| `[ ]` | **HSP-03** | `✅ E2E` `🧪 LIVE` | Buka `/hospital-advanced` (`OWNER_RS`): uji seluruh tab:<br>• **Monitor ICU** (catat log observasi ICU berkala)<br>• **Bank Darah** (tambah stok kantong darah donor & catat transfusi)<br>• **Peralatan Medis** (tambah alat & log kalibrasi)<br>• **Radiologi / Imaging** (buat order studi X-Ray/USG & isi laporan pembacaan). | Pastikan semua label status, golongan darah, dan modalitas tampil rapi tanpa underscore mentah. | Coba transfusi kantong darah yang sudah terpakai/kedaluwarsa → ditolak aturan bisnis. |

---

## Modul 18 — Pembedahan 8-Langkah & AI, Forecasting, EDI
**Rute:** `/org/[orgSlug]/surgery`, `/new`, `/[surgeryId]`, `/org/[orgSlug]/intelligence`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **SRG-01** | `✅ E2E` `🧪 LIVE` | Login `OWNER_RS` atau `VET_RS` (`drh.bedah@rs-sentosa.test`). Buka `/surgery/new` → jadwalkan pembedahan baru → buka detail `/surgery/[id]`.<br>1. Lengkapi **Periksa Pra-Op** (checklist puasa, identitas, kesiapan alat) + tanda tangan persetujuan operasi.<br>2. Klik **Mulai Pembedahan** → catat **Anestesi & Observasi** (`🧪 LIVE`) → catat **Catatan Bedah, Material & Pemulihan** → klik **Selesaikan & Kunci Catatan** → muncul status **Catatan Terkunci**. | Cek `VET_RS` dapat melihat jadwal operasi di cabang `JKT-PST` & `SBY-TMR`, namun tidak dapat mengakses cabang `DPS-SNR` Bali. | **Gerbang Wajib Pra-Op:** Klik **Mulai Pembedahan** SEBELUM melengkapi checklist Pra-Op → ditolak keras oleh server (`SURGERY_PREOP_GATE_UNMET`) dengan alert merah. Setelah `COMPLETED`, seluruh form anestesi/catatan bedah bersifat terkunci permanen. |
| `[ ]` | **INT-01** | `✅ E2E` `🧪 LIVE` | Buka `/intelligence` (`OWNER_RS`):<br>• Tab **Asisten Klinis AI:** Buat draf catatan AI terkendali → lakukan review & persetujuan klinisi (*human-in-the-loop*, `🧪 LIVE`).<br>• Tab **Demand Forecasting:** Klik **Hitung / Jalankan Prediksi** → tampil proyeksi kebutuhan stok & rekomendasi restok.<br>• Tab **EDI Pemasok:** Pantau pesan EDI PO keluar & ASN masuk. | Pastikan seluruh keluaran AI diberi penanda status review (tidak pernah otomatis mengubah rekam medis final). | Login `OWNER_PRO` atau `OWNER_STARTER` lalu paksa buka `/intelligence` → terkunci entitlement Enterprise (`403`). |

---

## Modul 19 — Pengaturan Bisnis, RBAC, Integrasi, Notifikasi, Tata Kelola & Laporan BI
**Rute:** `/settings/general`, `/settings/branches/*`, `/settings/catalogs/*`, `/settings/staff/*`, `/settings/roles/*`, `/settings/integrations/*`, `/notifications`, `/governance/*`, `/reports`, `/audit-logs`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **ADM-01** | `✅ E2E` | **Profil & Cabang:** Di `/settings/general`, ubah nama/kebijakan Blind Stock Opname/NPWP PKP → simpan (cek peringatan *unsaved changes* bila keluar tanpa simpan). Di `/settings/branches/new` & `/[branchId]/edit`: isi kode, nama, alamat, **Wilayah Indonesia Berjenjang + Biteship Area**, jam operasional 7 hari, hari libur, departemen cabang, unggah gambar **QRIS Statis Cabang**, & opsi **Cabang Utama**. | Coba nonaktifkan cabang yang sedang menjadi **Cabang Utama** → terkunci sampai cabang lain ditetapkan sebagai Cabang Utama terlebih dahulu. | Isi jam tutup ≤ jam buka pada salah satu hari operasional → ditolak validasi inline per hari. |
| `[ ]` | **ADM-02** | `✅ E2E` | **Katalog Master (`/settings/catalogs` & `/new/[kind]`):** Cek & tambah item pada setiap tab katalog (Spesies, Ras, Layanan, Prosedur, Sumber Daya/Ruang, Kategori Produk, Tarif Pajak, Diagnosis, Tipe Observasi, Satuan Ukur). | Pastikan layanan baru yang ditambahkan langsung muncul di dropdown `/queues/new`, `/appointments/new`, dan tab booking publik cabang. | Tambah kode katalog duplikat dalam organisasi sama → ditolak `409 CONFLICT`. |
| `[ ]` | **ADM-03** | `✅ E2E` | **Staf & Peran RBAC (`/settings/staff/*`, `/settings/roles/*`):**<br>1. Undang staf baru (`/staff/new`) dengan cakupan 1 cabang vs semua cabang → cari staf di tabel (debounced) → klik **Atur akses** (`/staff/[id]/edit`) untuk ubah cabang & peran, serta uji **Tangguhkan / Aktifkan**. <br>2. Buka `/roles/new` → buat peran kustom baru memilih izin per tab di `RolePermissionMatrixPicker` → lihat detail (`/roles/[id]`) & ubah (`/roles/[id]/edit`). | Login dengan akun staf yang baru diubah perannya → menu sidebar & tab langsung berubah secara real-time mengikuti izin terbaru (tanpa menampilkan menu/tab yang tidak diizinkan). | 1. Buka edit peran sistem `ORG_OWNER` → terkunci permanen (**Peran Pemilik Bisnis terlindungi permanen**, `SYSTEM_ROLE_IMMUTABLE`).<br>2. Staf non-owner mencoba membuat/mengedit peran dengan izin lebih tinggi dari izinnya sendiri → ditolak `403 PRIVILEGE_ESCALATION_DENIED`. |
| `[ ]` | **ADM-04** | `✅ E2E` `🧪 LIVE` | **Integrasi & Webhook (`/settings/integrations/*`):**<br>1. Tambah kredensial Midtrans/Xendit/Biteship cabang (`/credentials/new`) → cek kunci tersimpan terenkripsi (tidak pernah tampil plaintext di browser).<br>2. Tambah webhook keluar (`/webhooks/new`) → pilih event dari **Katalog Event Resmi** (combobox/checklist dari backend) + URL HTTPS valid → lihat riwayat pengiriman (*deliveries*).<br>3. Tambah saluran WhatsApp Evolution API (`/whatsapp/new`, `🧪 LIVE`) → pindai QR Code → atur kebijakan anti-blokir & uji kirim pesan.<br>4. Kelola **Template Notifikasi** & cek kampanye **Re-engagement** otomatis. | Verifikasi pesan secret webhook tidak memiliki karakter rusak (*mojibake*) dan secret hanya tampil sekali saat dibuat. | **Anti-SSRF Webhook:** Daftarkan URL `http://127.0.0.1:3001/internal`, `http://localhost`, `http://169.254.169.254/latest/meta-data`, atau `http://10.0.0.1` → **wajib diblokir** oleh validator FE & BE (`400`/`422`). |
| `[ ]` | **ADM-05** | `✅ E2E` | **Notifikasi (`/notifications`):** Klik **Kirim Uji Notifikasi** → muncul di Kotak Masuk → klik tandai dibaca / tandai semua dibaca. Toggle seluruh **12 kategori preferensi notifikasi** (termasuk `Pengingat Langganan`, `Chat`, `Janji Temu`, `Vaksinasi`, `Pesanan`, `Stok`, dll.). | Pastikan kategori baru yang di-toggle tetap persisten setelah refresh halaman (`F5`). | Nonaktifkan semua kanal kategori tertentu → pastikan preferensi tersimpan tanpa error. |
| `[ ]` | **ADM-06** | `✅ E2E` `🧪 LIVE` | **Tata Kelola (`/governance/*`) & Laporan BI (`/reports`):**<br>1. Buat Protokol SOP (`/governance/protocols/new`) & cek di Tab **Protokol & SOP**.<br>2. Buat Laporan Insiden (`/governance/incidents/new`) & cek di Tab **Laporan Insiden**.<br>3. Cek Tab **Persetujuan Berjenjang** & **Riwayat Akses Medis**.<br>4. Di `/reports`: cek grafik performa, panel **Valuasi Inventaris FIFO/WAC**, & klik ekspor **CSV / Excel (`.xlsx`)** (`🧪 LIVE`). | Login staf yang memiliki `reports.read` tapi **tanpa** `reports.export` → dapat melihat grafik laporan, namun tombol ekspor tersembunyi & endpoint `/reports/export` menolak `403`. | **Pembatasan Audit Log Teknis:** Login sebagai `OWNER_PRO` lalu paksa buka `/org/klinik-nusantara/audit-logs` → diblokir/dialihkan karena log audit teknis lintas sistem hanya eksklusif untuk Pemilik SaaS di `/platform/audit-logs`. |

---

# ZONA E — KONSOL PEMILIK SAAS (CMS DINAMIS), WORST-CASE EKSTREM & PRODUKSI AWS

## Modul 20 — Konsol Pemilik SaaS (`/platform/*`) & CMS Dinamis
**Rute:** `/platform`, `/platform/tenants`, `/platform/cms`, `/platform/audit-logs`, `/platform/diagnostics`, `/platform/diagnostics/new`

| Cek | ID | Ref | Skenario *Happy Path* | *Edge Case* | *Worst-Case* / Kegagalan |
|---|---|---|---|---|---|
| `[ ]` | **PLT-01** | `✅ E2E` | Login `SAAS_ADMIN` (`hellopawsnora@gmail.com`) dengan MFA TOTP aktif → buka `/platform`. Cek 4 kartu KPI (**Organisasi Bisnis**, **Cabang & Direktori**, **Estimasi MRR Aktif**, **Pengguna & Artikel CMS**), distribusi status langganan, kesehatan Outbox, lalu klik **Jalankan Siklus Worker** → tampil toast sukses tanpa error 500. | Login `SAAS_ADMIN` saat MFA belum aktif → tampil kartu wajib aktivasi MFA menuju `/me/security`. | Login `OWNER_PRO` atau `PAWRENT_1` lalu akses `/platform` → tampil kartu **Akses Ditolak Khusus Pemilik SaaS** & seluruh endpoint `/api/v1/platform/*` mengembalikan `403`. |
| `[ ]` | **PLT-02** | `✅ E2E` | Buka `/platform/tenants`. Cari bisnis/cabang/kota, klik **Jadikan Unggulan / Ubah Unggulan** pada suatu cabang → isi tagline & tanggal berakhir (`featured_until`) → simpan → buka `/discover` & beranda → verifikasi lencana **Mitra Unggulan** & posisi prioritas langsung aktif. | Atur tanggal `featured_until` ke kemarin → lencana Mitra Unggulan otomatis nonaktif tanpa perlu hapus manual. | Pastikan jumlah `featured_branches` di `/platform` sinkron akurat dengan cabang yang ditandai unggulan (`provider = 'PAWSNORA_SHOWCASE'`). |
| `[ ]` | **PLT-03** | `✅ E2E` | Buka `/platform/cms` & uji seluruh **3 Tab CMS**:<br>1. **Tab Artikel Panduan:** Klik **Tulis Artikel Baru** → isi judul, slug, ringkasan SEO, kategori, penulis dokter mitra, isi `## subjudul` + `- poin`, FAQ `Q:/A:`, centang publikasi → simpan → buka `/guides/[slug]` (verifikasi tayang live!) → uji **Ubah** & **Hapus**.<br>2. **Tab Profil Situs, FAQ & Bantuan:** Edit teks profil/email/WA Footer, halaman `/about`, FAQ Beranda, & panduan `/help` → verifikasi langsung berubah di situs publik.<br>3. **Tab Paket Harga & Midtrans:** Edit nama/deskripsi/harga/kuota cabang-staf paket & toggle channel pembayaran Midtrans → verifikasi langsung berubah di Beranda (`/`) dan form Checkout Langganan. | Ubah artikel dari `Tayang` ke `Draf` → langsung hilang dari `/guides` & `/sitemap.xml`. | Coba matikan **semua** channel Midtrans (0 aktif) → tombol simpan otomatis dinonaktifkan agar checkout langganan tidak rusak. |
| `[ ]` | **PLT-04** | `✅ E2E` `🧪 LIVE` | • Buka `/platform/audit-logs`: filter berdasarkan organisasi tenant, hasil (`Berhasil`/`Ditolak`/`Gagal`), dan cari kata kunci (debounced) → pastikan seluruh kolom **Aktivitas** & **Sumber Daya** bebas underscore mentah (`_`).<br>• Buka `/platform/diagnostics` → klik buat **Grant Break-Glass** (`/diagnostics/new`, `🧪 LIVE`) → masukkan UUID org target, cakupan (`METADATA_ONLY`), durasi 2 jam, nomor tiket, & alasan ≥10 karakter → aktifkan grant → inspeksi diagnostik tenant → klik **Cabut Grant**. | Cek log audit tenant target mencatat permanen bahwa Pemilik SaaS pernah membuka sesi diagnostik dengan nomor tiket & alasan. | 1. Akses `GET /platform/organizations/:orgId/diagnostics` tanpa grant aktif atau setelah grant dicabut/kedaluwarsa → ditolak `403 PLATFORM_GRANT_REQUIRED`.<br>2. Pastikan konten klinis (SOAP/catatan medis pasien) selalu teredaksi (`CLINICAL_CONTENT_REDACTED`). |

---

## Modul 21 — Matriks *Worst-Case* Ekstrem: Keamanan, Konkurensi & Pihak Ketiga Down

| Cek | ID | Ref | Skenario *Worst-Case* Ekstrem | Cara Uji / Simulasi | Hasil Wajib (Lulus) |
|---|---|---|---|---|---|
| `[ ]` | **WC-01** | `✅ E2E` | **Serangan Lintas-Tenant (IDOR / Header Spoofing)** | Pakai cookie/token `OWNER_PRO` (`klinik-nusantara`), kirim request `GET /patients`, `GET /branches`, atau `PATCH /customers/:id` dengan header `X-Organization-Id` milik `rs-hewan-sentosa`. | Ditolak `403 ORGANIZATION_ACCESS_DENIED` di Guard; di tingkat database PostgreSQL role `petcare_app NOBYPASSRLS` mengembalikan 0 baris (terverifikasi juga via `pnpm --filter @petcare/api prisma:verify` 8/8 PASS). |
| `[ ]` | **WC-02** | `✅ E2E` | **Cross-Webhook Privilege Escalation (Tenant → SaaS)** | Tenant memasang server key Midtrans sendiri, lalu menandatangani webhook palsu `order_id: "PCSUB-..."` menggunakan server key miliknya sendiri ke `/api/v1/webhooks/payments/midtrans`. | **Ditolak (`401`/`403`)** — verifikasi kunci tenant tidak pernah dapat melunasi tagihan langganan SaaS (`PCSUB-*`). |
| `[ ]` | **WC-03** | `🧪 LIVE` | **Race Condition & Double-Submit Paralel** | Tembak 3–5 request serentak (paralel `Promise.all` / multi-tab) ke:<br>(a) POS checkout pada produk stok sisa 1,<br>(b) Booking janji temu dokter & jam sama,<br>(c) Check-in 2 hewan ke kamar Pet Hotel sama,<br>(d) Webhook Midtrans settlement yang dikirim 2× bersamaan. | Tepat **1** request sukses, sisanya ditolak rapi (`409`/`422`) atau diabaikan idempoten (`IGNORED_DUPLICATE`) — nol stok minus, nol jadwal bentrok, nol double-billing. |
| `[ ]` | **WC-04** | `✅ E2E` | **Bot / Spam Burst Endpoint Publik** | Kirim burst request dari 1 IP ke `POST /public/reviews` (>5×/5 mnt), `POST /public/storefront/orders`, `POST /public/bookings`, atau `POST /public/couriers/quote`. | Request di atas batas langsung diblokir `429 RATE_LIMITED` + header `Retry-After` sebelum membebani PostgreSQL / Biteship. |
| `[ ]` | **WC-05** | `🧪 LIVE` | **Kegagalan Pihak Ketiga (*Graceful Degradation*)** | Simulasikan sementara salah satu down/salah key: (a) Biteship API, (b) Resend SMTP, (c) Evolution API WA, (d) Redis Cache restart. | (a) Ongkir fallback ke tarif estimasi cabang; (b) Transaksi utama tidak rollback (email best-effort); (c) Pesan WA masuk antrean retry worker; (d) Cache/rate-limiter fail-open aman tanpa menjatuhkan API. |
| `[ ]` | **WC-06** | `✅ E2E` | **Upload Berkas Berbahaya / XSS / Oversize & Isolasi File Privat S3** | Unggah file > 5 MB, SVG ber-`<script>`, atau `.exe` yang diganti ekstensi `.png`/`.jpg` ke galeri cabang, QRIS statis, foto chat, atau bukti bayar; serta coba minta `GET /api/v1/files/:id/download-url` memakai `file_asset_id` milik organisasi lain. | Seluruh berkas berbahaya ditolak validasi ukuran + deteksi *magic bytes* (`422`) + sanitasi EXIF; dan permintaan presigned download lintas-tenant ditolak `403`/`404` (isolasi S3 privat ketat). |

---

## Modul 22 — Checklist Produksi AWS EC2 (`t3.small` Sydney), HTTPS & Disaster Recovery S3

| Cek | ID | Ref | Skenario Produksi & Bencana | Perintah / Cara Verifikasi di Server EC2 | Hasil Wajib (Lulus) |
|---|---|---|---|---|---|
| `[ ]` | **OPS-01** | `🧪 LIVE` | **Deploy, Migrasi & Kesehatan Container** | Jalankan `./scripts/deploy-ec2.sh migrate` lalu cek `docker compose -f infrastructure/docker/docker-compose.prod.yml --env-file .env.prod ps`, `free -h`, `docker stats --no-stream`, dan `curl -i https://pawsnora.com/api/v1/health/ready`. | Seluruh container `Up (healthy)`, swap aktif tanpa OOM, SSL Caddy otomatis valid, `/health/ready` mengembalikan `200 OK` (DB + Redis Cache + Redis BullMQ + S3 OK). |
| `[ ]` | **OPS-02** | `🧪 LIVE` | **Single-Instance BullMQ Worker & Anti-Duplikasi** | Cek logs container API saat restart (`ENABLE_QUEUE_WORKERS=true`): pastikan jadwal cron 5 menit BullMQ terdaftar tunggal tanpa duplikasi, dan uji klik **Jalankan Siklus Worker** di `/platform`. | Nol error 500 di logs API; pengingat H-3/H-1 dan expire order >60 menit berjalan tepat sekali per siklus. |
| `[ ]` | **OPS-03** | `🧪 LIVE` | **Integrasi Live Domain `https://pawsnora.com`** | Uji end-to-end di domain publik:<br>1. Login Google OAuth 2.0 (`redirect_uri` cocok).<br>2. Midtrans Sandbox/Prod Notification URL (`200 OK`, status langganan langsung `ACTIVE`).<br>3. Resend Email verifikasi & reset sandi masuk inbox.<br>4. Biteship Webhook `order.status` & Resi.<br>5. Evolution API WA Scan QR & kirim pesan tes. | Seluruh 5 integrasi pihak ketiga berjalan mulus lewat HTTPS `https://pawsnora.com`. |
| `[ ]` | **OPS-04** | `🧪 LIVE` | **Simulasi Disaster Recovery — Backup & Restore PostgreSQL S3** | Jalankan `./scripts/deploy-ec2.sh backup` dan `./scripts/deploy-ec2.sh setup-backup-cron`. Cek file `.sql.gz` terbaru di bucket S3 Sydney (`backups/postgres/`, terenkripsi `AES256`) dan verifikasi `crontab -l` (harian 02:00 WIB, retensi 14 hari). Unduh 1 arsip dan uji restore ke database sementara (`gunzip -c backup.sql.gz \| psql ...`). | File backup valid terenkripsi di S3, jadwal cron aktif, dan hasil restore ke DB uji utuh 100% tanpa error SQL. |

---

## Ringkasan Prioritas Pengujian Mandiri untuk Mas

Jika Mas ingin langsung melanjutkan pengujian secara paling efisien (mengingat seluruh alur lokal bertanda `✅ E2E` sudah lulus otomatis 15/15 suite di Chrome):
1. **Prioritas 1 — Integrasi Live di `https://pawsnora.com`:** `AUT-02` (Google OAuth & Passkey), `BIL-02` & `BIL-03` (Checkout & Settlement Midtrans), `STR-02` & `ECO-01` (Biteship Live + Webhook), `ADM-04` (WA Evolution API + Resend Email).
2. **Prioritas 2 — Sub-Alur Sekunder Lokal:** `POS-03` (Mode Offline POS + Member QR), `FIN-01` (Nota Kredit & Refund), `INV-03` (PO → GRN → Retur), `MED-02` (Kanvas Tanda Tangan Consent), `PHR-01` (Dispensing FEFO & Racikan), `SRG-01` (Anestesi → Selesai Operasi), `PLT-04` (Buat & Cabut Grant Break-Glass), & `WC-03` (Race Condition paralel).
3. **Prioritas 3 — Operasi Produksi AWS:** `OPS-01` s/d `OPS-04` (Health, Worker, & Backup/Restore S3).
