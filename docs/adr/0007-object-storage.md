# ADR-0007: Penyimpanan Objek Privat (Private Object Storage)

- Status: ACCEPTED
- Date: 2026-11-23 (Direvisi & Diterima untuk Arsitektur S3-Compatible: 2026-12-16)
- Decision makers: Product Owner *(Pre-Production Legal Gate: Tinjauan residensi data Indonesia menentukan pemilihan penyedia produksi akhir)*
- Supersedes: None
- Superseded by: None

## Konteks

PetCare OS menyimpan foto pasien, lampiran encounter klinis (PDF lab, citra diagnostik, hasil pindaian persetujuan/consent), foto grooming sebelum/sesudah, serta invoice/sertifikat yang dihasilkan sistem. Banyak dari berkas ini berisi PII pelanggan yang sensitif atau dokumentasi medis veteriner.

## Masalah

Menyimpan berkas privat di bucket publik membocorkan rekam medis dan data pelanggan yang sensitif melalui URL yang dapat ditebak atau dibagikan. Melakukan streaming seluruh unggahan/unduhan biner melalui NestJS menguras memori dan bandwidth API. Sementara itu, mengunggah langsung ke penyimpanan objek tanpa metadata ACL, validasi MIME/malware, isolasi kunci tenant, kunci penghapusan rekam terfinalisasi, dan koordinasi pencadangan (backup) memunculkan risiko stored-XSS, akses berkas lintas tenant, pembengkakan penyimpanan yatim (orphan storage bloat), serta referensi rusak setelah pemulihan PITR basis data.

## Keputusan

Mengadopsi **Penyimpanan Objek Privat Kompatibel-S3 (Target Awal Cloudflare R2 melalui Adapter S3 Tipis) yang Diatur oleh Metadata `FileAsset` PostgreSQL & Signed URL Berumur Pendek**:

1. **Bucket Privat & Adapter S3 yang Dapat Dikonfigurasi Lingkungan:** Seluruh bucket bersifat privat secara ketat (nol kebijakan baca/tulis publik). Akses penyimpanan melalui adapter kompatibel-S3 tipis yang dikendalikan konfigurasi lingkungan (`STORAGE_PROVIDER=MINIO_LOCAL | CLOUDFLARE_R2 | AWS_S3_JAKARTA`). Pengembangan menggunakan MinIO (Docker lokal) dan staging menargetkan **Cloudflare R2** demi keekonomian nol biaya egress. Apabila tinjauan hukum/residensi data Indonesia (`OQ-25`) mewajibkan penyimpanan di dalam negeri sebelum peluncuran produksi, peralihan produksi ke **AWS S3 Jakarta (`ap-southeast-3`)** atau **GCS Jakarta (`asia-southeast2`)** hanya memerlukan perubahan konfigurasi lingkungan/infrastruktur tanpa menulis ulang kode aplikasi sama sekali.
2. **Registri `FileAsset` PostgreSQL yang Otoritatif:** Setiap objek tersimpan memiliki baris `FileAsset` yang menyimpan `organizationId`, `branchId?`, `storageProvider`, `bucket`, `objectKey`, `originalFileName`, `declaredMimeType`, `verifiedMimeType`, `sizeBytes`, `checksumSha256`, `ownerResourceType`, `ownerResourceId`, `uploadStatus` (`PENDING`, `QUARANTINED`, `READY`, `REJECTED`, `DELETED`), `isLockedByFinalizedRecord`, `isSharedWithCustomer`, `uploadedByUserId`, dan `createdAt`.
3. **Kunci Objek Terisolasi Tenant yang Tidak Dapat Diprediksi:** Menegakkan kunci yang dihasilkan server `{organizationId}/{yyyy}/{mm}/{fileAssetId}` (tidak pernah menggunakan nama berkas mentah klien atau ID berurutan).
4. **Alur Unggah Langsung 3 Langkah yang Aman & Unduhan Terotorisasi:**
   - `POST /api/v1/files/upload-url`: Memvalidasi authZ, entitlement, tipe MIME yang diizinkan, dan ukuran berkas maksimum; membuat `FileAsset(PENDING)` dan mengembalikan presigned PUT URL berumur pendek (misalnya, 5 menit) dengan batasan content-length/type.
   - Klien mengunggah langsung ke penyimpanan; kemudian memanggil `POST /api/v1/files/:id/confirm`: mengubah status ke `QUARANTINED` dan mengantrekan pekerjaan validasi/pemindaian malware asinkron (`ADR-0010`) yang memverifikasi **magic bytes**, menolak **SVG/HTML/executable** aktif (mencegah Stored XSS), menghapus metadata EXIF GPS pada foto yang dapat dibagikan ke luar, dan menetapkan status `READY` (atau `REJECTED` + penghapusan karantina).
   - `GET /api/v1/files/:id/download-url`: Menegakkan otorisasi RBAC/org/branch/sumber daya secara penuh (`ADR-0008`), mencatat `medical_access_logs` (`ADR-0017`) untuk berkas klinis, dan mengembalikan signed GET URL berumur pendek (60–300 detik) dengan `Content-Disposition: attachment` (atau inline aman khusus untuk gambar raster/PDF terverifikasi pada domain terisolasi).
