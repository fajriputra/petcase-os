# PetCare OS — Alur Pengguna End-to-End & Diagram Interaksi (v1)

- **Kontrak API Terselaraskan:** `03-API-CONTRACT.md` & `docs/api/OPENAPI.yaml` (`v1.0.0`, `snake_case`, 19 rute idempoten, 42 `error.sub_code` kanonis).
- **Cakupan:** Seluruh **13 alur kerja operasional prioritas** di seluruh 7 tipe bisnis yang didukung.

---

## Alur 1 — Onboarding Organisasi (7 Tipe Bisnis)

```mermaid
flowchart LR
  S1["Daftar atau Masuk (/auth/register -> /auth/login)"] --> S2{"Punya Organisasi Aktif? (GET /me/organizations)"}
  S2 -- "Ya (1 org)" --> DASH["Arahkan ke /org/:slug/branch/:code/dashboard"]
  S2 -- "Ya (>1 org)" --> PICK["Pemilih Organisasi (/select-org)"]
  S2 -- "Tidak" --> W1["Langkah 1: Pilih Tipe Bisnis (7 Opsi)"]
  W1 --> W2["Langkah 2: Nama Organisasi & Slug"]
  W2 --> W3["Langkah 3: Negara, Lokal, Zona Waktu, Mata Uang & Pajak"]
  W3 --> W4["Langkah 4: Nama & Kode Cabang Utama"]
  W4 --> API["POST /api/v1/organizations (Provisioning ACID)"]
  API --> DONE["Membuat Org + Cabang + 9 Peran Sistem + Keanggotaan Owner + Entitlement Trial"]
  DONE --> DASH
```

- **Aturan UX Utama:** Tipe bisnis (`PETSHOP`, `GROOMING`, `BOARDING`, `VET_PRACTICE`, `VET_CLINIC`, `ANIMAL_HOSPITAL`, `MIXED`) secara otomatis memilih entitlement modular & preset dasbor beranda. Organisasi cabang tunggal langsung menyusutkan elemen multi-cabang agar tetap tenang dan rapi.

---

## Alur 2 — Pengaturan Cabang & Perpindahan Konteks Multi-Tab

```mermaid
flowchart TD
  B1["Org Owner membuka /org/:slug/settings/branches"] --> B2["Cek Kuota Paket (GET /subscription/usage -> limit.max_branches)"]
  B2 -- "Kuota tersedia" --> B3["Isi Nama Cabang, Kode, Zona Waktu, Alamat"]
  B2 -- "Batas tercapai" --> UPG["Tampilkan Banner Upgrade (ENTITLEMENT_REQUIRED)"]
  B3 --> B4["POST /api/v1/branches"]
  B4 --> B5["Opsional tambah Departemen (POST /branches/:branchId/departments)"]
  B5 --> B6["Konfigurasi Sumber Daya Cabang (Ruang Periksa / Stasiun Grooming / Bangsal)"]
  B6 --> SW["Pengguna berpindah Cabang via Pemilih Bilah Atas"]
  SW --> GUARD{"Ada Draf Belum Tersimpan di Tab Ini?"}
  GUARD -- "Ya" --> PROMPT["Konfirmasi: Tetap & Simpan vs Buang & Pindah"]
  GUARD -- "Tidak" --> NAV["Navigasi ke /org/:slug/branch/:newCode/..."]
  NAV --> RELOAD["Ikat ulang X-Branch-Id dari URL + Hitung Ulang Izin Bilah Samping"]
```

- **Keamanan Multi-Tab (`AR-36`):** Setiap tab browser menurunkan `X-Organization-Id` dan `X-Branch-Id` semata-mata dari segmen URL-nya sendiri. Jika tautan lama atau mutasi lintas cabang memicu `403 BRANCH_SCOPE_MISMATCH`, UI menawarkan perpindahan 1-klik ke cabang berwenang milik sumber daya tersebut.

---

## Alur 3 — Manajemen Pengguna & Staf (Peran Tingkat Organisasi + Matriks Per-Cabang)

