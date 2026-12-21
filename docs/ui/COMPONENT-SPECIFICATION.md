# PetCare OS — Spesifikasi Sistem Desain, Komponen Pakai Ulang, Formulir, Tabel, Status, Responsivitas & Aksesibilitas (v1)

- **Acuan Terselaraskan:** `03-API-CONTRACT.md` (JSON `snake_case`, `Decimal` sebagai string, 19 rute idempoten, 14 agregat berversi), `docs/api/API-ERROR-CATALOG.md` (42 `error.sub_code` kanonis), `docs/api/OPENAPI.yaml` (`v1.0.0`), dan penutupan audit `AR-36`–`AR-39`.
- **Tech Stack Frontend Terkunci:** **Next.js App Router + TypeScript**, **TanStack Query (`@tanstack/react-query`)** untuk *fetching, caching & mutations*, **TanStack Table (`@tanstack/react-table`)** untuk seluruh *DataTable* & grid operasional, serta **Zustand** untuk *client-only / ephemeral UI state*.
- **Batasan Implementasi:** Hanya spesifikasi arsitektur UX — nol kode implementasi frontend yang dibuat pada Fase 5.

---

## 0. Arsitektur Tech Stack Frontend & Pemisahan State

Untuk menjaga keselamatan multi-tenant, performa tabel klinis/keuangan bervolume tinggi, serta kebersihan *separation of concerns*, seluruh aplikasi frontend wajib mengikuti pembagian peran 3 pustaka inti berikut:

| Lapisan | Pustaka Terpilih | Tanggung Jawab Utama | Batas & Larangan Ketat (Keamanan Multi-Tenant) |
|---|---|---|---|
| **Server State & Data Fetching** | **TanStack Query (React Query)** | Seluruh `GET` (daftar, detail, timeline, saldo stok), *cursor pagination* (`useInfiniteQuery` / kursor deterministik), `useMutation` dengan `Idempotency-Key` & `version`, invalidasi cache terarah pasca-mutasi, serta integrasi dengan klien TypeScript hasil codegen `docs/api/OPENAPI.yaml`. | • **Wajib Tenant/Branch Query Key Scoping:** Seluruh `queryKey` data tenant wajib menyertakan prefix `['org', organizationId, ...]` (dan `['org', organizationId, 'branch', branchId, ...]` untuk data cabang) agar cache tidak pernah bocor lintas tenant/cabang.<br>• **Wajib `queryClient.clear()`** secara eksplisit pada `POST /auth/logout`, `401 SESSION_REVOKED`, atau perpindahan `Organization`.<br>• **Optimistic Update Terbatas:** Hanya diizinkan pada aksi reversibel berisiko rendah (mis. `PATCH /notifications/:id/read`); **DILARANG** pada mutasi ireversibel/klinis/keuangan/stok (`finalize`, `dispense`, `issue`, `payment`, `refund`, `stock-adjustment`). |
| **Data Table & Grid Operasional** | **TanStack Table (`@tanstack/react-table`)** | Fondasi *headless* tunggal untuk seluruh komponen `DataTable`, `InventoryLedgerTable`, `StockCountGrid`, dan daftar audit/invoice/antrean. | • Seluruh paginasi dan pengurutan dijalankan di sisi server (`manualPagination: true`, `manualSorting: true`) terhubung ke `next_cursor` & allow-listed `sort` TanStack Query.<br>• *Blind Stock Opname*: kolom `system_quantity` & `variance_quantity` dikecualikan langsung dari definisi kolom TanStack Table saat `is_blind_count = true` di status `DRAFT`/`IN_PROGRESS`.<br>• Mendukung *column pinning* (kolom pengenal kiri & aksi kanan), navigasi kibor, dan pelipatan kartu seluler (`<768px`). |
| **Client & Ephemeral UI State** | **Zustand** | Khusus menyimpan *client-only state* yang tidak dimiliki server:<br>• `uiShellStore`: status collapse sidebar, densitas tabel (*compact/comfortable*), status modal/drawer, `GlobalCommandSearch` (`Cmd+K`), status banner luring.<br>• `posCartStore`: keranjang POS sementara sebelum commit ke `POST /sales` (diberi scope `branchId` pada tab aktif).<br>• `clinicalDraftStore`: penyangga ketahanan draf SOAP tingkat tab (`sessionStorage` terisolasi per `(organization_id, branch_id, encounter_id)`).<br>• `unsavedGuardStore`: penanda *dirty form* untuk memicu `UnsavedDraftGuard` sebelum pindah cabang/rute. | • **DILARANG menduplikasi server state** (daftar pasien, faktur, resep, izin RBAC, entitlement) ke dalam store Zustand — sumber kebenaran server state tetap 100% TanStack Query.<br>• **DILARANG menyimpan `X-Organization-Id` atau `X-Branch-Id`** di `localStorage` persisten Zustand lintas tab (wajib tetap terikat URL rute per tab sesuai `AR-36`). |