5. **Kunci Imutabilitas & Koordinasi Pencadangan (Backup):**
   - Berkas yang ditautkan ke encounter/consent/surgery berstatus `FINALIZED` (`ADR-0005`) memiliki `isLockedByFinalizedRecord = true` dan tidak dapat dihapus melalui panggilan API standar.
   - Mengaktifkan **Object Versioning + penghapusan permanen tertunda (delayed hard-deletion)** (melebihi jendela retensi PITR PostgreSQL) sehingga pemulihan PostgreSQL ke titik waktu sebelumnya tidak pernah menunjuk ke objek yang sudah dihapus permanen.
   - Pekerjaan pembersihan BullMQ terjadwal menghapus unggahan yatim `PENDING` yang berusia lebih dari 24 jam.

Status diperbarui menjadi `ACCEPTED` (Arsitektur Adapter Privat Kompatibel-S3 dengan Pre-Production Data-Residency Gate) pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang dipertimbangkan

- **AWS S3 Jakarta (`ap-southeast-3`) sejak hari pertama:** Menjamin residensi di dalam wilayah Indonesia secara langsung dengan dukungan KMS/WORM yang matang, dengan biaya egress dan operasional yang lebih tinggi; tetap menjadi opsi cadangan drop-in yang bersih melalui adapter S3 apabila `OQ-25` mensyaratkannya.
- **Streaming proxy API NestJS untuk seluruh unggahan/unduhan:** Menyembunyikan endpoint penyimpanan sepenuhnya, tetapi mengonsumsi RAM/bandwidth server API secara signifikan di bawah unggahan foto klinis dan grooming yang konkuren.
- **Penyimpanan `bytea` PostgreSQL:** Menyederhanakan pencadangan atomik, tetapi membengkakkan ukuran basis data, menurunkan kecepatan PITR, dan meningkatkan biaya DB secara drastis.

## Konsekuensi

- **Positif:** Nol paparan publik terhadap berkas medis; transfer langsung yang dapat diskalakan; perlindungan anti-XSS/malware dan lintas tenant yang kuat; koordinasi PITR yang aman; portabel lintas penyedia kompatibel-S3.
- **Trade-off:** Memerlukan manajemen siklus hidup `FileAsset`, endpoint API presigned (`/files/*`), worker pemindaian/pembersihan latar belakang, dan konfigurasi CORS pada bucket penyimpanan.

## Implikasi keamanan

- Otorisasi sisi server terjadi pada setiap penerbitan signed URL; signed URL cepat kedaluwarsa (60–300 detik) untuk membatasi risiko penerusan tautan.
- Inspeksi magic-byte + pelarangan unggahan HTML/SVG menghilangkan vektor stored-XSS; enkripsi sisi server (SSE) melindungi objek saat diam (at rest).
- Pengujian akses berkas lintas tenant dan pengujian MIME-spoofing wajib lulus sebelum rilis (`SECURITY_REVIEW.md` `SEC-16`).

## Skalabilitas dan operasional

- Penyimpanan diskalakan secara independen dari kapasitas API/PostgreSQL; aturan siklus hidup secara otomatis mengkedaluwarsakan versi non-current lama setelah jendela retensi yang dikonfigurasi (`ADR-0017`).

## Catatan implementasi

- Tambahkan model `FileAsset` pada Phase 3 (`schema.prisma`), endpoint `/files/*` pada Phase 4 (`03-API-CONTRACT.md`), dan verifikasi yurisdiksi/residensi R2 bersama konsultan hukum (`OQ-25`) sebelum peluncuran produksi.

## Referensi

- `01-DATA-ARCHITECTURE.md`
- `04-UI-UX-WIREFRAMES.md`
- `docs/analysis/SECURITY_REVIEW.md` (`SEC-16`)
- `docs/analysis/OPEN_QUESTIONS.md` (`OQ-25`)
- ADR terkait: `ADR-0002`, `ADR-0005`, `ADR-0008`, `ADR-0010`, `ADR-0017`