```mermaid
sequenceDiagram
  actor Admin as Org Owner / Admin
  participant UI as Pengaturan Staf (PG-12)
  participant API as NestJS /api/v1
  Admin->>UI: Buka Direktori Staf & klik Undang Staf
  UI->>API: GET /subscription/usage & GET /roles & GET /branches
  Admin->>UI: Masukkan email + pilih Cakupan Cabang (ALL_BRANCHES atau Cabang Eksplisit)
  Admin->>UI: Tetapkan Peran per Cabang (Cabang tunggal disederhanakan otomatis)
  UI->>API: POST /memberships/invite (cek limit.max_staff)
  API-->>UI: 201 Created (membership_id)
  UI->>API: PUT /memberships/:id/branches (branch_scope_mode, branch_ids)
  UI->>API: PUT /memberships/:id/roles (assignments: [{role_id, branch_id}])
  alt Pemanggil mencoba eskalasi hak akses
    API-->>UI: 403 PRIVILEGE_ESCALATION_DENIED
    UI-->>Admin: Sorot peran/izin yang dilarang & blokir penyimpanan
  else Penetapan valid
    API-->>UI: 200 OK (AuditLog ditulis + cache authz Redis diinvalidasi)
    UI-->>Admin: Staf tampil dengan lencana ringkasan Peran Per-Cabang
  end
```

- **Penangguhan / Pencabutan:** Mengatur `PATCH /memberships/:id` (`status = SUSPENDED | REVOKED`) menampilkan pemberitahuan konfirmasi segera bahwa sesi aktif & izin yang di-cache langsung dicabut. Peran kustom dibuat dengan mengkloning salah satu dari 9 templat sistem yang tidak dapat diubah (`PG-13`).

---

## Alur 4 — Pendaftaran Pelanggan & Hewan (CRM Tingkat Organisasi + Asal Data)

```mermaid
flowchart TD
  C1["Resepsionis mencari Pelanggan (GET /customers?search=...)"] --> C2{"Sudah Ada di Organisasi?"}
  C2 -- "Tidak" --> C3["Buat Pelanggan (POST /customers -> terbitkan code)"]
  C2 -- "Ya" --> C4["Buka Detail Pelanggan (/org/:slug/customers/:id)"]
  C3 --> C4
  C4 --> P1["Tambah Hewan + PetOwner Utama (POST /pets atomik)"]
  P1 --> P2["Tambah Identifikasi / Mikrocip (POST /pets/:id/identifications)"]
  P2 --> P3["Catat Berat Awal (POST /pets/:id/weights -> string weight_kg)"]
  P3 --> P4["Catat Alergi / Kondisi Kronis dengan DataProvenance"]
  P4 --> P5{"Dicatat oleh Resepsionis atau Dokter Hewan?"}
  P5 -- "Resepsionis" --> PROV1["Tandai provenance: OWNER_REPORTED (Lencana Info Garis Luar)"]
  P5 -- "Klinisi" --> PROV2["Tandai provenance: CLINICIAN_VERIFIED (Lencana Perisai Solid)"]
  P4 --> P6["Foto Hewan Opsional (Unggah S3 3-langkah -> POST /pets/:id/photos)"]
  P6 --> P360["Masuk ke Pasien 360 (/org/:slug/pets/:id)"]
```

- **Alih Kepemilikan:** Mengubah pemilik melalui `POST/PATCH /pets/:id/owners` mencatat tanggal berlaku (`valid_from` / `valid_until`) + `transfer_reason` + `AuditLog` tanpa **pernah menghapus kunjungan klinis historis maupun faktur sebelumnya**.

---

## Alur 5 — Penjadwalan Janji Temu & Pemulihan Konflik

