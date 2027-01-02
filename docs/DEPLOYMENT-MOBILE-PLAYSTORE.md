# Panduan Persiapan & Deploy Pawsnora Mobile (Expo EAS → Google Play Store)

Dokumen ini adalah checklist operasional lengkap dari **persiapan akun & aset**, **pengambilan `EXPO_ACCESS_TOKEN` & Firebase FCM v1**, **build `.apk` uji coba hingga `.aab` produksi di Expo EAS**, sampai **upload & rilis ke Google Play Store** untuk aplikasi **Pawsnora Mobile (`pawsnora-mobile`)**.

---

## 0. Identitas & Konfigurasi Project Saat Ini

| Parameter | Nilai Aktual di Kode (`app.config.ts` & `eas.json`) |
|---|---|
| **Nama Aplikasi** | `Pawsnora` |
| **Expo Owner / Slug** | `@pawsnora/pawsnora-mobile` |
| **EAS Project ID (UUID)** | `6d9e8cdb-cf15-47d4-b71f-84c8de403f5e` |
| **Android Package Name** | `com.pawsnora.petparent` |
| **iOS Bundle Identifier** | `com.pawsnora.petparent` |
| **URL Scheme (Deep Link)** | `pawsnora://` |
| **Versi Aplikasi** | `1.0.0` (`versionCode` otomatis naik via `autoIncrement: true` pada profil `production`) |
| **Runtime Build EAS** | Node `24.11.1` · pnpm `12.29.0` |
| **API Produksi** | `https://pawsnora.com/api/v1` |
| **Web & Legal URLs** | `https://pawsnora.com/privacy` · `https://pawsnora.com/terms` · `https://pawsnora.com/account-deletion` · `https://pawsnora.com/help` |

---

## 1. Checklist Persiapan Awal (Cukup Sekali)

### 1A. Akun Platform
- [ ] **Akun Expo (`https://expo.dev`):** Sudah terdaftar & memiliki organisasi/akun `pawsnora`.
- [ ] **Akun Google Play Console (`https://play.google.com/console`):** Sudah aktif (biaya registrasi 1 kali sekitar USD 25) dan identitas developer sudah terverifikasi.
  > **Catatan Aturan Google Play:**
  > - **Akun Personal baru:** Google mewajibkan tahap **Closed Testing** dengan minimal **12 tester opt-in aktif selama 14 hari berturut-turut** sebelum akses rilis **Production (Publik)** dibuka.
  > - **Akun Organization (PT/CV + nomor D-U-N-S):** Tidak terkena syarat 12 tester 14 hari, bisa langsung menuju Production setelah lolos review.
- [ ] **Project Firebase (`https://console.firebase.google.com` — Gratis):** Wajib dibuat agar **Push Notification Android (`m32`: mention, artikel disetujui, hewan hilang kota sama, chat cabang)** masuk di perangkat Android Play Store.

### 1B. Aset Grafis Google Play Store
Siapkan aset berikut sebelum mengisi halaman *Store Listing* di Play Console:
- [ ] **App Icon (Hi-res):** `512 × 512 px`, PNG 32-bit, maksimal 1 MB *(tanpa sudut transparan melengkung manual — Play Store memotong otomatis; cek aset dasar di `pawsnora-mobile/assets/icon.png`)*.
- [ ] **Feature Graphic (Banner Utama Play Store):** `1024 × 500 px`, PNG/JPG (tanpa teks terlalu mepet ke tepi).
- [ ] **Screenshot Ponsel (Minimal 2, disarankan 6–8 gambar):** Rasio 9:16 (mis. `1080 × 1920 px`), PNG/JPG. Rekomendasi layar yang ditampilkan:
  1. Beranda & Jelajah Klinik/Petshop Terdekat + Peta
  2. Pencari IGD Hewan 24 Jam
  3. Etalase Cabang (Belanja Produk + Booking Online 24/7)
  4. Portal Anabul (Profil Anabul Mandiri + Paspor Vaksin Digital)
  5. QR Check-In Walk-In Universal (`PCO-CHK-...`)
  6. Komunitas Anabul & Panduan Perawatan