---

## 1. Sistem Visual & Token Desain Semantik

| Grup Token | Spesifikasi & Aturan Ergonomi Klinis |
|---|---|
| **Permukaan (Basis Netral)** | Kanvas netral terang berstandar klinis yang tenang (`surface-canvas`, `surface-card`, `surface-subtle`, `border-default`) untuk meminimalkan silau selama shift dokter hewan dan kasir 8–12 jam. |
| **Warna Primer Merek** | Satu rona warna merek utama yang dapat dikonfigurasi, dikhususkan secara ketat untuk aksi primer, status navigasi aktif, dan cincin fokus — tidak pernah disalahgunakan sebagai latar belakang halaman yang ramai. |
| **Warna Status Semantik (Jangan Pernah Hanya Warna)** | Setiap token status WAJIB memasangkan **Warna + Ikon + Label Teks**:<br>• `status-neutral` (abu-abu slate): `DRAFT`, `PENDING`, `WAITING`, `BOOKED`<br>• `status-info` (biru): `IN_PROGRESS`, `CHECKED_IN`, `SHIPPED`, `AUTHORIZED`<br>• `status-success` (hijau zamrud): `FINALIZED`, `CONFIRMED`, `SUCCEEDED`, `PAID`, `COMPLETED`, `READY`<br>• `status-warning` (kuning amber): `PENDING_REVIEW`, `PARTIALLY_DISPENSED`, `PARTIALLY_PAID`, `EXPIRING_SOON`, `SERIOUS`, `GRACE_PERIOD`<br>• `status-danger` (merah mawar): `CRITICAL`, `ALLERGY_SEVERE`, `BATCH_EXPIRED`, `BATCH_RECALLED`, `OVERDUE`, `DECEASED`, `DENIED`<br>• `status-amended` (ungu violet): `AMENDED` *(dibedakan dari `FINALIZED` agar klinisi langsung mengenali amandemen pasca-finalisasi)* |
| **Tipografi & Angka** | Skala UI sans-serif yang bersih (`12px` takarir / `14px` isi & tabel / `16px` bagian / `20–24px` judul halaman) + **wajib `font-variant-numeric: tabular-nums`** (digit sejajar monospace) untuk seluruh total mata uang, kuantitas stok, tanda vital, stempel waktu, dan kode batch. |
| **Spasi & Kepadatan** | **Kisi spasi 8-poin** yang ketat (`4px` celah mikro rapat, `8px`, `16px`, `24px`, `32px`); kepadatan tabel yang dapat diubah antara ringkas (*compact*) vs nyaman (*comfortable*) untuk resepsionis/POS dibandingkan pencatatan bangsal di tablet. |

---

## 2. Katalog Komponen Pakai Ulang

### 2.1 Komponen Shell Aplikasi & Konteks
| Komponen | Properti Utama / Kontrak Data | Aturan Perilaku & Keselamatan |
|---|---|---|
| `AppShell` | `org`, `activeBranch`, `entitlements`, `effectivePermissions`, `subscriptionStatus` | Merender Bilah Atas Tingkat-1, Bilah Samping Lipat Tingkat-2, Banner Langganan/Luring, dan Navigasi Bawah Seluler Tingkat-4. |
| `OrganizationSwitcher` | `memberships[]`, `activeOrgSlug` | Diisi semata-mata dari `GET /me/organizations`. Tersembunyi/statis saat `memberships.length === 1`. Memicu `UnsavedDraftGuard` sebelum menavigasi ke `/org/[targetSlug]/...`. |
| `BranchSwitcher` | `permittedBranches[]`, `activeBranchCode`, `branchScopeMode` | Menentukan `X-Branch-Id` secara ketat dari rute URL (tidak pernah dari penyimpanan global bersama — menutup `AR-36`). Menyusut menjadi label statis halus ketika `branches.length === 1`; menampilkan pil cabang kontras tinggi ketika `> 1`. Memicu `UnsavedDraftGuard` sebelum berpindah cabang. |
| `GlobalCommandSearch` | Pemicu `Cmd/Ctrl + K` | Kueri `pg_trgm` ber-debounce `300ms` yang hanya memanggil endpoint yang diizinkan bagi pemanggil (`GET /customers`, `/pets`, `/products`). Nol kueri tidak sah yang dikirim. |
| `ContextBannerStack` | `subscriptionStatus`, `isOnline`, `isCrossBranchReadOnly` | Menampilkan banner non-tutup berdasarkan urutan prioritas: (1) Banner kontingensi luring, (2) Banner hanya-baca historis `SUBSCRIPTION_SUSPENDED` (`ADR-0014`), (3) Banner klinis hanya-baca lintas cabang (`ADR-0003`), (4) Peringatan perpanjangan `GRACE_PERIOD`. |

