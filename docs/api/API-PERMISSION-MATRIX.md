# PetCare OS — Matriks Permission, Cakupan (Scope) & Entitlement API (v1)

- **ADR yang Selaras:** `ADR-0002`, `ADR-0003`, `ADR-0008`, `ADR-0011`, `ADR-0014` (`ACCEPTED`).
- **Kebijakan Default:** **Fail-Closed Default-Deny.** Setiap rute controller ditolak secara default kecuali secara eksplisit diberi anotasi `@Scope(...)`, `@RequirePermission(...)`, dan (jika modular) `@RequireEntitlement(...)`, atau dikecualikan secara eksplisit melalui `@PublicEndpoint()`.

---

## 1. Urutan Eksekusi Guard Backend 8-Tahap Wajib

| Tahap | Guard / Lapisan NestJS | Data yang Diperiksa | Respons Kegagalan |
|---:|---|---|---|
| 1 | `AuthenticationGuard` | Cookie `HttpOnly` yang valid + `X-CSRF-Token` (web) atau token `Bearer`; pemeriksaan pencabutan Redis (`UserSession.revokedAt`, `User.isActive`) | `401 UNAUTHENTICATED` (`SESSION_REVOKED`) atau `403` (`CSRF_TOKEN_INVALID`) |
| 2 | `PrincipalSurfaceGuard` | `User.principalType` cocok dengan permukaan rute (`TENANT_STAFF` pada `/api/v1/*`, `PLATFORM_ADMIN` pada `/api/v1/platform/*`) + penegakan MFA | `403 FORBIDDEN` (`MFA_REQUIRED` / ketidakcocokan permukaan) |
| 3 | `TenantMembershipGuard` | `X-Organization-Id` terdapat pada `Membership` aktif milik pengguna (`status = ACTIVE`) & `Organization.status = ACTIVE` | `403 FORBIDDEN` (`ORGANIZATION_ACCESS_DENIED`) |
| 4 | `EntitlementGuard` | `OrganizationEntitlement` untuk `@RequireEntitlement('module.xxx')` & `Subscription.status` (mengizinkan pembacaan historis klinis/keuangan saat langganan berakhir sesuai `ADR-0014`) | `403 FORBIDDEN` (`ENTITLEMENT_REQUIRED` / `SUBSCRIPTION_SUSPENDED`) |
| 5 | `BranchScopeGuard` | Memvalidasi `X-Branch-Id` terhadap `Membership.branchScopeMode` (`ALL_BRANCHES` vs `EXPLICIT` + `MembershipBranch`); daftar akses kosong di bawah `EXPLICIT` gagal tertutup (fail-closed) | `403 FORBIDDEN` (`BRANCH_ACCESS_DENIED`) |
| 6 | `RbacPermissionGuard` | Menyelesaikan izin efektif untuk `(organizationId, membershipId, activeBranchId)` melintasi `MembershipRole` tingkat organisasi (`branchId IS NULL`) dan tingkat cabang | `403 FORBIDDEN` |
| 7 | `ResourcePolicyService` | Memverifikasi resource target ada dalam `organizationId` (jika tidak, `404` anti-enumerasi), cocok dengan `branchId` (jika tidak, `403 BRANCH_SCOPE_MISMATCH`), memeriksa kekekalan siklus hidup & `version` | `404` / `403` / `409` / `422` |
| 8 | `TenantDbContext` | Transaksi interaktif mengeksekusi `SELECT set_config('app.current_organization_id', $orgId, true)` di bawah peran `petcare_app (NOBYPASSRLS)` + Composite FK PostgreSQL | PostgreSQL RLS fail-closed |

---

## 2. Kode Fitur Module Entitlement (`OrganizationEntitlement`)

