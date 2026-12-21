# PetCare OS — Domain Map & Cross-Module Dependencies

- **Fase:** Phase 0 — Context Ingestion
- **Sumber Acuan:** `00-PROJECT-CONTEXT.md`, `01-DATA-ARCHITECTURE.md`, `schema.prisma`, `SCHEMA-COVERAGE.md`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, `IMPLEMENTATION-PLAN.md`.
- **Tujuan:** Memetakan seluruh *bounded context*, kepemilikan data, lingkup tenancy/branch, ketergantungan antar-modul, cakupan artefak saat ini, serta area kepemilikan domain yang masih ambigu atau belum ditetapkan.

---

## 1. Katalog Bounded Context

### 1.1 Empat Belas Domain Kanonis (`01-DATA-ARCHITECTURE.md` §3)

| # | Bounded Context | Kepemilikan Data (Owns) | Dilarang Dimiliki (Must Not Own) | Lingkup Tenancy & Branch | Status Cakupan `schema.prisma` |
|---|---|---|---|---|---|
| 1 | **Platform Core** *(Identity, Tenancy, Org, AuthZ, SaaS Entitlements)* | `Organization`, `Branch`, `Department`, `User`, `Membership`, `Role`, `Permission`, `MembershipRole`, `RolePermission`, `MembershipBranch`, `Plan`, `PlanEntitlement`, `Subscription`, `SubscriptionItem`, `OrganizationEntitlement`, `UsageRecord`, Localization | Clinical notes, transaksi operasional | Platform-global (`User`, `Permission`, `Plan`) + Org-scoped + Branch-scoped | **Parsial** (Org, Branch, User, Membership, RBAC ada; Department, Session/Auth, SaaS Plan/Subscription/Entitlement belum ada) |
| 2 | **Customer** | `Customer`, `CustomerContact`, `CustomerAddress`, preferensi komunikasi & consent pelanggan | Medical diagnosis, rekam klinis | **Organization-wide** (lintas cabang dalam 1 org) | **Parsial** (`Customer`, `CustomerContact` ada; `CustomerAddress`, consent/preferensi belum ada) |
| 3 | **Patient** | `Species`, `Breed`, `Pet`, `PetOwner`, `PetIdentification`, `PetAllergy`, `PetCondition`, `PetWeightRecord`, `PetPhoto`, `OwnershipHistory` | Encounter documentation | Platform read-only (`Species`, `Breed`)* + **Organization-wide** (`Pet` & riwayat identitas) | **Parsial** (`Species`, `Breed`, `Pet`, `PetOwner` ada; Allergy, Condition, Weight, Identification, History belum ada) |
| 4 | **Scheduling** | `Service`, `Appointment`, `AppointmentService`, `AppointmentResource`, `QueueTicket`, `Resource`, `ResourceAvailability`, `BookingChange` | Clinical decision | **Branch-scoped** (dalam Org) | **Minimal** (hanya `Appointment`; Service, Resource, Availability, QueueTicket belum ada) |
| 5 | **Clinical** | `Encounter`, `ClinicalNote`, `ObservationType`, `Observation`, `DiagnosisCatalog`, `EncounterDiagnosis`, `TreatmentPlan`, `TreatmentPlanItem`, `ProcedureCatalog`, `ProcedureExecution`, `ConsentTemplate`, `Consent`, `ConsentSignature`, `MedicalAmendment`, `Referral`, `DischargeSummary`, `VaccinationRecord` | Stock balance, eksekusi farmasi | Catalog global/org + **Branch-scoped write / Org-wide patient continuity** *(perlu ketegasan aturan baca lintas cabang)* | **Parsial + Rusak** (`Encounter`, `Observation`, `DiagnosisCatalog`, `EncounterDiagnosis`, `Treatment` ada; `MedicalAmendment` dirujuk tapi tidak didefinisikan; Consent, TreatmentPlan, Procedure, Vaccination, Referral, Discharge belum ada) |
| 6 | **Pharmacy** | `DrugProfile`, `DrugInteractionRule`, `Prescription`, `PrescriptionItem`, `Dispensing`, `DispensingItem`, `MedicationAdministration`, `MedicationRecall`, `ControlledMedicineLog` | General product retail sale | **Branch-scoped** operasional (terkait Encounter/Admission/Warehouse) | **Parsial + Putus Relasi** (`Prescription`, `PrescriptionItem`, `Dispensing`, `DispensingItem` ada; `MedicationAdministration`, `DrugProfile`, Interaction, Recall, ControlledLog belum ada; link ke Variant/Warehouse bermasalah) |
| 7 | **Inventory** | `Product`, `ProductVariant`, `ProductCategory`, `UnitOfMeasure`, `Warehouse`, `WarehouseLocation`, `ProductBatch`, `StockMovement`, `StockMovementLine`, `StockBalance`, `StockCount`, `StockCountLine`, `StockTransfer`, `StockTransferLine` | Prescription intent | Catalog (`Product`, `Variant`) **Org-wide**; `Warehouse`/`Batch`/`Movement`/`Balance` **Org/Branch-scoped** *(warehouse bisa `branchId = null`)* | **Parsial** (Product, Variant, Warehouse, Batch, Movement, Balance ada; Category, UoM, Location, StockCount, StockTransfer, MovementLine belum ada) |
| 8 | **Procurement** | `Supplier`, `PurchaseOrder`, `PurchaseOrderLine`, `GoodsReceipt`, `GoodsReceiptLine`, `SupplierReturn` | Retail invoice | `Supplier` **Org-wide**; PO/Receipt/Return **Branch-scoped** | **Parsial** (`Supplier`, `PurchaseOrder`, `PurchaseOrderLine` ada; `GoodsReceipt`, `SupplierReturn` belum ada) |
| 9 | **Retail** *(POS & Ecommerce)* | `Sale`, `SaleLine`, `CustomerOrder`, `CustomerOrderLine`, promo/diskon/loyalty, pengiriman ecommerce | Medical encounter | **Branch-scoped** (POS) / **Org + Fulfillment Branch** (Ecommerce) | **Belum ada (0%)** |
| 10 | **Hospital** *(Inpatient, Emergency, ICU, & sementara mencakup Surgery)* | `Ward`, `Room`, `Bed`, `Admission`, `BedAssignment`, `PatientMonitoring`, `NursingNote`, `DoctorRound`, `Handover`, `FeedingSchedule`, `FluidTherapyRecord`, `EmergencyCase`, `TriageAssessment` (+ `Surgery` dkk.?) | Stock ledger | **Branch-scoped** | **Parsial** (Ward, Room, Bed, Admission, BedAssignment, PatientMonitoring, Handover, Surgery ada; NursingNote, DoctorRound, Feeding, Fluid, Emergency, Triage, Surgery sub-models belum ada) |
| 11 | **Finance** | `Invoice`, `InvoiceLine`, `Payment`, `PaymentAllocation`, `Refund`, `CreditNote`, `CashSession`, `CashMovement`, `Expense`, `Account`, `JournalEntry`, `JournalEntryLine`, `Currency`, `ExchangeRate`, `TaxRate` | Clinical authority | `Invoice`/`Payment`/`CashSession` **Branch-scoped**; Chart of Accounts/Tax/Currency **Org/Platform-scoped** | **Parsial** (`Invoice`, `InvoiceLine`, `Payment`, `PaymentAllocation` ada; Refund, CashSession, Expense, TaxRate, ExchangeRate, Journal belum ada) |
| 12 | **Governance** | `ApprovalWorkflow`, `ApprovalStep`, `ApprovalRequest`, `ApprovalAction`, `ClinicalProtocol`, `ClinicalProtocolVersion`, `ClinicalIncident`, `CorrectiveAction`, `QualityIndicator`, `AuditLog`, `DataRetentionPolicy` | Eksekusi bisnis spesifik domain | Platform + **Org-scoped** (+ konteks Branch opsional) | **Minimal** (hanya `AuditLog`; seluruh Approval, Protocol, Incident, Retention belum ada) |
| 13 | **Notification** | `NotificationTemplate`, `NotificationDelivery`, `NotificationPreference`, jadwal pengiriman/reminder | Business source of truth | **Org-scoped** + preferensi per User/Customer | **Belum ada (0%)** |
| 14 | **Integration** | `IntegrationCredential`, `WebhookEndpoint`, `WebhookDelivery`, `ExternalReference`, `PaymentWebhookEvent` | Core business records | **Org-scoped** (atau Platform untuk shared connector) | **Belum ada (0%)** |