### 2.2 Komponen Keselamatan Klinis, Asal Data (*Provenance*) & Status
| Komponen | Properti Utama / Kontrak Data | Aturan Perilaku & Keselamatan |
|---|---|---|
| `StatusBadge` | `domain`, `status`, `size` | Merender Warna + Ikon Semantik + Label Terlokalisasi (`i18n` dari enum, tidak pernah string mentah backend). |
| `ProvenanceBadge` | `provenance: CLINICIAN_VERIFIED \| OWNER_REPORTED \| IMPORTED`, `verifiedBy?`, `verifiedAt?` | Membedakan secara visual fakta terverifikasi klinisi (perisai centang solid) dari catatan laporan pemilik atau hasil impor (lencana info bergaris luar) pada `PetAllergy` & `PetCondition`. |
| `PatientHeader` | `pet`, `primaryOwner`, `allergies[]`, `conditions[]`, `latestWeight`, `activeBranch` | Header ringkas melekat (*sticky*) yang disematkan di seluruh Pasien 360, Kunjungan SOAP, Resep, Bagan Rawat Inap, dan Stepper Bedah. Merender **pil peringatan Alergi & Kondisi Kronis berkontras tinggi secara persisten** (`aria-live="polite"`) beserta `weight_kg` + stempel waktu. |
| `MedicalTimeline` | `petId`, `types[]`, `cursor` | Merender peristiwa lintas cabang secara kronologis (`GET /pets/:id/timeline`), menandai setiap entri dengan **lencana Cabang Asal**, nama klinisi, dan status tak dapat diubah (`FINALIZED` / `AMENDED`). |
| `VitalSignCard` | `metricCode`, `value`, `unit`, `observedAt`, `recorder` | Angka tabular beserta stempel waktu sumber & pencatat; hanya menyoroti penanda di luar rentang apabila didorong oleh metadata `ClinicalProtocol` / `ObservationType` yang dikonfigurasi klinik (tidak pernah ambang klinis *hardcoded*). |

### 2.3 Komponen Input, Formulir & Berkas Privat
| Komponen | Properti Utama / Kontrak Data | Aturan Perilaku & Keselamatan |
|---|---|---|
| `DecimalMoneyInput` | `value: string`, `currencyCode: string`, `allowNegative?: boolean` | Memformat tampilan sesuai lokal (`id-ID` `Rp 150.000`, `en-US` `$150.00`) sambil mengeluarkan **string basis-10 ketat (`"150000.0000"`)** yang sesuai dengan `MoneyDecimalString` (`^\-?\d+(\.\d{1,4})?$`). Tidak pernah dikonversi melalui matematika float IEEE-754 JS untuk total. |
| `DecimalQuantityInput` | `value: string`, `unitLabel`, `maxPrecision: 6` | Mengeluarkan `QuantityDecimalString` ketat (`"5.000000"`) untuk pergerakan stok, penyerahan obat, dan dosis resep. |
| `BarcodeScanInput` | `onScan(code)`, `autoFocus`, `hotkey` | Mendukung pemindai barkode HID USB/Bluetooth (ledakan ketukan cepat + akhiran `Enter`) sambil menjaga fokus di dalam `POSCheckoutWorkspace` dan `StockCountGrid` (`AR-39`). |
| `IdempotentActionButton` | `endpointKey`, `onExecute(idempotencyKey)` | Mencetak `Idempotency-Key` UUIDv4 yang stabil per niat logis pengguna, menonaktifkan klik ganda saat permintaan berjalan, menggunakan ulang **kunci yang sama** saat percobaan ulang akibat timeout jaringan, dan menghapus/mencetak kunci baru hanya ketika payload permintaan berubah atau setelah selesai secara terminal. |
| `PrivateFileUploader` | `ownerResourceType`, `ownerResourceId`, `isTargetFinalized`, `allowedMimes` | Mengimplementasikan alur 3-langkah `ADR-0007`: (1) `POST /files/upload-url` → (2) `PUT` langsung ke S3 dengan bilah progres → (3) `POST /files/:id/confirm` menampilkan status pemindaian `QUARANTINED` hingga `READY` atau `REJECTED`. Memblokir sejak awal `text/html`, `image/svg+xml`, berkas eksekusi, `>25 MB`, serta **memblokir unggahan ketika `ownerResourceType === ENCOUNTER && isTargetFinalized`** (mengarahkan pengguna melampirkan melalui `MEDICAL_AMENDMENT`). |
| `PrivateFileViewer` | `fileAssetId`, `isLockedByFinalizedRecord` | Meminta URL bertanda tangan berumur pendek yang segar (`GET /files/:id/download-url`, TTL 60–300 detik) saat dibuka (tidak pernah men-cache URL S3 mentah); menampilkan lencana gembok dan menonaktifkan tombol Hapus saat `is_locked_by_finalized_record = true`. |