- [ ] **Deskripsi Siap Pakai (Bisa Langsung Salin ke Play Console):**
  - **Nama Aplikasi (maks. 30 karakter):** `Pawsnora — Perawatan Anabul`
  - **Deskripsi Singkat (maks. 80 karakter):** `Cari klinik hewan & IGD 24 jam, booking online, paspor vaksin, & komunitas anabul.`
  - **Deskripsi Lengkap (maks. 4000 karakter):**
    > Pawsnora adalah pendamping digital serba ada bagi pemilik hewan kesayangan (pawrent) di Indonesia.
    >
    > Fitur utama Pawsnora:
    > - **Jelajah Klinik, Petshop, Grooming & Pet Hotel:** Temukan mitra terpercaya terdekat lengkap dengan jam buka live, galeri fasilitas, dan ulasan terverifikasi.
    > - **Pencari IGD Hewan 24 Jam:** Temukan klinik gawat darurat siaga terdekat lengkap dengan tombol telepon cepat dan rute peta.
    > - **Booking Online 24/7 & Belanja Produk:** Pesan jadwal konsultasi, vaksinasi, grooming, atau belanja pakan & vitamin langsung dari etalase cabang dengan pelacakan status real-time.
    > - **Profil Anabul & Paspor Kesehatan Digital:** Kelola profil anabul pribadi, catat riwayat berat badan & vaksin mandiri, sinkronkan otomatis rekam medis terverifikasi klinik, serta tunjukkan QR Check-In 10 menit saat walk-in di klinik mitra.
    > - **Chat 2 Arah & Pengingat Kalender:** Diskusi langsung dengan cabang, pantau progres grooming/pet hotel, dan sinkronkan jadwal vaksinasi ke kalender Anda.
    > - **Komunitas Anabul & Panduan Perawatan:** Berbagi momen, tanya jawab perawatan, baca panduan terkurasi dokter hewan, dan aktifkan peringatan hewan hilang di kota Anda.

### 1C. Kesiapan URL & Akun Demo untuk Reviewer Google
- [ ] Pastikan server produksi **`https://pawsnora.com`** sudah aktif HTTPS & merespons `200 OK` pada:
  - `https://pawsnora.com/api/v1/health/ready`
  - `https://pawsnora.com/privacy` *(Kebijakan Privasi — wajib Play Store)*
  - `https://pawsnora.com/terms` *(Syarat & Ketentuan)*
  - `https://pawsnora.com/account-deletion` *(Penghapusan Akun Mandiri UU PDP — wajib Play Store)*
- [ ] Siapkan **1 akun Pemilik Anabul khusus Reviewer Google** (email sudah terverifikasi, memiliki minimal 1 profil anabul, tidak memakai MFA) untuk diisikan pada bagian **App access** di Play Console.

---

## 2. Pengambilan Token & Setup Firebase Push Notification

### 2A. Cara Mengambil `EXPO_ACCESS_TOKEN` (untuk Backend `.env.prod`)
Token ini digunakan server API Pawsnora (`apps/api`) untuk autentikasi saat mengirim push notification ke `https://exp.host/--/api/v2/push/send`.

1. Login ke **https://expo.dev**.
2. Klik profil/organisasi di kiri atas → buka **Account Settings** (atau **Organization Settings**) → pilih **Access Tokens** (`https://expo.dev/settings/access-tokens`).
3. Klik **Create Token** (pilih *Personal Access Token* atau *Robot Token*).
4. Beri nama mis. `pawsnora-api-prod` → klik **Create**.
5. **Salin token segera** (hanya muncul sekali), lalu simpan di file `.env.prod` server AWS EC2:
   ```env
   EXPO_ACCESS_TOKEN=<PASTE_TOKEN_EXPO_DI_SINI>
   EXPO_PUSH_DISABLED=false
   ```
6. Di server EC2, muat ulang API:
   ```bash
   cd ~/pawsnora && ./scripts/deploy-ec2.sh env
   ```
7. *(Opsional — untuk keamanan ekstra)* Di **Expo Dashboard** → klik organisasi/akun **`pawsnora`** → **Account / Organization Settings → Access Tokens** (`https://expo.dev/accounts/pawsnora/settings/access-tokens`) → pada bagian **Push Security** (bila tersedia di paket/tampilan akun Anda), aktifkan toggle **Enhanced Security for Push Notifications**. Jika toggle tidak tampil atau belum diaktifkan, push notification tetap berjalan normal dan backend Pawsnora tetap otomatis menyertakan header `Authorization: Bearer <EXPO_ACCESS_TOKEN>`.