*\*Catatan: `01-DATA-ARCHITECTURE.md` §2.2 menyebut katalog `Species` global bersifat platform-owned & read-only, namun belum menetapkan apakah tenant diperbolehkan menambah `Breed` atau `DiagnosisCatalog` kustom tingkat organisasi.*

### 1.2 Kapabilitas Produk Tanpa Pemilik Bounded Context Eksplisit di `01-DATA-ARCHITECTURE.md` §3

Analisis silang antara `00-PROJECT-CONTEXT.md`, `04-UI-UX-WIREFRAMES.md`, `SCHEMA-COVERAGE.md`, dan `01-DATA-ARCHITECTURE.md` menemukan **7 area kapabilitas** yang muncul di ruang lingkup produk/UI/skema tetapi **belum memiliki definisi pemilik domain eksplisit** di tabel batas domain (`01-DATA-ARCHITECTURE.md` §3):

| Area Kapabilitas | Muncul di Dokumen | Ambiguitas Kepemilikan | Prioritas Temuan |
|---|---|---|---|
| **Surgery (Bedah & Anestesi)** | `00-PROJECT-CONTEXT.md` (Pilar 3: Clinical), `01-DATA-ARCHITECTURE.md` §4 (digabung dengan Hospital), `03-API-CONTRACT.md` §13 (digabung dengan Hospital) | Apakah milik **Clinical**, **Hospital**, atau sub-domain tersendiri? Memengaruhi hak akses, jadwal ruang operasi (`Scheduling`), consent (`Clinical`), dan billing. | `HIGH` |
| **Grooming & Boarding** | `00-PROJECT-CONTEXT.md` (Pilar 2: Pet Business), `04-UI-UX-WIREFRAMES.md` §11, `SCHEMA-COVERAGE.md` | Tidak muncul di tabel 14 domain `01-DATA-ARCHITECTURE.md` §3 maupun §4! Apakah masuk **Scheduling**, **Retail/Services**, atau bounded context baru (`PetServices`)? | `HIGH` |
| **File / Document Storage (`FileAsset`)** | `ADR-0007`, `01-DATA-ARCHITECTURE.md` §6.1, `04-UI-UX-WIREFRAMES.md` (`FileUploader`, Documents), `SCHEMA-COVERAGE.md` | Tidak ada pemilik domain (Platform Core vs Shared Infrastructure Service vs Document Domain). Memengaruhi otorisasi signed URL dan kebijakan retensi file medis. | `HIGH` |
| **Customer Portal (External Access)** | `00-PROJECT-CONTEXT.md` (Pilar 6), `04-UI-UX-WIREFRAMES.md` §12 | Belum ditetapkan apakah menjadi BFF/Experience Layer di atas Customer/Patient/Scheduling/Finance atau domain tersendiri dengan model *sharing/disclosure* khusus. | `HIGH` |
| **Laboratory, Radiology & Equipment** | `00-PROJECT-CONTEXT.md` (Pilar 4 & 7), `04-UI-UX-WIREFRAMES.md` §3 (Sidebar: Laboratory), `SCHEMA-COVERAGE.md` | Tidak tercantum di 14 domain `01-DATA-ARCHITECTURE.md` §3 maupun §4 (walau disebut di non-goals untuk integrasi perangkat penuh & PACS/DICOM penuh). Perlu domain `Diagnostics` untuk fase lanjutan. | `MEDIUM` |
| **Reporting & Analytics** | `04-UI-UX-WIREFRAMES.md` §3 & §4.1 (Owner Dashboard, Branch Performance, Reports) | Tidak ada definisi pemilik *read model* / agregasi lintas domain (Revenue, Expenses, Visits, Active Inpatients, Expiry Report). Risiko query analitik langsung memukul tabel transaksional. | `MEDIUM` |
| **AI-Assisted Administration** | `00-PROJECT-CONTEXT.md` (Pilar 6), `CLAUDE.md` | Belum ada domain/service pemilik orkestrasi prompt, redaksi PII, dan audit provenans draf AI. | `LOW` *(untuk MVP non-AI)* |