### 2.4 Workbench Domain Khusus & Komponen Cetak
| Komponen | Layar Target | Kemampuan UX Utama |
|---|---|---|
| `EncounterSOAPEditor` | `PG-27` | Tab/bagian S-O-A-P terstruktur + Observasi + Diagnosis + Rencana Perawatan + Prosedur; simpan otomatis dengan debounce (`PATCH /draft` beserta `version`), status simpan yang jelas (`Tersimpan 14:22` / `Menyimpan...` / `Penyangga lokal luring` / `Konflik`), kunci hanya-baca penuh pasca-finalisasi. |
| `AmendmentDiffDrawer` | `PG-27` | Penampil berdampingan / kronologis yang membandingkan SOAP final asli yang tak dapat diubah dengan setiap `MedicalAmendment` append-only (`ADDENDUM \| CORRECTION \| ENTERED_IN_ERROR`, penulis, stempel waktu, `reason` wajib, berkas amandemen terlampir). |
| `DispensingWorkbench` | `PG-33` | Pemenuhan baris demi baris menampilkan `quantity_prescribed`, `quantity_dispensed`, sisa kuantitas, dropdown batch FEFO (`expires_at ASC`), penonaktifan keras pada batch kedaluwarsa/ditarik, bilah peringatan alergi/interaksi, CTA `Confirm` idempoten, serta status tak dapat diubah pasca-konfirmasi dengan pintasan retur terpandu. |
| `WardBedBoard` | `PG-48` | Kartu okupansi visual Bangsal → Kamar → Tempat Tidur; indikator akuitas warna+ikon; dialog atomik **Tetapkan / Pindahkan Tempat Tidur** dengan penjaga tempat tidur nonaktif; secara visual terpisah ketat dari `BoardingRoomBoard`. |
| `SurgeryStepper` | `PG-53` | Stepper interaktif 8-langkah vertikal/horizontal dengan centang kelengkapan, indikator gerbang pra-operasi terkonfigurasi sebelum `Start`, lini masa tanda vital intra-operasi, laci konsumsi material idempoten, dan modal pembekuan atomik `Complete`. |
| `StockCountGrid` | `PG-42` | Tabel penghitungan fisik berbasis kibor/barkode; ketika `is_blind_count = true` dan status dalam `DRAFT \| IN_PROGRESS`, kolom `system_quantity` & `variance_quantity` sama sekali tidak ada di DOM (selaras dengan penghilangan pada DTO server). |
| `POSCheckoutWorkspace` | `PG-54` | Layar terbagi 60/40 (katalog produk/layanan yang dapat dicari + input barkode di kiri; keranjang terperinci, subtotal/pajak/diskon/grand total hasil kalkulasi server, serta pintasan kibor `F2 Cari`, `F8 Bayar`, `Esc Bersihkan` di kanan). |
| `PaymentAllocationDialog` | `PG-58` | Mendukung pembayaran terpisah (*split payment*) melintasi 1+ faktur, pengecekan sisa belum teralokasi secara langsung (menggunakan helper string-desimal eksak, diverifikasi sisi server), pengalih metode yang membedakan **Sinkron Kasir** (`CASH` yang mewajibkan `CashSession` `OPEN`, `CARD`, `BANK_TRANSFER`) vs **Asinkron Gateway (`ONLINE_GATEWAY`/QRIS menampilkan polling/notifikasi status `PENDING`)**. |
| `StaffBranchRoleMatrix` | `PG-12` | Matriks rapi yang memetakan setiap cabang yang diizinkan ke peran yang ditetapkan (`PUT /memberships/:id/roles`) ditambah sakelar Tingkat Organisasi (`ALL_BRANCHES`); otomatis menyusut menjadi daftar centang peran cabang tunggal yang bersih saat `branches.length === 1`. |
| `PrintTemplateShell` | `PG-28`, `PG-30`, `PG-31`, `PG-33`, `PG-54`, `PG-58` | Tata letak `@media print` yang bersih tanpa memerlukan endpoint cetak backend yang belum disetujui: (1) **Struk POS Termal 58mm / 80mm**, (2) **Label Obat Farmasi (Etiket Obat)**, (3) **Faktur & Kuitansi A4/A5**, (4) **Sertifikat Vaksinasi / Ringkasan Pulang / Lembar Rujukan A4**. |