### 2B. Setup Firebase Cloud Messaging (FCM v1) untuk Android
Tanpa FCM v1, push notification di aplikasi Android hasil build EAS/Play Store tidak akan terkirim.

1. Buka **https://console.firebase.google.com** → buat project (mis. `Pawsnora`).
2. Tambahkan aplikasi **Android** dengan package name persis: **`com.pawsnora.petparent`**.
3. Unduh **`google-services.json`**, letakkan di `C:\Users\fajri.putra\Downloads\pawsnora-mobile\google-services.json` *(file ini sudah otomatis ter-ignore di `.gitignore` agar tidak naik ke GitHub, namun tetap otomatis terbawa oleh `eas build` lewat `.easignore` — jadi Anda **tidak perlu** menulis `GOOGLE_SERVICES_JSON` di file `.env` lokal! Variabel `GOOGLE_SERVICES_JSON` hanya dibutuhkan bila suatu saat Anda melakukan build otomatis lewat CI/GitHub Actions via `eas env:create --type file`)*.
4. Di `app.config.ts`, `android.googleServicesFile` sudah dikonfigurasi otomatis mendeteksi `./google-services.json` maupun env `GOOGLE_SERVICES_JSON`.
5. Masih di **Firebase Console** → **Project Settings** (ikon gerigi) → tab **Service accounts** → klik **Generate new private key** (akan terunduh file bernama **`*firebase-adminsdk-*.json`** — **JANGAN** simpan file ini di repo Git!).
6. Buka **Expo Dashboard** → project **`pawsnora-mobile`** → menu **Credentials** → pilih **Android** → bagian **FCM V1 service account key** → **unggah file `*firebase-adminsdk-*.json`** tersebut *(BUKAN `google-services.json`!)*.

---

## 3. Setup Lingkungan Windows & EAS Environment Variables

### 3A. Konfigurasi Terminal Windows (Wajib di Jaringan Proxy/Antivirus Kantor)
Jika laptop memakai proxy/firewall dengan sertifikat CA internal (menghindari error `unable to verify the first certificate`), aktifkan Windows System CA Store bawaan Node 24:

```powershell
nvm use 24.11.1
$env:NODE_OPTIONS = "--use-system-ca"
```

*(Opsional agar permanen di semua jendela PowerShell baru, jalankan sekali lalu buka ulang terminal:)*
```powershell
[Environment]::SetEnvironmentVariable("NODE_OPTIONS", "--use-system-ca", "User")
```

### 3B. Install EAS CLI & Verifikasi Koneksi Project
```powershell
cd C:\Users\fajri.putra\Downloads\pawsnora-mobile
npm install -g eas-cli
eas login
eas whoami
eas project:info
```
Pastikan `eas project:info` menampilkan:
- `fullName: @pawsnora/pawsnora-mobile`
- `ID: 6d9e8cdb-cf15-47d4-b71f-84c8de403f5e`

### 3C. Daftarkan Environment Variables ke Cloud EAS
Jalankan untuk lingkungan **`production`** (dan ulangi untuk **`preview`** agar `.apk` uji coba juga mengarah ke produksi):

```powershell
# --- Environment: production (untuk .aab Play Store) ---
eas env:create --environment production --name EXPO_PUBLIC_API_BASE_URL --value "https://pawsnora.com/api/v1" --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_WEB_BASE_URL --value "https://pawsnora.com" --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_EAS_PROJECT_ID --value "6d9e8cdb-cf15-47d4-b71f-84c8de403f5e" --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_ADMIN_WHATSAPP_NUMBER --value "628xxxxxxxxxx" --visibility plaintext

# --- Environment: preview (untuk .apk uji coba di HP Android) ---
eas env:create --environment preview --name EXPO_PUBLIC_API_BASE_URL --value "https://pawsnora.com/api/v1" --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_WEB_BASE_URL --value "https://pawsnora.com" --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_EAS_PROJECT_ID --value "6d9e8cdb-cf15-47d4-b71f-84c8de403f5e" --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_ADMIN_WHATSAPP_NUMBER --value "628xxxxxxxxxx" --visibility plaintext
```