```mermaid
sequenceDiagram
  actor Desk as Resepsionis
  participant Cal as Kalender (PG-23)
  participant API as NestJS /api/v1
  Desk->>Cal: Pilih Tanggal, Sumber Daya Dokter/Ruang, Layanan & Hewan
  Cal->>API: GET /resources/:id/availability & GET /appointments?from=...&to=...
  Desk->>Cal: Klik Buat Janji Temu (starts_at, ends_at, resource_ids[])
  Cal->>API: POST /appointments
  alt Rentang waktu sumber daya bertumpuk (eksklusi PG btree_gist)
    API-->>Cal: 409 CONFLICT (sub_code: BOOKING_CONFLICT)
    Cal-->>Desk: Sorot slot yang bentrok + tawarkan slot kosong berikutnya
  else Slot tersedia
    API-->>Cal: 201 Created (OutboxEvent: appointment.created)
    Cal-->>Desk: Tampilkan blok pemesanan beserta status Deposit & Konfirmasi
  end
```

- **Jadwal Ulang / Batal / Tidak Hadir:** Seluruh transisi menyertakan `version`; pembatalan mewajibkan `cancel_reason` dan segera membebaskan slot `AppointmentResource`.

---

## Alur 6 — Check-In Pasien & Antrean Walk-In

```mermaid
flowchart LR
  ARR["Pasien Tiba di Front Desk Cabang"] --> TYPE{"Terjadwal atau Walk-In?"}
  TYPE -- "Terjadwal" --> APPT["Buka Janji Temu -> Klik Check-In (POST /appointments/:id/check-in + version)"]
  APPT --> QGEN["Opsional otomatis buat QueueTicket (WAITING)"]
  TYPE -- "Walk-In" --> WALK["Daftar/Pilih Hewan -> POST /queues (queue_date lokal cabang)"]
  WALK --> QGEN
  QGEN --> BOARD["Papan Antrean (PG-25): WAITING"]
  BOARD --> CALL["Panggil Tiket (POST /queues/:id/call -> CALLED)"]
  CALL --> START["Mulai Layanan (POST /queues/:id/start -> IN_SERVICE)"]
  START --> HAND{"Jenis Layanan?"}
  HAND -- "Klinis" --> ENC["POST /encounters (tautkan appointment_id) -> Workbench SOAP"]
  HAND -- "Grooming" --> GRM["Buka Daftar Periksa Masuk Grooming (PG-61)"]
  ENC --> COMP["Selesaikan Antrean & Janji Temu (POST /queues/:id/complete)"]
  GRM --> COMP
```

---

## Alur 7 — Konsultasi Dokter Hewan, Simpan Otomatis SOAP, Finalisasi & Amandemen

```mermaid
sequenceDiagram
  actor Vet as Dokter Hewan
  participant UI as Workbench SOAP (PG-27)
  participant Local as Penyangga Draf Tab
  participant API as NestJS /api/v1
  Vet->>UI: Buka Kunjungan (GET /encounters/:id -> MedicalAccessLog)
  Vet->>UI: Ketik Catatan SOAP, Tanda Vital, Diagnosis & Rencana Perawatan
  UI->>Local: Simpan penyangga ketahanan lokal tab seketika
  UI->>API: PATCH /encounters/:id/draft ber-debounce (version: N)
  alt Tab lain memperbarui version menjadi N+1
    API-->>UI: 409 OPTIMISTIC_LOCK_CONFLICT (STALE_VERSION)
    UI-->>Vet: Buka Modal Konflik Berdampingan (Server vN+1 vs Draf Lokal)
  else Tersimpan bersih
    API-->>UI: 200 OK (version: N+1)
    UI->>Local: Bersihkan tanda kotor & tampilkan "Tersimpan HH:mm"
  end
  Vet->>UI: Klik "Finalisasi & Tandatangani" -> Centang kotak atestasi
  UI->>API: POST /encounters/:id/finalize (Idempotency-Key + version + attestation: true)
  API-->>UI: 200 OK (FINALIZED + FileAssets terkunci + AuditLog + OutboxEvent)
  UI-->>Vet: Kunci seluruh editor SOAP + blokir unggahan berkas ENCOUNTER baru
  Note over Vet,API: Jalur Koreksi Pasca-Finalisasi (ADR-0005)
  Vet->>UI: Klik "Tambah Amandemen" -> Pilih tipe + isi alasan & konten
  opt Dokumen pendukung pasca-finalisasi
    UI->>API: POST /files/upload-url (owner_resource_type: MEDICAL_AMENDMENT)
  end
  UI->>API: POST /encounters/:id/amendments (Idempotency-Key)
  API-->>UI: 201 Created (Status kunjungan -> AMENDED; SOAP asli tetap terjaga)
  UI-->>Vet: Render SOAP Asli Berdampingan + Laci Amandemen Kronologis
```