---

## 3. Arsitektur Formulir & Validasi

1. **Validasi OpenAPI Sumber Tunggal (Simetri Wire `snake_case`):**
   - Tipe TypeScript frontend dan skema Zod sisi klien dihasilkan/diselaraskan langsung dari `docs/api/OPENAPI.yaml` (seluruh kunci permintaan dalam `snake_case`, cocok dengan backend `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`).
   - Formulir klien **tidak pernah mengirim field milik server** (`organization_id`, `subtotal`, `grand_total`, `status`, `finalized_at`, `quantity_on_hand`).
2. **Waktu Validasi Sebaris (*Inline*):**
   - Validasi format field saat `onBlur` (UUID, email, `MoneyDecimalString`, `QuantityDecimalString`, `ends_at > starts_at`), dan validasi ulang saat pengiriman. Fokus otomatis melompat ke field tidak valid pertama (`aria-invalid="true"`, `aria-describedby`).
3. **Konkurensi Optimistis (`version`) & Ketahanan Draf:**
   - Setiap formulir yang memutasi salah satu dari **14 agregat berversi** menyimpan bilangan bulat `version` yang dimuat dalam state formulir dan mengirimkannya bersama panggilan `PATCH`/aksi.
   - `EncounterSOAPEditor` juga memelihara **penyangga draf terenkripsi/terisolasi tingkat tab** yang diberi kunci `(organization_id, branch_id, encounter_id)` sehingga gangguan Wi-Fi klinik mendadak atau sesi habis tidak pernah menghancurkan catatan klinis yang telah diketik; perubahan belum tersimpan yang disangga menampilkan lencana kuning amber yang jelas (`Draf lokal belum tersimpan — belum tersinkron ke server`).
4. **Pemetaan `sub_code` Error Kanonis → Pemulihan UX Terlokalisasi:**
   - Frontend **TIDAK PERNAH mengurai `error.message` berbahasa Inggris**. Sebaliknya, penangan error terpusat melakukan pencabangan pada `(error.code, error.sub_code)` dari `docs/api/API-ERROR-CATALOG.md` (42 `sub_code` kanonis) untuk merender panduan terlokalisasi Bahasa Indonesia/Inggris beserta CTA pemulihan langsung (misalnya, `CASH_SESSION_REQUIRED` → CTA sebaris *"Buka Shift Kas Sekarang"*; `INSUFFICIENT_STOCK` → menyoroti baris persis yang menampilkan `available` vs `requested` dari `error.details`; `BOOKING_CONFLICT` → menyegarkan kisi slot; `STALE_VERSION` → membuka modal perbandingan konflik).

---

## 4. Spesifikasi Tabel (`TanStack Table`), Paginasi, Penyaringan & Pengurutan

| Kemampuan | Kontrak Standar (`@tanstack/react-table` + TanStack Query) |
|---|---|
| **Paginasi Kursor Deterministik** | Setiap tabel berbasis `@tanstack/react-table` (`manualPagination: true`) terhubung ke TanStack Query menggunakan `?limit=25&cursor=<next_cursor>` (`meta.next_cursor`, `meta.has_more`); merender kontrol *"Muat Lebih Banyak"* atau kursor *"Sebelumnya / Berikutnya"* (tidak pernah nomor halaman `OFFSET` pada buku besar transaksional langsung seperti `inventory/movements`, `invoices`, `audit-logs`). |
| **Pengurutan Daftar Izinkan (*Allow-Listed*)** | Header kolom TanStack Table (`manualSorting: true`) hanya menyediakan pengalih urut untuk kunci `snake_case` yang masuk daftar izinkan backend (mis. `-created_at`, `full_name`, `expires_at`) dan menyinkronkannya ke query key TanStack Query serta URL. |
| **Pencarian Ber-debounce (`pg_trgm`)** | Input pencarian melakukan debounce `300ms`, memangkas spasi berlebih, menampilkan tombol hapus (`Esc`), dan menyimpan chip filter dalam parameter query URL (`?status=ISSUED&search=mochi`) agar tampilan dapat ditandai (*bookmarkable*) dan bertahan saat muat ulang. |
| **Tabel Audit / Buku Besar Append-Only** | Tabel `AuditLog`, `MedicalAccessLog`, `ControlledMedicineLog`, dan `StockMovement` merender lencana tenang **"Buku Besar Tak Dapat Diubah — Append-Only"** pada bilah alat dengan **nol aksi baris Ubah atau Hapus**. |
| **Penyembunyian Stock Opname Buta** | `StockCountGrid` memeriksa `is_blind_count` & `status` (dan tidak pernah mengasumsikan `system_quantity` ada saat bernilai null/dihilangkan). |
| **Pelipatan Tabel Responsif** | Desktop (`>=1024px`): kisi tabel penuh dengan kolom pengenal pertama melekat (*sticky*) & kolom aksi kanan melekat. Seluler (`<768px`): kartu bertumpuk terstruktur yang menampilkan judul, lencana status, 2–3 metrik utama, dan tombol aksi primer. |