*(Untuk mengecek daftar env yang tersimpan di EAS: `eas env:list`.)*

---

## 4. Alur Build & Pengujian di HP Fisik

### 4A. Cek Kesehatan Kode Sebelum Build Cloud
```powershell
cd C:\Users\fajri.putra\Downloads\pawsnora-mobile
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
eas config --platform android --profile preview
```
Pastikan seluruh perintah di atas keluar dengan kode `0` tanpa error.

### 4B. Tahap 1 — Build `.apk` Preview & Tes di HP Android
```powershell
eas build --platform android --profile preview
```
*(Gunakan tambahan `--clear-cache` jika baru mengubah versi `node`/`pnpm` atau `eas.json`.)*
- Saat pertama kali build Android, jika ditanya **"Generate a new Android Keystore?"**, pilih **Yes** agar EAS menyimpan keystore secara aman di cloud.
- Unduh file `.apk` dari tautan/QR yang muncul, pasang di HP Android Mas, lalu uji checklist berikut:
  - [ ] Splash screen & transisi ke Beranda mulus
  - [ ] Registrasi / Login (kata sandi & OTP email) berjalan normal
  - [ ] Izin Lokasi GPS & pencarian cabang terdekat / IGD 24 jam bekerja
  - [ ] Izin Kamera & Galeri (upload foto profil anabul, foto chat cabang, bukti QRIS, post komunitas — `app.config.ts` sudah bebas izin `READ_MEDIA_IMAGES` sehingga mematuhi kebijakan Android System Photo Picker Google Play)
  - [ ] **M33 Portal Anabul:** `+ Tambah Anabul`, catat berat/vaksin mandiri, tampilkan modal **`QR Check-In`** (`PCO-CHK-...`) & uji pindai dari Dashboard Bisnis
  - [ ] **M32 Push Notification:** Izinkan notifikasi di HP, pastikan `POST /me/devices` sukses, lalu tes mention/chat 2-arah (Push Notif aktif tanpa membakar kuota email)/hewan hilang masuk ke bar notifikasi HP saat layar terkunci
  - [ ] Belanja Toko Online (voucher, ongkir, checkout) & Booking Online 24/7
  - [ ] Halaman Legal (`/legal/privacy`, `/legal/terms`), Bantuan, & Penghapusan Akun Mandiri tampil rapi

### 4C. Tahap 2 — Build `.aab` Produksi untuk Google Play Store
Jika seluruh checklist `.apk` di atas lulus:
```powershell
eas build --platform android --profile production
```
- Profil `production` menghasilkan **Android App Bundle (`.aab`)** dan menaikkan `versionCode` otomatis.
- Unduh file `.aab` dari tautan hasil build (atau dari `https://expo.dev` → **Builds**).

---

## 5. Upload & Rilis ke Google Play Console

### 5A. Rilis Pertama (Wajib Upload Manual via Web Play Console)
1. Buka **https://play.google.com/console** → klik **Create app**.
2. Isi **App name** (`Pawsnora`), **Default language** (`Indonesian`), **App or game** (`App`), **Free or paid** (`Free`), setujui deklarasi → **Create app**.
3. Lengkapi seluruh kartu di **Dashboard → Set up your app**:
   - **Privacy policy:** `https://pawsnora.com/privacy`
   - **App access:** Pilih *"All or some functionality is restricted"* → tambahkan akun demo pawrent dari Bagian 1C + instruksi login singkat.
   - **Ads:** Pilih *"No, my app does not contain ads"*.
   - **Content rating (IARC):** Isi kuesioner jujur (konten UGC komunitas anabul ada fitur pelaporan & moderasi).
   - **Target audience:** Pilih **18 and over** (atau **13+**; hindari mencentang target anak-anak di bawah 13 tahun agar tidak terkena kebijakan *Families* yang ketat).
   - **Data safety (Keamanan Data):**
     - Pengumpulan data: **Ya** (Nama, Alamat Email, Nomor Telepon, Lokasi Perkiraan/Presisi saat dipakai, Foto/Video yang diunggah pengguna, ID Perangkat untuk Push Notification).
     - Enkripsi saat transit: **Ya (HTTPS/TLS)**.
     - Permintaan penghapusan akun & data: **Ya** → isi URL **`https://pawsnora.com/account-deletion`**.
     - Data dijual ke pihak ketiga: **Tidak**.
   - **Store settings & Main store listing:** Kategori **Lifestyle** (atau **Medical** / **Shopping** sesuai fokus utama; **Lifestyle** paling aman & cepat lolos review untuk super-app pet parent). Unggah Ikon `512×512`, Feature Graphic `1024×500`, Screenshot, dan deskripsi dari Bagian 1B.