---

## Alur 8 — Tinjauan Resep, Penyerahan Obat FEFO & Retur Pasca-Konfirmasi

```mermaid
flowchart TD
  R1["Dokter membuat Resep DRAFT di Kunjungan (POST /prescriptions — TANPA potong stok)"] --> R2["Apoteker / Dokter membuka Antrean Resep (PG-32)"]
  R2 --> R3["UI menampilkan Peringatan PetAllergy & DrugInteractionRule"]
  R3 --> R4["Tinjau & Otorisasi (POST /prescriptions/:id/review + version -> AUTHORIZED)"]
  R4 --> R5["Apoteker membuat Draf Penyerahan (POST /prescriptions/:id/dispensings)"]
  R5 --> R6["Pilih Gudang Cabang & Batch FEFO (GET /drug-batches urut expires_at ASC)"]
  R6 --> R7{"Pemeriksaan Validasi"}
  R7 -- "Kedaluwarsa / Ditarik / Melebihi Resep / Stok Kurang" --> ERR["422 (BATCH_EXPIRED / BATCH_RECALLED / PRESCRIPTION_OVER_DISPENSE / INSUFFICIENT_STOCK)"]
  R7 -- "Valid" --> CONF["Klik Konfirmasi Penyerahan (POST /dispensings/:id/confirm + Idempotency-Key + version)"]
  CONF --> ACID["TX ACID: StockMovement(DISPENSING) + StockBalance + ControlledMedicineLog + OutboxEvent"]
  ACID --> PRINT["Cetak Label Etiket Obat (@media print) + Serah Terima ke Penagihan"]
  ACID -. "Jika obat diretur pasca-konfirmasi" .-> RET["Penyerahan Tak Dapat Diubah: Catat StockMovement(RETURN) + CreditNote/Refund + Log Obat Terkendali Kompensasi"]
```

---

## Alur 9 — Rawat Inap, Pemindahan Tempat Tidur Atomik, Pemantauan & Pemulangan Terminal

```mermaid
flowchart TD
  H1["Masukkan Pasien Rawat Inap (POST /admissions -> ADMITTED + OutboxEvent)"] --> H2["Papan Bangsal (PG-48): Tetapkan Tempat Tidur Klinis (POST /admissions/:id/bed-assignments)"]
  H2 --> H3{"Tempat Tidur Aktif & Kosong?"}
  H3 -- "Bangsal/Kamar/Tempat Tidur Nonaktif" --> E1["422 INACTIVE_FACILITY_RESOURCE"]
  H3 -- "Terisi" --> E2["409 BED_ALREADY_OCCUPIED -> Segarkan Papan Bangsal"]
  H3 -- "OK" --> CARE["Bagan Perawatan Rawat Inap (PG-49 — Dioptimalkan Tablet)"]
  CARE --> C1["Catat Tanda Vital (POST /monitorings) & Catatan Perawat (POST /nursing-notes)"]
  CARE --> C2["Visite Dokter (POST /doctor-rounds) & Serah Terima Shift (POST /handovers)"]
  CARE --> C3["Terapi Cairan & Jadwal Makan + MAR Rawat Inap (POST /medication-administrations)"]
  CARE --> XFER["Perlu Pindah Kandang/ICU -> Transfer Tempat Tidur Atomik (POST /admissions/:id/bed-assignments)"]
  XFER --> CARE
  CARE --> DIS["Klik Selesaikan / Pulangkan Rawat Inap"]
  DIS --> OUT["Pilih outcome_status: DISCHARGED | TRANSFERRED | DECEASED + discharge_summary_id opsional"]
  OUT --> API["POST /admissions/:id/discharge (version)"]
  API --> DONE["Pelepasan Atomik BedAssignment + OutboxEvent(patient.discharged dengan outcome_status)"]
```