---

## 5. Dialog & Alur Konfirmasi Tak Dapat Dibalik

Operasi berisiko tinggi atau yang secara hukum tidak dapat dibatalkan memerlukan modal konfirmasi eksplisit—tidak pernah mutasi 1-klik senyap:

| Alur Kerja / Aksi | Pola Konfirmasi | Input Wajib & Penjaga Backend |
|---|---|---|
| **Finalisasi Kunjungan (`POST /encounters/:id/finalize`)** | Modal Atestasi Klinis 2-Langkah | Menampilkan nama pasien, ringkasan diagnosis/rencana, peringatan bahwa SOAP + berkas tertaut akan dibekukan permanen, kotak centang wajib `attestation: true`, `finalization_note` opsional, `Idempotency-Key` + `version`. |
| **Batalkan Kunjungan Draf (`POST /encounters/:id/void`)** | Dialog Peringatan (Khusus Pra-Finalisasi) | `void_reason` wajib (min. 10 karakter) + `version`. Tombol **sepenuhnya disembunyikan/diganti dengan "Tambah Amandemen"** setelah berstatus `FINALIZED`/`AMENDED`. |
| **Konfirmasi Penyerahan Obat (`POST /dispensings/:id/confirm`)** | Modal Pemeriksaan Keselamatan Farmasi | Merangkum item, batch FEFO terpilih & tanggal kedaluwarsa, penanda zat terkendali, pengingat alergi hewan aktif; `Idempotency-Key` + `version`. |
| **Picu Penarikan Batch (`POST /pharmacy/recalls`)** | Modal Bahaya Gesekan Tinggi | Menampilkan produk terdampak, nomor batch, kuantitas tersedia saat ini; memperingatkan batch akan langsung memblokir seluruh penyerahan obat; alasan penarikan wajib. |
| **Terbitkan Faktur (`POST /invoices/:id/issue`)** | Konfirmasi Kunci Finansial | Menampilkan `subtotal`, `tax_total`, `grand_total` hasil hitungan server, klaim tertagih yang ditautkan; memperingatkan nomor faktur akan diterbitkan dan baris dikunci (`Idempotency-Key`). |
| **Batalkan Faktur Terbit (`POST /invoices/:id/void`)** | Konfirmasi Bahaya (Hanya jika `amount_paid == 0`) | `void_reason` wajib + `Idempotency-Key`; menjelaskan `is_active_claim` akan dilepaskan untuk penagihan ulang. Jika `amount_paid > 0`, modal diganti dengan aksi terpandu **"Terbitkan Nota Kredit / Refund"**. |
| **Tutup Sesi Kas (`POST /cash-sessions/:id/close`)** | Dialog Rekonsiliasi Selisih | Kasir memasukkan `counted_cash`; menyoroti `variance` persis terhadap kas yang diharapkan; catatan wajib jika selisih != `0.0000`. |
| **Pulangkan Rawat Inap (`POST /admissions/:id/discharge`)** | Modal Hasil Terminal | Pemilih radio untuk `outcome_status` (`DISCHARGED` / `TRANSFERRED` / `DECEASED`), `discharge_summary_id` opsional, memperingatkan tempat tidur aktif akan langsung dilepaskan (`version`). |
| **Selesaikan Operasi (`POST /surgeries/:id/complete`)** | Modal Pembekuan Pasca-Operasi | Mengonfirmasi pemulihan telah dicatat dan memperingatkan `AnesthesiaRecord`, `SurgicalNote`, serta berkas bedah akan dibekukan permanen (`version`). |
| **Pseudonimisasi PII Pelanggan (`POST /customers/:id/pseudonymize`)** | Modal Bahaya Ketik-untuk-Konfirmasi | Mewajibkan pengetikan `code` pelanggan untuk mengonfirmasi pembersihan PII yang tak dapat dibalik sambil mempertahankan riwayat klinis/finansial. |
| **Pindah Organisasi / Cabang dengan Perubahan Belum Tersimpan** | Perintah `UnsavedDraftGuard` | Mencegah kehilangan tak sengaja suntingan SOAP/formulir belum tersimpan: **"Tetap & Simpan Draf"** vs **"Buang & Pindah"**. |