4. Upload file **`.aab`** pertama:
   - Masuk ke **Testing → Internal testing** (untuk tes cepat internal tim) atau **Testing → Closed testing** (wajib 12 tester × 14 hari untuk akun Personal baru) → **Create new release** → unggah `.aab` → isi *Release notes* Bahasa Indonesia → **Next → Save & Rollout**.
5. Setelah lolos tahap testing / review Google, promosikan rilis ke track **Production** (pilih negara target **Indonesia**) dan kirim untuk tinjauan publikasi.

### 5B. Rilis Update Versi Ke-2 dst (Otomatis 1 Perintah via `eas submit`)
Setelah rilis pertama terpasang di Play Console:
1. Buat **Google Play Service Account JSON** di Google Cloud Console (aktifkan *Google Play Android Developer API*), lalu berikan akses *Release manager* di Play Console → **Users and permissions**.
2. Simpan file JSON secara lokal (mis. `google-play-service-account.json`, **JANGAN di-commit ke Git**!) dan daftarkan path-nya di `eas.json` bagian `submit.production.android.serviceAccountKeyPath` (atau serahkan saat diminta interaktif oleh CLI).
3. Untuk rilis versi baru di masa depan:
   - Naikkan `version` di `app.config.ts` (mis. `1.0.0` → `1.1.0`) jika ada fitur baru (`versionCode` sudah naik otomatis oleh EAS).
   - Jalankan:
     ```powershell
     eas build --platform android --profile production --auto-submit
     ```
   - Atau jalankan terpisah:
     ```powershell
     eas submit --platform android --profile production
     ```

---

## 6. Troubleshooting Cepat

| Gejala / Error | Penyebab | Solusi |
|---|---|---|
| `unable to verify the first certificate` saat `eas login` / `eas build` | Proxy/antivirus jaringan memakai CA internal yang belum dibaca Node.js | Jalankan `$env:NODE_OPTIONS = "--use-system-ca"` di PowerShell (Node `v24.11.1`) |
| `ERROR packages field missing or empty` pada `pnpm install` di EAS | `pnpm-workspace.yaml` tidak memiliki `packages: ['.']` atau versi pnpm EAS terlalu lama | Sudah diperbaiki (`packages: ['.']` di `pnpm-workspace.yaml` + `"pnpm": "12.29.0"` di `eas.json`). Jalankan build dengan `--clear-cache` |
| `ERR_PNPM_FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE` | Perubahan `package.json` belum disinkronkan ke `pnpm-lock.yaml` | Jalankan `pnpm install` lalu verifikasi `pnpm install --frozen-lockfile` sebelum `eas build` |
| Push notification Android tidak masuk di HP hasil build `.apk`/`.aab` | Kredensial Firebase FCM v1 belum diunggah atau `EXPO_ACCESS_TOKEN` salah | Cek Bagian 2A & 2B: pastikan `google-services.json` terpasang, FCM V1 key terunggah di Expo Credentials, dan `EXPO_ACCESS_TOKEN` terisi di `.env.prod` |
| Ditolak Google Play karena *Account Deletion* atau *Login Access* | URL hapus akun tidak bisa diakses publik atau reviewer tidak bisa login | Pastikan `https://pawsnora.com/account-deletion` bisa diakses publik tanpa login dan akun demo reviewer di Bagian 1C aktif & terverifikasi |
| Build `.aab` tidak mengubah env `EXPO_PUBLIC_*` | Env hanya diubah di `.env` lokal, bukan di Cloud EAS | Perbarui lewat `eas env:update` / `eas env:create --environment production` lalu jalankan `eas build` ulang |