---

## Alur 10 — Stepper Bedah 8-Langkah & Pembekuan Atomik Pasca-Operasi

```mermaid
flowchart LR
  S1["1. Jadwalkan (POST /surgeries)"] --> S2["2. Tetapkan Tim (PUT /surgeries/:id/team)"]
  S2 --> S3["3. Persetujuan Tertandatangani (POST /surgeries/:id/consents)"]
  S3 --> S4["4. Daftar Periksa Pra-Operasi (POST /surgeries/:id/checklists)"]
  S4 --> S5{"5. Mulai Operasi (POST /surgeries/:id/start + version)"}
  S5 -- "Gerbang Protokol Klinik Belum Terpenuhi" --> BLK["422 SURGERY_PREOP_GATE_UNMET -> Sorot Langkah Belum Lengkap"]
  S5 -- "Lolos" --> S6["6. Catatan Anestesi + Tanda Vital Deret Waktu + Catatan Operatif"]
  S6 --> S7["7. Catat Material Terpakai (POST /surgeries/:id/materials + Idempotency-Key -> StockMovement CONSUMPTION)"]
  S7 --> S8["8. Pemantauan Pemulihan (POST /surgeries/:id/recovery) -> Selesai (POST /surgeries/:id/complete + version)"]
  S8 --> FRZ["Pembekuan Atomik: AnesthesiaRecord.finalizedAt + SurgicalNote.finalizedAt + Kunci FileAssets Bedah"]
```

---

## Alur 11 — Buku Besar Inventaris, Stock Opname Buta, Transfer & Pengadaan

```mermaid
flowchart TD
  subgraph Procurement["Siklus Pengadaan (PO -> GRN -> Retur)"]
    P1["Peringatan Stok Rendah (GET /inventory/balances?below_reorder_only=true)"] --> P2["Buat PO (POST /purchase-orders)"]
    P2 --> P3["Ajukan -> Setujui Manajer -> Kirim (terkunci version)"]
    P3 --> P4["Terima Barang + Batch & Kedaluwarsa (POST /purchase-orders/:id/receive + Idempotency-Key)"]
    P4 --> P5["TX ACID: GoodsReceipt + Upsert ProductBatch + StockMovement(PURCHASE_RECEIPT)"]
    P5 -. "Barang Pemasok Rusak/Kedaluwarsa" .-> P6["Retur Pemasok -> Kirim (POST /supplier-returns/:id/ship + Idempotency-Key)"]
  end

  subgraph Opname["Stock Opname Buta & Transfer"]
    O1["Mulai Stock Count (POST /stock-counts)"] --> O2{"Org blind_stock_opname = true?"}
    O2 -- "Ya (DRAFT/IN_PROGRESS)" --> O3["Server & UI menghilangkan system_quantity & variance_quantity"]
    O2 -- "Tidak" --> O4["Tampilkan referensi system_quantity"]
    O3 --> O5["Pindai Barkode & Simpan Hitungan Fisik (PATCH /stock-counts/:id/lines + version)"]
    O4 --> O5
    O5 --> O6["Ajukan -> Manajer Tinjau Selisih -> Setujui (POST /stock-counts/:id/approve + Idempotency-Key)"]
    O6 --> O7["Catat StockMovement(ADJUSTMENT) Kompensasi"]
  end
```

- **Transfer Antar-Cabang (`PG-43`):** `POST /stock-transfers` → `submit` → `approve` → `ship` (`Idempotency-Key`, mencatat `TRANSFER_OUT`) → cabang tujuan mengklik `receive` (`Idempotency-Key`, mencatat `TRANSFER_IN` beserta catatan selisih opsional).

---

## Alur 12 — Sesi Kas POS, Checkout, Faktur, Pembayaran Terpisah & Refund