| Kode Fitur | Tipe | Modul / Batas yang Dikendalikan | Baca-Saja Historis Saat Langganan Berakhir? |
|---|---|---|---|
| `limit.max_branches` | `LIMIT` | `POST /branches` | Cabang yang sudah ada tetap dapat dibaca |
| `limit.max_staff` | `LIMIT` | `POST /memberships/invite` | Staf/audit yang sudah ada tetap dapat dibaca |
| `module.clinical` | `BOOLEAN` | Encounters, Observations, Diagnoses, TreatmentPlans, Procedures, Vaccinations, Consents, Referrals, DischargeSummaries | **YA** (pembacaan & ekspor dipertahankan sesuai `ADR-0014`) |
| `module.pharmacy` | `BOOLEAN` | DrugProfiles, Prescriptions, Dispensings, MedicationAdministrations, ControlledLogs, Recalls | **YA** (riwayat resep/dispensing tetap dapat dibaca) |
| `module.inventory` | `BOOLEAN` | Products, Warehouses, StockBalances/Movements, Adjustments, StockCounts, StockTransfers | Buku besar baca-saja dipertahankan |
| `module.procurement` | `BOOLEAN` | Suppliers, PurchaseOrders, GoodsReceipts, SupplierReturns | Riwayat baca-saja dipertahankan |
| `module.hospital` | `BOOLEAN` | Wards/Rooms/Beds, Admissions, BedAssignments, Monitorings, Nursing/Rounds/Handovers, Emergency/Triage | **YA** (riwayat rawat inap & pemulangan dapat dibaca) |
| `module.surgery` | `BOOLEAN` | Surgeries, Team, Checklists, Anesthesia, SurgicalNotes, Materials, Recovery | **YA** (catatan operasi dapat dibaca) |
| `module.pos` | `BOOLEAN` | CashSessions, POS Sales | **YA** (faktur/pembayaran selalu dapat dibaca untuk keperluan pajak) |
| `module.grooming` | `BOOLEAN` | GroomingBookings & Checklists | Riwayat baca-saja |
| `module.boarding` | `BOOLEAN` | BoardingFacilityRooms, BoardingReservations, BoardingStays, DailyLogs | Riwayat baca-saja |
| `module.webhooks` | `BOOLEAN` | Manajemen `WebhookEndpoint` keluar & pengirimannya | Pengiriman dijeda saat penangguhan |
| `module.whatsapp` | `BOOLEAN` | Kanal WA Gateway per tenant (`TenantWhatsappChannel`), test kirim, & notifikasi WhatsApp otomatis | Pengiriman WA otomatis dijeda saat penangguhan |
| `module.loyalty` | `BOOLEAN` | Promo/Voucher Diskon (`PromoVoucher`, `VoucherRedemption`) & Program Loyalitas (`LoyaltyProgram`, `LoyaltyPointLedger`) | Riwayat poin & voucher tetap dapat dibaca |

---

## 3. Matriks Permission RBAC Kanonis & Cakupan Endpoint (15 Modul yang Disetujui)