---

## 2. Context Map & Hubungan Antar-Domain

Diagram berikut memetakan arah ketergantungan antar-domain di dalam *Modular Monolith* (`ADR-0001`). Panah padat (`-->`) menandakan ketergantungan sinkron/referensial (melalui service contract, bukan direct table write lintas domain); panah putus-putus (`-.->`) menandakan komunikasi asinkron berbasis domain event/outbox (`ADR-0010`).

```mermaid
flowchart TB
    subgraph Foundation["Foundation & Cross-Cutting (Upstream for All)"]
        PLAT["Platform Core\n(Org, Branch, Auth, RBAC, Entitlements)"]
        GOV["Governance\n(AuditLog, Approvals, Protocols, Incidents)"]
        FILE["File Storage Service*\n(Private R2 Metadata & Signed URLs)"]
    end

    subgraph IdentityData["Master Entities (Org-Wide)"]
        CUST["Customer\n(Profile, Contacts, Addresses)"]
        PAT["Patient\n(Pet, Species, Breed, Allergies, Owners)"]
    end

    subgraph ClinicalCare["Care Delivery (Branch-Scoped Ops)"]
        SCHED["Scheduling\n(Appointments, Resources, Queue)"]
        CLIN["Clinical\n(Encounters, SOAP, Obs, Dx, Plans, Consent)"]
        PHARM["Pharmacy\n(Rx, Review, Dispensing, Admin)"]
        HOSP["Hospital & Surgery*\n(Admissions, Wards/Beds, Monitoring, Surgery)"]
        PETSVC["Grooming & Boarding*\n(Unassigned Domain Owner)"]
    end

    subgraph CommerceOps["Supply Chain & Commerce"]
        INV["Inventory\n(Products, Variants, Batches, Ledger, Balances)"]
        PROC["Procurement\n(Suppliers, PO, GoodsReceipt, Returns)"]
        RET["Retail / POS / Ecommerce\n(Sales, Orders)"]
        FIN["Finance\n(Invoices, Payments, Refunds, CashSessions)"]
    end

    subgraph Ecosystem["Async & External Ecosystem"]
        NOTIF["Notification\n(Templates, Preferences, Delivery)"]
        INTEG["Integration\n(Payment Webhooks, Outbound Webhooks)"]
        PORTAL["Customer Portal*\n(Consent-Gated Read/Booking View)"]
    end

    PLAT --> CUST & PAT & SCHED & CLIN & PHARM & HOSP & INV & PROC & RET & FIN & GOV & NOTIF & INTEG
    CUST --> PAT
    PAT --> SCHED & CLIN & HOSP & PETSVC
    SCHED --> CLIN
    SCHED --> PETSVC

    CLIN --> PHARM
    CLIN --> HOSP
    CLIN --> FILE

    PHARM --> INV
    HOSP --> PHARM
    HOSP --> INV
    PROC --> INV
    RET --> INV

    CLIN -.->|"billable items / finalized"| FIN
    PHARM -.->|"dispensed items"| FIN
    HOSP -.->|"stay & procedure charges"| FIN
    RET -->|"checkout / POS sale"| FIN
    PETSVC -.->|"service charges"| FIN
    CUST --> FIN

    INTEG -->|"verified payment callback"| FIN
    FIN -.->|"invoice/payment events"| NOTIF
    FIN -.->|"domain events"| INTEG
    SCHED -.->|"booking/reminder events"| NOTIF
    CLIN -.->|"encounter.finalized"| INTEG
    PHARM -.->|"rx/dispensing events"| NOTIF
    INV -.->|"stock.low / stock.expiring"| NOTIF

    CLIN & PHARM & INV & PROC & FIN -.->|"audit & approval requests"| GOV
    PORTAL --> CUST & PAT & SCHED & FIN
```

