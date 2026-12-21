# ADR-0014: Langganan SaaS, Entitlement Fitur Modular & Kebijakan Masa Berakhir (Lapse Policy)

- Status: ACCEPTED
- Tanggal: 2026-12-16 (Diterima: 2026-12-16)
- Decision makers: Product Owner *(Pre-Production Legal Gate: Verifikasi batas minimum arsip kontraktual/peraturan perundang-undangan terhadap DataRetentionPolicy)*
- Menggantikan: Tidak ada
- Digantikan oleh: Tidak ada

## Konteks

Strategi produk inti PetCare OS (`00-PROJECT-CONTEXT.md` §4) adalah satu platform terpadu dengan entitlement fitur modular: sebuah petshop kecil hanya menggunakan ritel/POS/inventaris, sedangkan rumah sakit hewan mengaktifkan modul klinis, farmasi, bedah, dan rawat inap. Saat ini `schema.prisma` belum memiliki seluruh model langganan/entitlement (`Plan`, `PlanEntitlement`, `Subscription`, `SubscriptionItem`, `OrganizationEntitlement`, `UsageRecord`), dan belum ada kebijakan backend yang mengatur penurunan paket (downgrade) atau kedaluwarsa langganan.

## Masalah

Tanpa entitlement yang ditegakkan di backend, pembatasan fitur (feature gating) semata-mata bergantung pada penyembunyian tautan sidebar di UI—melanggar `CLAUDE.md` ("UI visibility is not authorization"). Sebaliknya, memblokir secara keras seluruh tenant seketika saat pembayaran langganan SaaS berakhir/tertunggak berisiko memutus akses staf veteriner dari membaca riwayat medis pasien aktif yang kritis serta faktur keuangan yang diwajibkan secara hukum.

## Keputusan

Mengadopsi **Entitlement Fitur Modular yang Ditegakkan di Server dengan Kontinuitas Baca-Saja (Read-Only) Klinis/Keuangan yang Aman Saat Masa Berakhir (Lapse) atau Penurunan Paket (Downgrade)**:

1. **Model Data SaaS Kanonis:**
   - Katalog platform: `Plan` (`code`, `name`, `billingInterval`, `isActive`) dan `PlanEntitlement` (`planId`, `featureCode`, `entitlementType: BOOLEAN | LIMIT`, `limitValue?`).
   - Langganan tenant: `Subscription` (`organizationId`, `planId`, `status: TRIALING | ACTIVE | PAST_DUE | GRACE_PERIOD | SUSPENDED | CANCELLED`, `currentPeriodStart`, `currentPeriodEnd`, `graceEndsAt`), `SubscriptionItem` (modul add-on/kuota cabang), `OrganizationEntitlement` (entitlement efektif yang telah diselesaikan per `organizationId` + `featureCode`, mendukung default paket ditambah add-on/override eksplisit), dan `UsageRecord` (penghitungan terukur: cabang aktif, kuota staf, byte penyimpanan, notifikasi bulanan).
2. **Pemisahan `BusinessType` vs `OrganizationEntitlement`:**
   - `Organization.businessType` (`PETSHOP`, `VETERINARY_PRACTICE`, `VETERINARY_CLINIC`, `ANIMAL_HOSPITAL`, `MIXED`) semata-mata berfungsi sebagai **preset onboarding / profil terminologi UI** (seeding peran default dan modul yang direkomendasikan), **BUKAN** gerbang otorisasi.
   - Seluruh pemeriksaan akses modul mengevaluasi `OrganizationEntitlement` secara eksklusif melalui Tahap 4 pipeline guard backend (`ADR-0008`).