| Modul | Kode Permission | Endpoint yang Dicakup | Pola Cakupan (Scope) | Entitlement |
|---|---|---|---|---|
| **Platform Org** | `org.settings.read` / `org.settings.update` | `GET`/`PATCH /organizations/current`, `/notification-templates*` | `ORG_WIDE` | Inti |
| | `org.branch.read` / `org.branch.manage` | `GET`/`POST /branches`, `PATCH /branches/:branchId`, `/operating-hours`, `/holidays*`, `/static-qris` | `ORG_WIDE` / `BRANCH_SCOPED` | `limit.max_branches` (POST) |
| | `org.department.read` / `org.department.manage` | `GET`/`POST /branches/:branchId/departments`, `PATCH /departments/:id` | `BRANCH_SCOPED` | Inti |
| | `org.membership.read` / `org.membership.manage` | `/memberships/*`, `PUT /memberships/:id/branches|roles` | `ORG_WIDE` | `limit.max_staff` (undangan) |
| | `org.role.read` / `org.role.manage` | `/roles/*`, `GET /permissions` | `ORG_WIDE` | Inti |
| | `org.billing.read` / `org.billing.manage` | `/subscription/*` | `ORG_WIDE` | Inti |
| **Files** | `file.upload` / `file.delete` | `POST /files/upload-url`, `POST /files/:id/confirm`, `DELETE /files/:id` | Berbasis resource | Entitlement resource |
| | *(Unduhan mewarisi izin baca resource pemilik)* | `GET /files/:id/download-url` | Berbasis resource (`MedicalAccessLog` jika klinis) | Entitlement resource |
| **Customer** | `customer.read` / `customer.manage` | `GET`/`POST`/`PATCH`/`DELETE /customers*` | `ORG_WIDE` | Inti |
| | `customer.privacy.pseudonymize` | `POST /customers/:id/pseudonymize` | `ORG_WIDE` | Inti |
| **Patient** | `patient.read` / `patient.manage` | `/pets*`, `/allergies`, `/conditions`, `/weights`, `/identifications`, `/photos` | `ORG_WIDE` | Inti |
| | `patient.owner.manage` | `POST`/`PATCH /pets/:id/owners*` | `ORG_WIDE` | Inti |
| | `patient.timeline.read` | `GET /pets/:id/timeline` | `ORG_READ_BRANCH_WRITE` | Inti |
| **Scheduling** | `scheduling.catalog.read` / `scheduling.catalog.manage` | `/catalogs/services*` | `ORG_WIDE` | Inti |
| | `scheduling.resource.read` / `scheduling.resource.manage` | `/catalogs/resources*`, `/resources/:id/availability` | `BRANCH_SCOPED` | Inti |
| | `scheduling.appointment.read` / `scheduling.appointment.manage` | `/appointments*`, `/queues*` | `BRANCH_SCOPED` | Inti |
| **Clinical** | `clinical.catalog.read` / `clinical.catalog.manage` | `/catalogs/diagnoses|observation-types|procedures*` | `ORG_WIDE` | `module.clinical` |
| | `clinical.encounter.read` | `GET /encounters*`, `GET /pets/:petId/encounters`, `GET /pets/:id/vaccinations` | `ORG_READ_BRANCH_WRITE` | `module.clinical` |
| | `clinical.encounter.draft` | `POST /encounters`, `PATCH /draft`, `POST /observations|diagnoses|treatment-plans|procedures|submit-review` | `BRANCH_SCOPED` | `module.clinical` |
| | `clinical.encounter.finalize` | `POST /encounters/:id/finalize`, `POST /encounters/:id/void` | `BRANCH_SCOPED` | `module.clinical` |
| | `clinical.encounter.amend` | `POST /encounters/:id/amendments` | `BRANCH_SCOPED` | `module.clinical` |
| | `clinical.vaccination.manage` / `clinical.consent.manage` / `clinical.document.manage` | `/vaccinations`, `/consents*`, `/referrals*`, `/discharge-summaries*` | `BRANCH_SCOPED` | `module.clinical` |
| **Pharmacy** | `pharmacy.catalog.manage` | `/pharmacy/drug-profiles*`, `/pharmacy/drug-interactions` | `ORG_WIDE` | `module.pharmacy` |
| | `pharmacy.prescription.read` | `GET /prescriptions*` | `ORG_READ_BRANCH_WRITE` | `module.pharmacy` |
| | `pharmacy.prescription.create` | `POST /prescriptions`, `POST /prescriptions/:id/cancel` | `BRANCH_SCOPED` | `module.pharmacy` |
| | `pharmacy.prescription.authorize` | `POST /prescriptions/:id/review` | `BRANCH_SCOPED` | `module.pharmacy` |
| | `pharmacy.dispensing.create` / `pharmacy.dispensing.confirm` | `POST /prescriptions/:id/dispensings`, `POST /dispensings/:id/confirm|cancel`, `GET /drug-batches`, `GET /pharmacy/expiry-report` | `BRANCH_SCOPED` | `module.pharmacy` |
| | `clinical.medication.administer` | `POST /medication-administrations` | `BRANCH_SCOPED` | `module.pharmacy` |
| | `pharmacy.controlled.read` / `pharmacy.recall.manage` | `GET /pharmacy/controlled-logs`, `/pharmacy/recalls*` | `BRANCH_SCOPED` / `ORG_WIDE` | `module.pharmacy` |
| **Inventory** | `inventory.catalog.read` / `inventory.catalog.manage` | `/products*`, `/product-variants*`, `/catalogs/units-of-measure|product-categories*` | `ORG_WIDE` | `module.inventory` |
| | `inventory.warehouse.manage` | `/warehouses*` | `BRANCH_SCOPED` / `CENTRAL_INVENTORY` | `module.inventory` |
| | `inventory.stock.read` | `GET /inventory/balances`, `GET /inventory/movements` | `BRANCH_SCOPED` / `CENTRAL_INVENTORY` | `module.inventory` |
| | `inventory.movement.adjust` | `POST /inventory/adjustments` | `BRANCH_SCOPED` / `CENTRAL_INVENTORY` | `module.inventory` |
| | `inventory.count.execute` / `inventory.count.approve` | `/stock-counts*` | `BRANCH_SCOPED` / `CENTRAL_INVENTORY` | `module.inventory` |
| | `inventory.transfer.manage` / `inventory.central.operate` | `/stock-transfers*` & operasi pada `Warehouse(branchId = null)` | `CENTRAL_INVENTORY` / `BRANCH_SCOPED` | `module.inventory` |
| **Procurement** | `procurement.supplier.manage` | `/suppliers*` | `ORG_WIDE` | `module.procurement` |
| | `procurement.po.manage` / `procurement.po.approve` / `procurement.receive` | `/purchase-orders*`, `/goods-receipts*`, `/supplier-returns*` | `BRANCH_SCOPED` | `module.procurement` |
| **Hospital** | `hospital.facility.manage` | `/wards*`, `/rooms*`, `/beds*` | `BRANCH_SCOPED` | `module.hospital` |
| | `hospital.admission.read` / `hospital.admission.manage` / `hospital.care.record` | `/admissions*`, `/emergency-cases*` | `BRANCH_SCOPED` (ringkasan `ORG_READ`) | `module.hospital` |
| **Surgery** | `surgery.read` / `surgery.manage` / `surgery.operate` / `surgery.anesthesia.record` | `/surgeries*`, `/anesthesia-records/:id/observations` | `BRANCH_SCOPED` | `module.surgery` |
| **POS & Finance** | `pos.session.manage` / `pos.sale.execute` | `/cash-sessions*`, `/sales*` | `BRANCH_SCOPED` | `module.pos` |
| | `finance.tax.read` / `finance.tax.manage` | `/catalogs/tax-rates*` | `ORG_WIDE` | Inti |
| | `finance.invoice.read` / `finance.invoice.manage` / `finance.invoice.void` | `/invoices*` | `BRANCH_SCOPED` | Inti |
| | `finance.payment.record` / `finance.credit_note.issue` / `finance.refund.manage` | `/payments*`, `/payments/:id/verify-manual`, `/credit-notes*`, `/expenses*` | `BRANCH_SCOPED` | Inti |
| | `promo.voucher.manage` / `loyalty.manage` | `/promos/vouchers*`, `/loyalty/program`, `/customers/:id/loyalty*` | `ORG_WIDE` / `BRANCH_SCOPED` | `module.loyalty` |
| **Pet Services** | `grooming.manage` / `boarding.manage` | `/grooming-bookings*`, `/boarding-*` | `BRANCH_SCOPED` | `module.grooming` / `module.boarding` |
| **Governance** | `governance.approval.read` / `governance.approval.act` / `governance.approval.configure` | `/approval-workflows*`, `/approvals*` | `ORG_WIDE` | Inti |
| | `governance.audit.read` / `governance.medical_audit.read` | `GET /audit-logs`, `GET /medical-access-logs` | `ORG_WIDE` | Inti |
| | `clinical.protocol.manage` / `governance.incident.manage` | `/clinical-protocols*`, `/clinical-incidents*` | `ORG_WIDE` / `BRANCH_SCOPED` | Inti / `module.clinical` |
| **Integration** | `integration.credential.manage` | `/integrations/credentials*` | `ORG_WIDE` | Inti |
| | `integration.whatsapp.manage` | `/integrations/whatsapp*` | `ORG_WIDE` | `module.whatsapp` |
| | `integration.webhook.manage` | `/webhook-endpoints*` | `ORG_WIDE` | `module.webhooks` |
| **Platform Admin** | `platform.break_glass.manage` / `platform.diagnostics.read` | `/platform/access-grants*`, `/platform/organizations/:orgId/diagnostics` | `PLATFORM_ADMIN` (MFA wajib) | Platform |