*\*Tanda bintang (`*`) menunjukkan domain/kapabilitas yang belum ditetapkan kepemilikan resminya di `01-DATA-ARCHITECTURE.md` §3.*

---

## 3. Matriks Ketergantungan Antar-Modul & Kontrak Interaksi

Aturan inti Modular Monolith (`CLAUDE.md` & `ADR-0001`): **modul dilarang melakukan write langsung ke tabel milik modul lain**; interaksi lintas domain wajib melalui domain service interface (dalam transaksi yang sama bila mensyaratkan konsistensi ACID) atau melalui *Transactional Outbox* event (bila bersifat eventual consistency).

| Modul Konsumen (Downstream) | Modul Penyedia (Upstream) | Jenis Interaksi | Data / Operasi yang Dibutuhkan | Risiko Coupling & Catatan Kritis |
|---|---|---|---|---|
| **Semua Modul** | **Platform Core** | Sinkron (Request Context & Guards) | Validasi `organizationId`, `branchId`, `Membership`, permission, dan `OrganizationEntitlement` | Ketergantungan fondasional; wajib *fail-closed* dan tidak bocor ke query manual per controller. |
| **Patient** | **Customer** | Sinkron (Referensi FK) | Relasi `PetOwner` (effective-dated) antara `Pet` dan `Customer` | Wajib composite FK `(customerId, organizationId)` untuk mencegah linkage lintas tenant. |
| **Scheduling** | **Patient**, **Platform Core** | Sinkron | Validasi `Pet`, `Branch`, `Service`, `Resource`, dan staf yang ditugaskan | Risiko *double-booking* bila tidak dikunci exclusion constraint + transaksi DB. |
| **Clinical** | **Patient**, **Scheduling**, **File Storage** | Sinkron | Ambil alergi/riwayat `Pet`, tautan `Appointment → Encounter`, lampiran medis | `schema.prisma` saat ini **belum punya relasi `Appointment ↔ Encounter`** dan belum punya `FileAsset` (`HIGH`). |
| **Pharmacy** | **Clinical**, **Inventory**, **Patient** | Sinkron (ACID untuk Confirm Dispensing) | `Prescription` dari `Encounter`; cek alergi `Pet`; potong stok via `Inventory.postMovement()` saat `Dispensing.confirm` | **BLOCKER:** `PrescriptionItem` menunjuk `Product`, sedangkan `Inventory` beroperasi di `ProductVariant` + `Warehouse`. |
| **Hospital** | **Patient**, **Clinical**, **Pharmacy**, **Inventory** | Sinkron | `Admission` dari `Pet`/`Encounter`, `BedAssignment`, `MedicationAdministration` dari stok bangsal (`StockMovement: CONSUMPTION`) | Risiko double-occupancy cage/bed tanpa partial unique index; jalur konsumsi obat bangsal belum dimodelkan. |
| **Procurement** | **Inventory**, **Governance** | Sinkron | `PurchaseOrder` (butuh approval via Governance), `GoodsReceipt` memicu `Inventory.postMovement(PURCHASE_RECEIPT)` & pembuatan `ProductBatch` | `GoodsReceipt` belum ada di `schema.prisma`, sehingga alur PO → stok terputus. |
| **Retail (POS)** | **Inventory**, **Customer**, **Finance** | Sinkron (ACID) | Baca harga/produk, potong stok (`StockMovement: SALE`), terbitkan `Invoice` & terima `Payment` / `CashSession` | Memerlukan transaksi atomik antara penyelesaian penjualan, pemotongan stok, dan pembuatan invoice/pembayaran. |
| **Finance** | **Customer**, **Clinical**, **Pharmacy**, **Hospital**, **Retail**, **Integration** | Sinkron (Issuance & Webhook) + Event | Ambil *billable line items* dari berbagai modul sumber; terima webhook payment terverifikasi dari `Integration` | `InvoiceLine.sourceType`/`sourceId` bersifat polimorfik (tanpa FK DB) → rawan *double-billing* jika tidak ada constraint unik/idempotensi sumber tagihan! |
| **Governance** | **Semua Modul** | Sinkron (Audit/Approval) + Event | Rekam `AuditLog`, kelola `ApprovalRequest` (PO, stock count discrepancy, refund, dll.) | Jika `ApprovalWorkflow` bersifat generik lintas modul, perlu kontrak callback/state-machine yang tegas agar Governance tidak memiliki logika bisnis domain lain. |
| **Notification & Integration** | **Scheduling, Clinical, Pharmacy, Inventory, Finance, Platform** | Asinkron (Outbox + BullMQ) | Kirim pengingat janji temu, notifikasi hasil/pembayaran, alert stok menipis/kedaluwarsa, outbound webhook | **Wajib** tidak pernah menyertakan catatan medis penuh pada payload webhook umum (`03-API-CONTRACT.md` §16). |

