# ADR-0005: Imutabilitas Rekam Medis (Medical Record Immutability)

- Status: ACCEPTED
- Date: 2026-11-23 (Direvisi & Diterima untuk Engineering Baseline: 2026-12-16)
- Decision makers: Product Owner *(Clinical Production Release Gate: Validasi praktisi dokter hewan wajib sebelum penggunaan klinis langsung)*
- Supersedes: None
- Superseded by: None

## Konteks

Rekam klinis veteriner (catatan SOAP `Encounter`, observasi, diagnosis, rencana perawatan/prosedur, catatan bedah/anestesi, rekam vaksinasi, ringkasan kepulangan, dan berkas diagnostik terlampir) berfungsi baik untuk perawatan pasien berkelanjutan maupun akuntabilitas medikolegal. Klinisi harus dapat menyusun draf dan menyimpan otomatis (autosave) catatan selama kunjungan, lalu memfinalisasinya menjadi rekam permanen yang dapat diaudit.

## Masalah

Mengizinkan pengeditan atau penghapusan diam-diam pasca-finalisasi menghancurkan asal-usul (provenance) medikolegal dan kepercayaan klinis. Sebaliknya, mengunci hanya baris induk `Encounter` sementara membiarkan catatan anak (`Observation`, `EncounterDiagnosis`, `ProcedureExecution`, `FileAsset` terlampir) tetap mutabel menciptakan celah integritas. Selain itu, autosave SOAP konkuren tanpa optimistic locking dapat menimpa observasi klinis secara diam-diam, dan transisi `VOIDED` / `PENDING_REVIEW` yang ambigu menimbulkan kebingungan alur kerja.

## Keputusan

Mengadopsi **Rekam Klinis Terfinalisasi yang Imutabel dengan `MedicalAmendment` Append-Only yang Dapat Ditelusuri**:

1. **Fase Draf & Konkurensi Optimistis:** Selama `Encounter.status` bernilai `DRAFT`, `IN_PROGRESS`, atau `PENDING_REVIEW`, klinisi yang berwenang dapat mengedit dan menyimpan otomatis catatan menggunakan optimistic locking (bilangan bulat `version` diperiksa pada setiap penulisan, mengembalikan `409 OPTIMISTIC_LOCK_CONFLICT` pada pengeditan basi).
2. **Finalisasi Atomik & Batas Pembekuan Lengkap:** Mengeksekusi `POST /encounters/:id/finalize` secara atomik memverifikasi kewenangan klinisi, field wajib, atestasi (`attestation: true`, `finalizationNote`), serta menyimpan `finalizedAt`, `finalizedByUserId`, dan `status = FINALIZED` + event audit/outbox. Setelah `FINALIZED`, **seluruh agregat encounter dibekukan menjadi hanya-baca (read-only)**, termasuk:
   - Field header SOAP (`chiefComplaint`, `subjective`, `objective`, `assessment`, `plan`);
   - Catatan anak `Observation`, `EncounterDiagnosis`, `TreatmentPlan`/`ProcedureExecution` milik encounter tersebut;
   - Lampiran `FileAsset` klinis yang ditautkan (`isLockedByFinalizedRecord = true` pada `ADR-0007`).