---

## 4. Templat Peran Sistem (`Role.isSystem = true`)

*Catatan: Peran sistem merupakan templat yang tidak dapat diubah (`422 SYSTEM_ROLE_IMMUTABLE`). Organisasi dapat mengkloningnya menjadi peran kustom. Aturan anti-eskalasi mencegah pemberian izin yang melampaui cakupan milik pemanggil sendiri (`ADR-0008`).*

| Kode Peran Sistem | Cakupan Cabang Umum | Profil Kapabilitas Inti |
|---|---|---|
| `ORG_OWNER` | `ALL_BRANCHES` | Pengaturan organisasi penuh, penagihan, cabang, keanggotaan, peran, audit, keuangan, serta baca/kelola di seluruh modul aktif *(Catatan: finalisasi klinis tetap memerlukan penugasan kredensial dokter hewan sesuai kebijakan klinik)*. |
| `BRANCH_MANAGER` | Cabang yang ditugaskan | Jadwal cabang, koordinasi staf, persetujuan (PO/opname stok/pengembalian dana), penutupan sesi kas/keuangan, inventaris cabang, insiden. |
| `VETERINARIAN` | Cabang yang ditugaskan | Kontinuitas klinis `ORG_READ_BRANCH_WRITE`, draf/finalisasi/amandemen SOAP, diagnosis, rencana perawatan, vaksinasi, pembuatan & otorisasi resep, dokter bedah utama, pemulangan pasien. |
| `VET_NURSE` | Cabang yang ditugaskan | Draf klinis & tanda vital/observasi (`submit-review`), pemantauan rawat inap, catatan keperawatan, serah terima shift (handover), jadwal pakan/terapi cairan, pemberian obat, daftar periksa/pemulihan bedah. |
| `PHARMACIST` | Cabang yang ditugaskan | Profil/interaksi obat, peninjauan/otorisasi resep (tunduk pada kebijakan *four-eyes* klinik `OQ-22`), pembuatan & konfirmasi dispensing, laporan FEFO/kedaluwarsa, log obat terkontrol, penarikan produk (recall). |
| `CASHIER` | Cabang yang ditugaskan | Buka/tutup `CashSession`, penyelesaian POS `Sale`, pembuatan/penerbitan faktur, pencatatan pembayaran (tanpa wewenang pembatalan/pengembalian dana tanpa izin/persetujuan manajer). |
| `RECEPTIONIST` | Cabang yang ditugaskan | Registrasi Pelanggan & Hewan Peliharaan, janji temu, check-in, tiket antrean walk-in, pemesanan grooming/boarding, melihat faktur. |
| `INVENTORY_MANAGER` | Cabang yang ditugaskan atau Pusat | Produk/varian, gudang, penyesuaian stok, opname stok, transfer stok, pemasok, pesanan pembelian (PO), penerimaan barang, retur pemasok. |
| `GROOMER` | Cabang yang ditugaskan | Pemesanan grooming, daftar periksa penerimaan/penyelesaian, unggah foto sebelum/sesudah, catatan harian boarding. |