---

## 4. Alur Transaksi & Event Kritis Lintas Domain

Lima rantai kerja end-to-end yang paling rentan terhadap inkonsistensi data:

### 4.1 Alur Klinis → Farmasi → Inventaris → Keuangan
```text
[Scheduling: Appointment/Check-in]
   └─► [Clinical: Encounter (DRAFT → FINALIZED)]
          ├─► [Pharmacy: Prescription (DRAFT → AUTHORIZED)]  ← TIDAK memotong stok
          │      └─► [Pharmacy: Dispensing (DRAFT → CONFIRMED)]
          │             └─► (ACID TX) [Inventory: Lock StockBalance → Insert StockMovement(DISPENSING) → Update StockBalance]
          │             └─► (Outbox) dispensing.confirmed
          └─► [Finance: Invoice (DRAFT → ISSUED)] ← agregasi jasa klinis + tindakan + item dispensing
                 └─► [Finance: Payment + PaymentAllocation] (atau via Integration Webhook)
                        └─► (Outbox) payment.succeeded → [Notification]
```
**Titik Risiko Kritis:**
1. Belum ada mekanisme pencegahan *double-billing* ketika satu `Encounter` atau `Dispensing` ditarik ke `Invoice` lebih dari satu kali (`HIGH`).
2. Belum jelas apakah `Invoice` dibuat sebelum `Dispensing.confirm` (bayar dulu baru ambil obat — umum di klinik Indonesia) atau setelah `Dispensing.confirm` (ambil obat lalu bayar), serta dampaknya terhadap reservasi stok (`HIGH`).