```mermaid
sequenceDiagram
  actor Cashier as Kasir / Front Desk
  participant UI as UI POS & Faktur (PG-54..58)
  participant API as NestJS /api/v1
  participant GW as Webhook Payment Gateway
  Cashier->>UI: Cek Status Shift (GET /cash-sessions)
  alt Tidak ada CashSession OPEN
    UI-->>Cashier: Minta Buka Shift (POST /cash-sessions dengan opening_float)
  end
  alt Penjualan POS Ritel
    Cashier->>UI: Pindai Barkode / Pilih Layanan -> Klik Selesaikan Penjualan
    UI->>API: POST /sales/:id/complete (Idempotency-Key + version)
    API-->>UI: 200 OK (StockMovement SALE + Invoice + Payment + CashMovement SALE_PAYMENT)
    UI-->>Cashier: Cetak Struk Termal 58/80mm
  else Penagihan Faktur Klinis / Layanan
    Cashier->>UI: Susun Faktur dari Klaim Belum Ditagih -> Terbitkan (POST /invoices/:id/issue + Idempotency-Key)
    alt Item sudah diklaim pada faktur aktif lain
      API-->>UI: 422 DOUBLE_BILLING_CONFLICT -> Tautkan ke faktur aktif yang ada
    end
    Cashier->>UI: Buka Dialog Pembayaran Terpisah -> Kirim (POST /payments + Idempotency-Key)
    alt Metode Kasir Sinkron (CASH / CARD / BANK_TRANSFER)
      API-->>UI: 201 Created (Payment SUCCEEDED + Invoice diperbarui + CashMovement SALE_PAYMENT)
    else Gateway Asinkron / QRIS Dinamis (ONLINE_GATEWAY)
      API-->>UI: 201 Created (Payment PENDING — Invoice belum berubah)
      GW->>API: POST /webhooks/payments/:provider (rawBody HMAC + dedupe)
      API-->>UI: Notifikasi / Polling mencerminkan Payment SUCCEEDED & Invoice PAID
    end
  end
  Note over Cashier,API: Aturan Pembalikan: Void (jika amount_paid == 0) vs Nota Kredit + Refund
  opt Pengembalian Dana Tunai setelah Pembayaran
    Cashier->>UI: Terbitkan Nota Kredit + Ajukan Refund (POST /payments/:id/refunds + Idempotency-Key + cash_session_id)
    API-->>UI: 201 Created (Wajib CashSession OPEN -> menambah CashMovement REFUND_PAYOUT)
  end
  Cashier->>UI: Akhir Shift -> Hitung Laci & Tutup (POST /cash-sessions/:id/close + version)
```

---

## Alur 13 — Pelaksanaan Grooming & Penitipan Komersial (Boarding)

```mermaid
flowchart LR
  subgraph Grooming["Alur Kerja Grooming (module.grooming)"]
    G1["Pesan Grooming (POST /grooming-bookings)"] --> G2["Check-In + Daftar Periksa Masuk (POST /grooming-bookings/:id/checklists phase=INTAKE)"]
    G2 --> G3["Unggah Foto Sebelum (Unggah S3 3-langkah)"]
    G3 --> G4["Laksanakan Layanan -> Perbarui Status IN_PROGRESS -> COMPLETED (version)"]
    G4 --> G5["Daftar Periksa Selesai + Foto Sesudah -> Serah Terima ke Faktur/POS"]
  end

  subgraph Boarding["Penitipan Komersial (module.boarding — Terisolasi dari Bangsal Klinis)"]
    BD1["Reservasi Kamar Komersial (POST /boarding-reservations)"] --> BD2["Check-In (POST /boarding-reservations/:id/check-in + version)"]
    BD2 --> BD3{"Kamar Aktif & Kosong?"}
    BD3 -- "Terisi" --> BDE["409 BOARDING_ROOM_OCCUPIED"]
    BD3 -- "OK" --> BD4["BoardingStay Aktif -> Catat Log Perawatan Harian (POST /boarding-stays/:id/daily-logs)"]
    BD4 --> BD5["Check-Out (POST /boarding-stays/:id/check-out) -> Bebaskan Kamar & Tagih Menginap"]
  end
```