---

## 6. Status Pemuatan, Kosong, Error, Luring & Izin

| Kategori Status | Pemicu / Kode HTTP | Presentasi UI Standar & Aksi Pemulihan |
|---|---|---|
| **Memuat (*Loading*)** | Pengambilan rute / kueri awal | `LoadingSkeleton` struktural yang cocok dengan geometri persis kartu/tabel (tanpa pergeseran tata letak); tombol menampilkan pemutar sebaris + status nonaktif selama mutasi. |
| **Kosong (Pertama Kali vs Tersaring)** | `data: []` | Kosong pertama kali: penjelasan domain ramah + CTA primer (disaring izin, mis. *"Tambahkan cabang pertama Anda"*). Kosong tersaring: *"Tidak ada rekaman yang cocok dengan filter saat ini"* + **"Atur Ulang Filter"** 1-klik. |
| **Sesi Kedaluwarsa (`401`)** | `UNAUTHENTICATED` / `SESSION_REVOKED` | Mencoba penyegaran cookie senyap (`POST /auth/refresh` dengan `Origin` + CSRF). Jika penyegaran gagal: **membuka Modal Masuk Ulang sebaris DI ATAS layar saat ini** (mempertahankan state lokal SOAP/POS yang belum tersimpan alih-alih mengalihkan keras dan menghapus input pengguna!). |
| **Izin Ditolak (`403`)** | `FORBIDDEN` / `BRANCH_ACCESS_DENIED` / `BRANCH_SCOPE_MISMATCH` | Panel `PermissionState` bersih yang menampilkan konteks yang dibutuhkan (mis. *"Rekaman ini milik Cabang BSD sementara tab aktif Anda adalah Cabang Kemang"*) + CTA **"Beralih ke Cabang Berwenang"** jika diizinkan. |
| **Modul Tidak Memiliki Entitlement (`403`)** | `ENTITLEMENT_REQUIRED` | Tampilan peningkatan paket yang tenang menjelaskan modul (`module.*`) mana yang tidak aktif; menampilkan CTA **"Lihat Paket Langganan"** khusus untuk `ORG_OWNER` (informasi netral bagi staf non-admin). |
| **Langganan Kedaluwarsa (`403`)** | `SUBSCRIPTION_SUSPENDED` | Banner kesinambungan hanya-baca persisten (`ADR-0014`); menonaktifkan tombol tulis sambil mempertahankan akses baca/cetak penuh untuk rekaman medis & keuangan historis. |
| **Tidak Ditemukan / Lintas Tenant (`404`)** | `RESOURCE_NOT_FOUND` | Status netral *"Rekaman tidak ditemukan atau tidak tersedia"* + tombol **"Kembali ke Direktori"** (mematuhi anti-enumerasi — tidak pernah memberi petunjuk apakah ID ada di tenant lain). |
| **Kunci Optimistis (`409`)** | `OPTIMISTIC_LOCK_CONFLICT` (`STALE_VERSION`) | Membuka **Modal Resolusi Konflik** yang menampilkan `expected_version` vs `current_version` + cuplikan server terbaru berdampingan dengan suntingan lokal pengguna agar pengguna dapat **Muat Ulang & Terapkan Ulang** tanpa kehilangan satu kalimat pun catatan klinis (`AR-39`). |
| **Konflik Idempotensi (`409`)** | `IDEMPOTENCY_IN_PROGRESS` / `IDEMPOTENCY_CONFLICT` | Sedang berlangsung: mencoba ulang otomatis sekali setelah `Retry-After` dengan indikator tenang *"Menyelesaikan permintaan sebelumnya..."*. Ketidakcocokan payload: meminta konfirmasi aksi baru dengan kunci baru. |
| **Pelanggaran Aturan Domain (`422`)** | `BUSINESS_RULE_VIOLATION` + `sub_code` | Banner peringatan sebaris + sorotan field yang dikendalikan oleh 42 `sub_code` (tidak pernah menampilkan jejak tumpukan mentah atau pesan error SQL). |
| **Batas Laju (`429`)** | `RATE_LIMITED` / `ACCOUNT_LOCKED` | Penghitung mundur langsung berbasis header `Retry-After` sebelum mengaktifkan kembali tombol kirim. |
| **Jaringan Luring (*Offline*)** | Browser `offline` / timeout jaringan | Banner atas persisten **"Luring — Tidak dapat menyimpan perubahan ke server"** (kontingensi online-first `OQ-12`); menonaktifkan komit finansial/stok; mempertahankan teks SOAP aktif di penyangga draf lokal tab hingga tersambung kembali. |