### 4.2 Alur Rawat Inap (Hospital) → Administrasi Obat → Inventaris
```text
[Hospital: Admission]
   ├─► [Hospital: BedAssignment (active, non-overlapping)]
   ├─► [Hospital: PatientMonitoring & NursingNote]
   ├─► [Pharmacy: MedicationAdministration (dari ward stock)]
   │      └─► (ACID TX) [Inventory: StockMovement(CONSUMPTION) pada Ward Warehouse]
   ├─► [Hospital: Handover antar shift]
   └─► [Hospital: Discharge] → [Finance: Billing episode rawat inap]
```
**Titik Risiko Kritis:** `MedicationAdministration`, `NursingNote`, dan relasi `Admission → Encounter` belum ada di `schema.prisma` (`HIGH`).

### 4.3 Alur Pengadaan (Procurement) & Transfer Stok
```text
[Procurement: PurchaseOrder (DRAFT → SUBMITTED)]
   └─► [Governance: ApprovalRequest → APPROVED]
          └─► [Procurement: GoodsReceipt]
                 └─► (ACID TX) [Inventory: Upsert ProductBatch + Insert StockMovement(PURCHASE_RECEIPT) + Update StockBalance]

[Inventory: StockTransfer (SHIPPED)]
   └─► (ACID TX) Kurangi stok sumber + catat in-transit
[Inventory: StockTransfer (PARTIALLY_RECEIVED / RECEIVED)]
   └─► (ACID TX) Tambah stok tujuan + selesaikan in-transit + dokumentasikan selisih
```
**Titik Risiko Kritis:** `GoodsReceipt` dan `StockTransfer` tidak ada di `schema.prisma`, dan model penyimpanan kuantitas *in-transit* (gudang virtual in-transit vs kolom `quantityInTransit` vs transfer ledger) belum ditentukan (`HIGH`).

### 4.4 Alur POS Ritel & Sesi Kasir
```text
[Finance: CashSession (OPEN)]
[Retail: Sale (DRAFT → COMPLETED)]
   └─► (ACID TX)
         1. Validasi harga server-side & ketersediaan stok
         2. [Inventory: StockMovement(SALE) + StockBalance]
         3. [Finance: Invoice(ISSUED/PAID) + Payment + PaymentAllocation + CashMovement]
         4. [Governance: AuditLog] + [Outbox: payment.succeeded]
```
**Titik Risiko Kritis:** `Sale`, `SaleLine`, `CashSession`, `CashMovement`, dan `Refund` belum ada di `schema.prisma` (`BLOCKER` untuk slice POS/Retail).