3. **Amendemen Append-Only (`MedicalAmendment`):** Koreksi atau penambahan setelah finalisasi tidak pernah mengubah baris asli. Sebagai gantinya, klinisi yang berwenang membuat `MedicalAmendment` imutabel yang menautkan `encounterId`, `amendmentType` (`ADDENDUM`, `CORRECTION`, `ENTERED_IN_ERROR`), opsional `targetRecordType`/`targetRecordId`/`targetSection`, `previousValueSnapshot` (jika berlaku), `amendedContent`, `reason` (wajib), `authorUserId`, dan `createdAt`. Status encounter beralih ke `AMENDED` sementara konten asli tetap terlihat secara permanen berdampingan dengan amendemen kronologis.
4. **Semantik `VOIDED` yang Ketat:** `VOIDED` diizinkan **hanya sebelum finalisasi** (membatalkan draf encounter yang keliru dengan `voidedAt`, `voidedByUserId`, `voidReason`). Entri salah pasien atau keliru pasca-finalisasi tidak pernah dihapus diam-diam atau di-void secara paksa; entri tersebut ditandai melalui `MedicalAmendment` bertipe `ENTERED_IN_ERROR` yang mempertahankan provenance penuh (tunduk pada tinjauan praktisi dokter hewan).
5. **Cakupan Lintas Dokumen:** Pola draft -> finalized -> append-only amendment yang sama berlaku untuk catatan operatif/anestesi `Surgery`, `DischargeSummary`, `Consent` (imutabel setelah ditandatangani), dan `VaccinationRecord` (setelah diverifikasi).
6. **Mandatory Pre-Production Clinical & Legal Release Gate (Klausul Persetujuan Opsi 2):** ADR ini berstatus `ACCEPTED` secara ketat sebagai **engineering baseline** (draft -> finalisasi atomik -> batas pembekuan lengkap -> `MedicalAmendment` append-only + hook `ClinicalProtocol` yang dapat dikonfigurasi) agar pekerjaan skema, API, dan pengembangan/staging dapat berlanjut tanpa melakukan hardcoding protokol klinis. **Alur kerja klinis TIDAK BOLEH diberi label siap produksi atau di-deploy ke pasien langsung** hingga praktisi dokter hewan yang berkualifikasi memvalidasi persyaratan penandatanganan klinis per jenis dokumen, aturan supervisi `PENDING_REVIEW`, dan penanganan `ENTERED_IN_ERROR` (`OQ-15`, `OQ-16`, `OQ-26`), dengan kepatuhan ketat terhadap `CLAUDE.md`.

Status diperbarui menjadi `ACCEPTED` (Engineering Baseline dengan Mandatory Clinical Production Release Gate) pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang dipertimbangkan

- **Snapshot dokumen berversi penuh per pengeditan:** Menyimpan salinan lengkap encounter + seluruh catatan anak untuk setiap koreksi; lebih mudah untuk ekspor point-in-time, tetapi menduplikasi graf anak berukuran besar dan mempersulit analitik terstruktur.
- **Tabel klinis mutabel + log audit diff JSON:** UI sederhana, tetapi mengorbankan integritas medikolegal karena tabel utama tidak lagi mencerminkan rekam klinis yang awalnya diatestasi.

## Konsekuensi

- **Positif:** Keselamatan klinis dan ketahanan hukum yang kuat; jejak audit jelas antara atestasi asli vs amendemen berikutnya; mencegah pembaruan hilang diam-diam (silent lost updates) saat autosave SOAP.
- **Trade-off:** UI harus menampilkan rekam terfinalisasi + amendemen kronologis berdampingan secara jelas (`04-UI-UX-WIREFRAMES.md`); memerlukan validasi alur kerja dokter hewan sebelum persetujuan produksi.

## Implikasi keamanan

- Hanya role yang berkualifikasi dan berwenang (`ADR-0008`) yang boleh memfinalisasi atau mengamendemen rekam klinis; `medical_amendments` bersifat append-only (cabut `UPDATE`/`DELETE` dari role DB aplikasi).
- Pembacaan dan pengunduhan rekam medis dicatat dalam log audit akses medis khusus (`ADR-0017`).
- Rekam klinis terfinalisasi tetap dapat dibaca/diekspor selama masa tenggang/berakhirnya langganan SaaS (`ADR-0014`) dan dilindungi dari permintaan penghapusan destruktif oleh pelanggan (`ADR-0017`).

## Skalabilitas dan operasional

- Baris `MedicalAmendment` berukuran kecil dan diindeks pada `(organizationId, encounterId, createdAt)`.
- Encounter terbekukan yang hanya-baca sangat mudah di-cache setelah finalisasi (hanya diinvalidasi saat pembuatan amendemen baru).

## Catatan implementasi

- Tambahkan `MedicalAmendment`, `finalizedByUserId`, `attendingUserId`, `attestation`, `version`, dan metadata void ke `schema.prisma` pada Phase 3.
- Jangan memberi label alur kerja klinis sebagai siap produksi sampai tinjauan praktisi dokter hewan (`OQ-15`, `OQ-16`) lulus (`CLAUDE.md`).

## Referensi

- `00-PROJECT-CONTEXT.md`
- `01-DATA-ARCHITECTURE.md`
- `03-API-CONTRACT.md`
- `CLAUDE.md`
- `docs/analysis/OPEN_QUESTIONS.md` (`OQ-15`, `OQ-16`, `OQ-26`)
- ADR terkait: `ADR-0002`, `ADR-0003`, `ADR-0007`, `ADR-0008`, `ADR-0012`, `ADR-0014`, `ADR-0015`, `ADR-0017`