3. **Kode Fitur Modul Granular:** Tetapkan kunci fitur stabil yang selaras dengan bounded context (misalnya, `module.pos`, `module.inventory`, `module.procurement`, `module.grooming`, `module.boarding`, `module.clinical`, `module.pharmacy`, `module.hospital`, `module.surgery`, `module.laboratory`, `module.customer_portal`, `module.webhooks`, `limit.max_branches`, `limit.max_staff`).
4. **Kebijakan Penurunan Paket & Masa Berakhir Langganan yang Aman (Default Dapat Dikonfigurasi):**
   - **`PAST_DUE` / `GRACE_PERIOD`:** Akses operasional penuh tetap berlanjut disertai banner penagihan admin yang mencolok dan notifikasi pengingat selama jendela masa tenggang yang dapat dikonfigurasi (**default awal: `gracePeriodDays = 14` hari**, dapat dikonfigurasi per paket/kontrak).
   - **`SUSPENDED` / `CANCELLED` atau Penurunan Modul:**
     - **Mutasi baru** (membuat encounter baru, resep, penjualan, rawat inap, pemesanan) pada modul yang dinonaktifkan diblokir dengan `403 FORBIDDEN` (`ENTITLEMENT_REQUIRED` / `SUBSCRIPTION_SUSPENDED`).
     - **Kontinuitas Baca-Saja (Read-Only) & Ekspor Historis:** Staf organisasi yang berwenang tetap mempertahankan **akses tampilan baca-saja dan ekspor data** atas rekam medis historis (`Pet`, `Encounter` yang telah difinalisasi, `VaccinationRecord`, `Prescription`, `DischargeSummary`) dan catatan keuangan historis (`Invoice`, `Payment`, `CreditNote`) selama jendela arsip pasca-berakhir yang dapat dikonfigurasi (**default awal: minimum `postLapseReadOnlyDays = 365` hari**, tidak pernah lebih pendek dari batas minimum peraturan perundang-undangan yang berlaku dalam `DataRetentionPolicy` setelah diverifikasi oleh penasihat hukum di bawah `OQ-25`).
5. **Audit & Caching:** Evaluasi entitlement di-cache di Redis di bawah kunci `org:{orgId}:entitlements` dan segera diinvalidasi pada event outbox `subscription.changed`.

Status diperbarui menjadi `ACCEPTED` pada 2026-12-16 setelah persetujuan eksplisit dari Product Owner.

## Alternatif yang Dipertimbangkan

- **Penguncian keras saat langganan kedaluwarsa (memblokir seluruh baca & tulis API):** Penegakan penagihan paling sederhana, tetapi menciptakan risiko keselamatan pasien yang tidak dapat diterima (klinisi tidak dapat membaca alergi/pengobatan hewan peliharaan) serta potensi pelanggaran kepatuhan hukum/pajak.
- **Pembatasan fitur semata-mata berdasarkan `Organization.businessType`:** Kaku—mencegah petshop menambahkan Grooming atau klinik menambahkan add-on Rawat Inap/Bedah secara selektif.
- **Feature flag khusus UI:** Sangat mudah dilewati melalui panggilan REST langsung; melanggar `CLAUDE.md`.

## Konsekuensi

- **Positif:** Pengemasan komersial yang bersih di seluruh 6 segmen target; nol bypass fitur tanpa otorisasi; penanganan downgrade/kedaluwarsa yang aman bagi pasien; batas penggunaan yang terukur.
- **Trade-off:** Setiap controller/modul harus mendeklarasikan `@RequireEntitlement('module.xxx')` yang dibutuhkan dan membedakan *akses historis baca-saja* dari *penulisan operasional baru*; memerlukan sinkronisasi entitlement saat langganan berubah.

## Implikasi Keamanan

- Admin tenant tidak dapat memodifikasi sendiri `Subscription` atau `OrganizationEntitlement` secara langsung; mutasi terjadi secara ketat melalui webhook checkout penagihan SaaS yang terverifikasi atau aksi `PLATFORM_ADMIN` yang diaudit (`ADR-0011`).

## Skalabilitas dan Operasional

- Membaca cache `org:{orgId}:entitlements` menambah overhead minimal pada Tahap 4 pipeline guard; penghitung `UsageRecord` diperbarui secara asinkron atau melalui pekerjaan agregasi berkala (`ADR-0010`) dengan pemeriksaan keras transaksional pada batas diskrit (`limit.max_branches`, `limit.max_staff`).

## Catatan Implementasi

- Tambahkan `Plan`, `PlanEntitlement`, `Subscription`, `SubscriptionItem`, `OrganizationEntitlement`, dan `UsageRecord` ke `schema.prisma` pada Fase 3; tegakkan guard `@RequireEntitlement()` pada Slice 1.
- Konfirmasikan durasi masa tenggang yang tepat dan jendela arsip baca-saja pasca-pembatalan dengan Product Owner dan penasihat hukum (`OQ-03`, `OQ-25`).

## Referensi

- `00-PROJECT-CONTEXT.md` (§3, §4)
- `01-DATA-ARCHITECTURE.md` (§4)
- `03-API-CONTRACT.md` (§15)
- `docs/analysis/OPEN_QUESTIONS.md` (`OQ-02`, `OQ-03`)
- ADR Terkait: `ADR-0003`, `ADR-0005`, `ADR-0008`, `ADR-0010`, `ADR-0011`, `ADR-0017`