### 4.5 Alur Webhook Pembayaran Eksternal
```text
[Payment Provider] ──POST /webhooks/payments/:provider──► [Integration]
   1. Verify cryptographic signature (fail closed)
   2. (ACID TX) Insert PaymentWebhookEvent (UNIQUE provider + eventId) → idempotency check
   3. Reconcile amount, currencyCode, merchantRef against Payment/Invoice
   4. [Finance: Update Payment → SUCCEEDED + PaymentAllocation + Invoice status]
   5. [Outbox: payment.succeeded] → Async [Notification]
```
**Titik Risiko Kritis:** Tabel `PaymentWebhookEvent` / `ProviderEvent` belum ada di `schema.prisma`, dan `Payment` tidak punya unique constraint pada `(provider, providerRef)` (`BLOCKER` untuk pembayaran online).

---

## 5. Matriks Cakupan Domain terhadap Artefak & Rencana Vertical Slice

Pemetaan keselarasan antara 14+ domain dengan 4 artefak (`schema.prisma`, `03-API-CONTRACT.md`, `04-UI-UX-WIREFRAMES.md`, dan `IMPLEMENTATION-PLAN.md` Phase 8):

| Domain | `schema.prisma` | `03-API-CONTRACT.md` | `04-UI-UX-WIREFRAMES.md` | Urutan Slice (`IMPLEMENTATION-PLAN.md` §Phase 8) | Gap Kesiapan |
|---|---|---|---|---|---|
| **Platform Core (Auth, Org, Branch, RBAC)** | Parsial (tanpa Auth Session, Department, Entitlement) | Parsial (tanpa CRUD Membership/Role/Permission/Entitlement) | Ada (AppShell, Switcher, Settings) | **Slice 1** | `BLOCKER` — Auth/Session, Entitlement, & tenant FK belum lengkap |
| **Customer & Patient** | Parsial (error kompilasi `Pet.membershipGrants`; tanpa Allergy/Condition/Weight/Vaccine) | Cukup lengkap (tapi `/vaccinations` & `/timeline` tanpa model penuh) | Lengkap (Patient Profile & Alerts) | **Slice 2** | `BLOCKER` — Error kompilasi `Pet` & data alergi/vaksinasi hilang |
| **Scheduling** | Minimal (hanya `Appointment`; tanpa Service/Resource/Queue) | Lengkap (`/appointments/*`, `/queues/*`) | Lengkap (Calendar & Queue) | **Slice 3** | `HIGH` — Schema tidak mendukung payload `serviceIds`/`assignedStaffId` dan `/queues` |
| **Clinical** | Parsial + Rusak (referensi `MedicalAmendment` tidak ada; `Treatment` vs `TreatmentPlan`) | Lengkap (`/encounters/*`) | Lengkap (SOAP Editor, Finalize, Amend) | **Slice 3 & 4** | `BLOCKER` — Schema tidak valid; model immutability & amendment belum lengkap |
| **Finance** | Parsial (hanya Invoice/Line/Payment/Allocation; tanpa Refund, CashSession, WebhookEvent, Tax) | Cukup lengkap (tapi tanpa Void/Credit Note) | Parsial (POS Checkout, InvoiceSummary, PaymentDialog) | **Slice 4** (Invoice/Payment) & **Slice 7** (Full Finance) | `BLOCKER` — Reversal/Refund & Webhook idempotency belum dimodelkan |
| **Inventory** | Parsial (tanpa unique constraint Balance, StockCount, StockTransfer, UoM) | Hampir lengkap (tapi endpoint Stock Adjustment tidak terdaftar di tabel!) | Ada (Stock Opname, Ledger) | **Slice 5** | `BLOCKER` — `StockBalance` rawan duplikat NULL batch; `StockCount` hilang |
| **Pharmacy** | Parsial + Putus Relasi (tanpa DrugProfile, Interaction, MedicationAdministration) | Lengkap (`/prescriptions/*`, `/dispensings/*`, `/medication-administrations`) | Lengkap (Pharmacy Workbench) | **Slice 6** | `BLOCKER` — Ketidakcocokan `Product` vs `ProductVariant` + tidak ada `warehouseId` |
| **Procurement** | Parsial (PO tanpa GoodsReceipt & SupplierReturn) | Lengkap (`/suppliers`, `/purchase-orders/*`) | Belum ada wireframe khusus | **Slice 7** | `HIGH` — Penerimaan barang (`/receive`) tidak punya model `GoodsReceipt` |
| **Retail (POS & Ecommerce)** | Tidak ada (0%) | Parsial (`/sales/*`; tanpa Ecommerce) | Ada (Cashier POS) | **Slice 7** | `HIGH` — Seluruh entitas Retail belum dimodelkan |
| **Hospital & Surgery** | Parsial (tanpa Anesthesia, Checklist, Consent, Nursing, Triage, Emergency) | Cukup lengkap (`/surgeries/*`, `/admissions/*`) | Lengkap (Ward Board, Surgery Stepper) | **Slice 7** | `HIGH` — Tanpa partial unique index `BedAssignment` & sub-model bedah |
| **Grooming & Boarding** | Tidak ada (0%) | Tidak ada (0%) | Ada (Ringkasan §11 + Sidebar) | **Slice 7** | `MEDIUM` — Belum punya domain owner & kontrak API |
| **Laboratory & Diagnostics** | Tidak ada (0%) | Tidak ada (0%) | Sidebar saja | **Slice 7** | `MEDIUM` — Belum punya domain owner & kontrak API |
| **Governance** | Minimal (`AuditLog` saja) | Parsial (`/approvals/*`, `/audit-logs`, `/clinical-incidents`) | Komponen saja (ApprovalTimeline, AuditHistory) | Lintas Slice (Audit di **Slice 1**, sisanya bertahap) | `HIGH` — Approval & Incident belum dimodelkan; perlindungan append-only `AuditLog` belum ada |
| **Notification & Integration** | Tidak ada (0%) | Parsial (`/notifications`, webhook catalog, `/webhooks/payments/:provider`) | Belum ada wireframe khusus | Lintas Slice (mulai **Slice 4/7**) | `HIGH` — Outbox, WebhookDelivery, & Notification model belum ada |
| **Customer Portal** | Tidak ada (0%) | Tidak ada (0%) | Ada (§12) | **Slice 7** | `MEDIUM` — Model identitas & disclosure consent belum ditetapkan |