---

## 7. Matriks Perilaku Responsif (4 Breakpoint)

| Breakpoint | Tata Letak Shell | Klinis (SOAP / Bangsal / Bedah) | POS & Keuangan | Tabel & Formulir |
|---|---|---|---|---|
| **Desktop (`>=1280px`)** | Bilah samping terbuka `240px` + Bilah Atas penuh | SOAP 2-kolom + laci Amandemen berdampingan; Papan Bangsal multi-kolom; Stepper Bedah penuh | Pembagian POS penuh 60/40 + pemindai barkode + pintasan kibor | `DataTable` multi-kolom penuh + laci samping sebaris |
| **Tablet Lanskap (`1024–1279px`)** *(Tablet Klinis Utama)* | Rel ikon terlipat otomatis `64px` (dapat diperluas) | **Target utama ruang periksa dokter, visite rawat inap, & stasiun grooming:** target sentuh lega `>=44px`, bagian SOAP bertumpuk dengan `PatientHeader` melekat, kartu Papan Bangsal rapi | Pembagian POS penuh 55/45 dengan papan angka ramah sentuh | Gulir horizontal dengan kolom pengenal + aksi melekat |
| **Tablet Potret (`768–1023px`)** | Laci bilah samping geser (*off-canvas*) | Pasien 360 lebar penuh, Bagan Perawatan Bangsal, MAR, Daftar Periksa Grooming & Unggah Foto Kamera | Pengalih laci Keranjang bertumpuk + tampilan Faktur | Tabel ringkas + laci detail geser |
| **Seluler (`<768px`)** | Bilah Atas ringkas + Navigasi Bawah Tingkat-4 (4–5 tab) | Pencarian pasien cepat, cek alergi, check-in janji temu, panggil antrean walk-in, entri tanda vital rawat inap, unggah foto grooming & pembaruan status | Lihat faktur/struk, pantau sekilas status shift *(kasir POS penuh & stock opname massal menampilkan petunjuk ramah "Terbaik di Tablet/Desktop" sembari tetap berfungsi)* | Kartu responsif bertumpuk + lembar formulir layar penuh |

---

## 8. Persyaratan Aksesibilitas (WCAG 2.1 AA)

1. **Kontras & Independensi Visual:** Kontras teks minimal `4.5:1` (`3:1` untuk kontrol UI besar/garis tepi); **nol ketergantungan pada warna semata** untuk akuitas klinis, alergi, peringatan kedaluwarsa, atau status faktur (selalu Warna + Ikon + Label).
2. **Navigasi Utamakan Kibor:** Urutan `Tab` / `Shift+Tab` penuh, garis fokus terlihat (cincin kontras tinggi `2px`), perangkap fokus modal (`Esc` menutup modal aman, diblokir saat pengiriman idempoten sedang berjalan), ditambah tombol pintas operasional khusus:
   - Global: `Cmd/Ctrl + K` (Pencarian Perintah)
   - POS (`PG-54`): `F2` Fokus Barkode/Pencarian, `F4` Cari Pelanggan, `F8` Buka Dialog Pembayaran, `Ctrl + P` Cetak Ulang Struk Terakhir
   - Kunjungan SOAP (`PG-27`): `Ctrl + S` Simpan Draf Segera, `Alt + 1..4` Lompat ke tab S/O/A/P
3. **Pembaca Layar & Semantik Keselamatan Klinis:**
   - Penanda struktural yang tepat (`<header>`, `<nav>`, `<main>`, `<aside>`), heading semantik (`h1`→`h3`), `<label for>` eksplisit, `aria-invalid`, dan `aria-describedby` pada semua input.
   - `role="alert"` / `aria-live="assertive"` untuk peringatan alergi berat, peringatan interaksi obat, `BATCH_RECALLED`, dan modal konflik `409`; `aria-live="polite"` untuk status simpan otomatis & pembaruan antrean.
4. **Ergonomi Sentuh:** Ukuran target interaktif minimal `44 × 44 px` di seluruh breakpoint Tablet dan Seluler untuk visite klinis bersarung tangan, pencatatan vital keperawatan, dan stasiun grooming.
5. **Lokalisasi & Aksesibilitas (`ID` / `EN`):** Toleransi ekspansi teks i18n penuh (ruang ekstra +30% lebar label untuk teks Bahasa Indonesia), atribut dokumen eksplisit `lang="id"` / `lang="en"`, serta pemformatan tanggal sesuai zona waktu cabang (`Branch.timezone ?? Organization.timezone`).