---

## 6. Ringkasan Temuan Pemetaan Domain

| ID | Temuan | Prioritas |
|---|---|---|
| `DM-01` | **Ketidakselarasan batas relasi Pharmacy ↔ Inventory:** `PrescriptionItem` merujuk `Product` sementara `StockMovement`/`StockBalance` merujuk `ProductVariant` + `Warehouse`, dan `Dispensing` tidak mencatat `branchId`/`warehouseId`. Memutus alur inti Slice 6. | `BLOCKER` |
| `DM-02` | **Tujuh kapabilitas produk belum punya pemilik bounded context eksplisit di `01-DATA-ARCHITECTURE.md` §3:** Surgery (Clinical vs Hospital), Grooming & Boarding, File Storage (`FileAsset`), Customer Portal, Laboratory/Diagnostics, Reporting/Analytics, dan AI Assistance. | `HIGH` |
| `DM-03` | **Aturan visibilitas lintas-cabang dalam satu organisasi belum seragam per domain:** `Customer` dan `Pet` bersifat org-wide, tetapi belum ada aturan tegas apakah staf yang hanya diberi akses Branch A boleh membaca `Encounter`, `Prescription`, `Admission`, atau `Invoice` yang dibuat di Branch B (dan apakah *Warehouse* dengan `branchId = null` dapat diakses cabang mana saja). | `HIGH` |
| `DM-04` | **Kontrak integrasi Billing (`InvoiceLine.sourceType`/`sourceId`) belum memiliki mekanisme anti-double-billing & alur urutan bayar vs dispensing:** Rawan duplikasi tagihan dan ambiguitas kapan stok obat dipotong relatif terhadap pembayaran. | `HIGH` |
| `DM-05` | **Ketiadaan relasi struktural kunci antar-domain dalam `schema.prisma`:** Tidak ada link `Appointment ↔ Encounter`, `Admission ↔ Encounter`, `Surgery ↔ Pet/Encounter`, serta tidak ada model `OutboxEvent` untuk komunikasi asinkron antar-modul. | `HIGH` |
| `DM-06` | **Belum ada pemisahan strategi Read Model / Reporting dari OLTP:** Dashboard Owner dan laporan konsolidasi lintas cabang membutuhkan agregasi lintas Finance, Clinical, Hospital, dan Inventory yang belum dipetakan kepemilikan dan pola query-nya. | `MEDIUM` |
