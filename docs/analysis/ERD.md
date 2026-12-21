# PetCare OS — Complete Entity Relationship Diagrams (Phase 3)

- **Schema Reference:** `schema.prisma` (**154 models**, **54 enums**, validated with `Node.js v24.11.1` + `Prisma CLI 7.10.1`)
- **Konvensi Multi-Tenancy:** Seluruh 134 tabel *strictly tenant-owned* memiliki kolom `organizationId` non-null dan menegakkan composite tenant-safe FK `(parentId, organizationId) -> parent(id, organizationId)` untuk seluruh relasi wajib (`163` composite tenant FK di Prisma + `MATCH SIMPLE` companion SQL untuk relasi opsional).
- **Struktur Dokumen:** Agar setiap diagram Mermaid `erDiagram` terbaca jelas dan akurat, seluruh 154 entitas dipetakan ke dalam **7 diagram domain terintegrasi**.

---

## Diagram 1 — Platform Core, Identity, Auth, RBAC, Platform Admin & SaaS Entitlements (23 Models)

```mermaid
erDiagram
  COUNTRY_CONFIGURATION {
    uuid id PK
    string countryCode UK
    string defaultCurrencyCode
    string defaultTimezone
  }

  ORGANIZATION {
    uuid id PK
    string slug UK
    enum status
    enum businessType
    string countryCode
    string timezone
    string currencyCode
    timestamptz deletedAt
  }

  ORGANIZATION_LOCALIZATION {
    uuid id PK
    uuid organizationId UK
    string locale
    string timezone
    string taxRegistrationNo
    boolean blindStockOpname
  }

  BRANCH {
    uuid id PK
    uuid organizationId FK
    string code
    string name
    string timezone
    boolean isActive
    timestamptz deletedAt
  }

  DEPARTMENT {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    string code
    string name
  }

  USER {
    uuid id PK
    string email UK
    enum principalType
    boolean isActive
    timestamptz lockedUntil
  }

  USER_IDENTITY {
    uuid id PK
    uuid userId FK
    string provider
    string providerSubject
  }

  USER_SESSION {
    uuid id PK
    uuid userId FK
    uuid tokenFamilyId
    string refreshTokenHash UK
    timestamptz expiresAt
    timestamptz revokedAt
  }

  PASSWORD_RESET_TOKEN {
    uuid id PK
    uuid userId FK
    string tokenHash UK
    timestamptz expiresAt
  }

  MFA_FACTOR {
    uuid id PK
    uuid userId FK
    string factorType
    boolean isVerified
  }

  PLATFORM_ADMIN_ACCESS_GRANT {
    uuid id PK
    uuid operatorUserId FK
    uuid organizationId FK
    enum scope
    string reason
    timestamptz expiresAt
  }

  MEMBERSHIP {
    uuid id PK
    uuid organizationId FK
    uuid userId FK
    enum status
    enum branchScopeMode
  }

  MEMBERSHIP_BRANCH {
    uuid id PK
    uuid organizationId FK
    uuid membershipId FK
    uuid branchId FK
  }

  ROLE {
    uuid id PK
    uuid organizationId FK
    string code
    boolean isSystem
  }

  PERMISSION {
    uuid id PK
    string code UK
    string moduleCode
  }

  ROLE_PERMISSION {
    uuid id PK
    uuid organizationId FK
    uuid roleId FK
    uuid permissionId FK
  }

  MEMBERSHIP_ROLE {
    uuid id PK
    uuid organizationId FK
    uuid membershipId FK
    uuid roleId FK
    uuid branchId FK
  }

  PLAN {
    uuid id PK
    string code UK
    enum billingInterval
    decimal priceAmount
  }

  PLAN_ENTITLEMENT {
    uuid id PK
    uuid planId FK
    string featureCode
    enum entitlementType
    int limitValue
  }

  SUBSCRIPTION {
    uuid id PK
    uuid organizationId FK
    uuid planId FK
    enum status
    timestamptz currentPeriodEnd
    timestamptz graceEndsAt
  }

  SUBSCRIPTION_ITEM {
    uuid id PK
    uuid organizationId FK
    uuid subscriptionId FK
    string itemCode
    int quantity
  }

  ORGANIZATION_ENTITLEMENT {
    uuid id PK
    uuid organizationId FK
    string featureCode
    boolean isEnabled
    int limitValue
  }

  USAGE_RECORD {
    uuid id PK
    uuid organizationId FK
    string metricCode
    decimal quantity
    timestamptz periodStart
  }

  ORGANIZATION ||--o| ORGANIZATION_LOCALIZATION : configures
  ORGANIZATION ||--o{ BRANCH : has
  BRANCH ||--o{ DEPARTMENT : organizes
  ORGANIZATION ||--o{ MEMBERSHIP : has
  USER ||--o{ MEMBERSHIP : joins
  USER ||--o{ USER_IDENTITY : federated_via
  USER ||--o{ USER_SESSION : authenticates
  USER ||--o{ PASSWORD_RESET_TOKEN : resets_with
  USER ||--o{ MFA_FACTOR : secures_with
  USER ||--o{ PLATFORM_ADMIN_ACCESS_GRANT : granted_to
  ORGANIZATION ||--o{ PLATFORM_ADMIN_ACCESS_GRANT : scoped_for

  MEMBERSHIP ||--o{ MEMBERSHIP_BRANCH : granted_branches
  BRANCH ||--o{ MEMBERSHIP_BRANCH : permits
  ORGANIZATION ||--o{ ROLE : defines
  ROLE ||--o{ ROLE_PERMISSION : includes
  PERMISSION ||--o{ ROLE_PERMISSION : mapped_to
  MEMBERSHIP ||--o{ MEMBERSHIP_ROLE : assigned_roles
  ROLE ||--o{ MEMBERSHIP_ROLE : binds
  BRANCH |o--o{ MEMBERSHIP_ROLE : optional_branch_scope

  PLAN ||--o{ PLAN_ENTITLEMENT : defines
  PLAN ||--o{ SUBSCRIPTION : billed_as
  ORGANIZATION ||--o{ SUBSCRIPTION : holds
  SUBSCRIPTION ||--o{ SUBSCRIPTION_ITEM : adds
  ORGANIZATION ||--o{ ORGANIZATION_ENTITLEMENT : resolves
  ORGANIZATION ||--o{ USAGE_RECORD : meters
```

---

## Diagram 2 — Reliability, Private Object Storage, Audit & Governance (15 Models)

```mermaid
erDiagram
  ORGANIZATION {
    uuid id PK
  }

  BRANCH {
    uuid id PK
    uuid organizationId FK
  }

  ROLE {
    uuid id PK
    uuid organizationId FK
  }

  FILE_ASSET {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    string objectKey UK
    string ownerResourceType
    uuid ownerResourceId
    enum uploadStatus
    boolean isLockedByFinalizedRecord
    boolean isSharedWithCustomer
  }

  IDEMPOTENCY_RECORD {
    uuid id PK
    uuid organizationId FK
    string endpointKey
    string idempotencyKey
    string requestHash
    enum status
    timestamptz expiresAt
  }

  OUTBOX_EVENT {
    uuid id PK
    uuid organizationId FK
    string aggregateType
    uuid aggregateId
    string eventType
    enum status
    int attempts
  }

  DOCUMENT_SEQUENCE {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    string documentType
    string periodKey
    bigint lastNumber
  }

  AUDIT_LOG {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    enum actorType
    uuid actorUserId FK
    string action
    enum outcome
    string correlationId
    timestamptz createdAt
  }

  MEDICAL_ACCESS_LOG {
    uuid id PK
    uuid organizationId FK
    uuid actorUserId FK
    uuid petId FK
    string resourceType
    uuid resourceId
    uuid fileAssetId FK
    string accessAction
    timestamptz accessedAt
  }

  APPROVAL_WORKFLOW {
    uuid id PK
    uuid organizationId FK
    string code
    string targetType
  }

  APPROVAL_STEP {
    uuid id PK
    uuid organizationId FK
    uuid approvalWorkflowId FK
    int stepOrder
    uuid approverRoleId FK
    decimal minAmountThreshold
  }

  APPROVAL_REQUEST {
    uuid id PK
    uuid organizationId FK
    uuid approvalWorkflowId FK
    string targetType
    uuid targetId
    enum status
  }

  APPROVAL_ACTION {
    uuid id PK
    uuid organizationId FK
    uuid approvalRequestId FK
    int stepOrder
    string decision
    uuid actedByUserId FK
  }

  CLINICAL_PROTOCOL {
    uuid id PK
    uuid organizationId FK
    string code
    string category
  }

  CLINICAL_PROTOCOL_VERSION {
    uuid id PK
    uuid organizationId FK
    uuid clinicalProtocolId FK
    int versionNumber
    date effectiveFrom
  }

  CLINICAL_INCIDENT {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    enum severity
    enum status
  }

  CORRECTIVE_ACTION {
    uuid id PK
    uuid organizationId FK
    uuid clinicalIncidentId FK
    uuid ownerUserId FK
    date dueDate
  }

  DATA_RETENTION_POLICY {
    uuid id PK
    uuid organizationId FK
    string countryCode
    string recordCategory
    int retentionDays
  }

  ORGANIZATION ||--o{ FILE_ASSET : stores
  BRANCH |o--o{ FILE_ASSET : scopes
  FILE_ASSET |o--o{ MEDICAL_ACCESS_LOG : download_audited
  ORGANIZATION ||--o{ IDEMPOTENCY_RECORD : deduplicates
  ORGANIZATION ||--o{ OUTBOX_EVENT : emits
  ORGANIZATION ||--o{ DOCUMENT_SEQUENCE : numbers
  BRANCH |o--o{ DOCUMENT_SEQUENCE : branch_series
  ORGANIZATION |o--o{ AUDIT_LOG : records
  ORGANIZATION ||--o{ MEDICAL_ACCESS_LOG : audits_reads

  ORGANIZATION ||--o{ APPROVAL_WORKFLOW : configures
  APPROVAL_WORKFLOW ||--o{ APPROVAL_STEP : defines
  ROLE ||--o{ APPROVAL_STEP : approves
  APPROVAL_WORKFLOW ||--o{ APPROVAL_REQUEST : instantiates
  APPROVAL_REQUEST ||--o{ APPROVAL_ACTION : decided_by

  ORGANIZATION ||--o{ CLINICAL_PROTOCOL : maintains
  CLINICAL_PROTOCOL ||--o{ CLINICAL_PROTOCOL_VERSION : versioned_by
  ORGANIZATION ||--o{ CLINICAL_INCIDENT : tracks
  BRANCH ||--o{ CLINICAL_INCIDENT : occurs_at
  CLINICAL_INCIDENT ||--o{ CORRECTIVE_ACTION : mitigated_by
  ORGANIZATION |o--o{ DATA_RETENTION_POLICY : governed_by
```

---

## Diagram 3 — Customer, Patient & Scheduling / Queue (21 Models)

```mermaid
erDiagram
  SPECIES {
    uuid id PK
    string code UK
    string name
  }

  BREED {
    uuid id PK
    uuid speciesId FK
    string name
  }

  CUSTOMER {
    uuid id PK
    uuid organizationId FK
    uuid portalUserId FK
    string code
    string fullName
    boolean isPseudonymized
    timestamptz deletedAt
  }

  CUSTOMER_CONTACT {
    uuid id PK
    uuid organizationId FK
    uuid customerId FK
    string type
    string value
    boolean isPrimary
  }

  CUSTOMER_ADDRESS {
    uuid id PK
    uuid organizationId FK
    uuid customerId FK
    string line1
    string city
    string countryCode
  }

  CUSTOMER_CONSENT {
    uuid id PK
    uuid organizationId FK
    uuid customerId FK
    string consentType
    boolean isGranted
  }

  PET {
    uuid id PK
    uuid organizationId FK
    uuid speciesId FK
    uuid breedId FK
    string name
    enum gender
    string microchipNo
    timestamptz deceasedAt
  }

  PET_OWNER {
    uuid id PK
    uuid organizationId FK
    uuid petId FK
    uuid customerId FK
    string relationship
    boolean isPrimary
    timestamptz validFrom
    timestamptz validUntil
  }

  PET_IDENTIFICATION {
    uuid id PK
    uuid organizationId FK
    uuid petId FK
    string type
    string identifier
  }

  PET_ALLERGY {
    uuid id PK
    uuid organizationId FK
    uuid petId FK
    string allergenName
    enum severity
    enum provenance
  }

  PET_CONDITION {
    uuid id PK
    uuid organizationId FK
    uuid petId FK
    string name
    boolean isChronic
    enum provenance
  }

  PET_WEIGHT_RECORD {
    uuid id PK
    uuid organizationId FK
    uuid petId FK
    uuid encounterId FK
    decimal weightKg
    timestamptz measuredAt
  }

  PET_PHOTO {
    uuid id PK
    uuid organizationId FK
    uuid petId FK
    uuid fileAssetId FK
    boolean isPrimary
  }

  SERVICE {
    uuid id PK
    uuid organizationId FK
    string code
    int durationMinutes
    decimal defaultPrice
  }

  RESOURCE {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    enum type
    string code
    uuid staffUserId FK
  }

  RESOURCE_AVAILABILITY {
    uuid id PK
    uuid organizationId FK
    uuid resourceId FK
    int dayOfWeek
    date specificDate
    string startTime
    string endTime
  }

  APPOINTMENT {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    enum status
    timestamptz startsAt
    timestamptz endsAt
    enum depositStatus
    int version
  }

  APPOINTMENT_SERVICE {
    uuid id PK
    uuid organizationId FK
    uuid appointmentId FK
    uuid serviceId FK
    decimal quotedPrice
  }

  APPOINTMENT_RESOURCE {
    uuid id PK
    uuid organizationId FK
    uuid appointmentId FK
    uuid resourceId FK
    timestamptz startsAt
    timestamptz endsAt
    boolean isActive
  }

  BOOKING_CHANGE {
    uuid id PK
    uuid organizationId FK
    uuid appointmentId FK
    string changeType
    timestamptz changedAt
  }

  QUEUE_TICKET {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    uuid appointmentId FK
    date queueDate
    string ticketNumber
    enum status
  }

  SPECIES ||--o{ BREED : has
  SPECIES ||--o{ PET : classifies
  BREED |o--o{ PET : refines
  CUSTOMER ||--o{ CUSTOMER_CONTACT : has
  CUSTOMER ||--o{ CUSTOMER_ADDRESS : has
  CUSTOMER ||--o{ CUSTOMER_CONSENT : grants
  CUSTOMER ||--o{ PET_OWNER : owns_or_cares
  PET ||--o{ PET_OWNER : owned_by
  PET ||--o{ PET_IDENTIFICATION : identified_by
  PET ||--o{ PET_ALLERGY : has_allergy
  PET ||--o{ PET_CONDITION : has_condition
  PET ||--o{ PET_WEIGHT_RECORD : weighed_in
  PET ||--o{ PET_PHOTO : photographed_in

  RESOURCE ||--o{ RESOURCE_AVAILABILITY : scheduled_by
  PET ||--o{ APPOINTMENT : books
  APPOINTMENT ||--o{ APPOINTMENT_SERVICE : includes
  SERVICE ||--o{ APPOINTMENT_SERVICE : booked_in
  APPOINTMENT ||--o{ APPOINTMENT_RESOURCE : reserves
  RESOURCE ||--o{ APPOINTMENT_RESOURCE : allocated_to
  APPOINTMENT ||--o{ BOOKING_CHANGE : audited_by
  PET ||--o{ QUEUE_TICKET : queued_as
  APPOINTMENT |o--o{ QUEUE_TICKET : checks_in_as
```

---

## Diagram 4 — Veterinary Clinical Workflows & Immutability (16 Models)

```mermaid
erDiagram
  PET {
    uuid id PK
  }

  APPOINTMENT {
    uuid id PK
  }

  ADMISSION {
    uuid id PK
  }

  ENCOUNTER {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    uuid appointmentId FK
    uuid admissionId FK
    enum status
    uuid authorUserId FK
    uuid attendingUserId FK
    timestamptz finalizedAt
    uuid finalizedByUserId FK
    boolean attestationConfirmed
    int version
  }

  OBSERVATION_TYPE {
    uuid id PK
    uuid organizationId FK
    string code
    string defaultUnit
  }

  OBSERVATION {
    uuid id PK
    uuid organizationId FK
    uuid encounterId FK
    uuid observationTypeId FK
    string code
    decimal value
    string valueText
    enum provenance
  }

  DIAGNOSIS_CATALOG {
    uuid id PK
    uuid organizationId FK
    string codeSystem
    string code
    string displayName
  }

  ENCOUNTER_DIAGNOSIS {
    uuid id PK
    uuid organizationId FK
    uuid encounterId FK
    uuid diagnosisId FK
    enum certainty
    boolean isPrimary
  }

  TREATMENT_PLAN {
    uuid id PK
    uuid organizationId FK
    uuid encounterId FK
    enum status
    decimal estimatedTotal
  }

  TREATMENT_PLAN_ITEM {
    uuid id PK
    uuid organizationId FK
    uuid treatmentPlanId FK
    uuid procedureId FK
    decimal quantity
    decimal estimatedPrice
  }

  PROCEDURE_CATALOG {
    uuid id PK
    uuid organizationId FK
    string code
    decimal defaultPrice
  }

  PROCEDURE_EXECUTION {
    uuid id PK
    uuid organizationId FK
    uuid encounterId FK
    uuid procedureId FK
    timestamptz performedAt
  }

  CONSENT_TEMPLATE {
    uuid id PK
    uuid organizationId FK
    string code
    int version
  }

  CONSENT {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    uuid customerId FK
    uuid encounterId FK
    uuid surgeryId FK
    enum status
    uuid signedDocumentAssetId FK
  }

  CONSENT_SIGNATURE {
    uuid id PK
    uuid organizationId FK
    uuid consentId FK
    string signerRole
    string signatureHash
    timestamptz signedAt
  }

  MEDICAL_AMENDMENT {
    uuid id PK
    uuid organizationId FK
    uuid encounterId FK
    enum amendmentType
    string targetSection
    uuid targetRecordId
    string reason
    uuid authorUserId FK
  }

  VACCINATION_RECORD {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    uuid encounterId FK
    uuid productVariantId FK
    uuid productBatchId FK
    date nextDueDate
  }

  REFERRAL {
    uuid id PK
    uuid organizationId FK
    uuid encounterId FK
    string referredToName
    string status
  }

  DISCHARGE_SUMMARY {
    uuid id PK
    uuid organizationId FK
    uuid petId FK
    uuid encounterId FK
    uuid admissionId FK
    boolean isSharedWithCustomer
  }

  PET ||--o{ ENCOUNTER : receives
  APPOINTMENT |o--o{ ENCOUNTER : starts
  ADMISSION |o--o{ ENCOUNTER : inpatient_visit
  ENCOUNTER ||--o{ OBSERVATION : records
  OBSERVATION_TYPE |o--o{ OBSERVATION : types
  ENCOUNTER ||--o{ ENCOUNTER_DIAGNOSIS : diagnoses
  DIAGNOSIS_CATALOG ||--o{ ENCOUNTER_DIAGNOSIS : coded_as
  ENCOUNTER ||--o{ TREATMENT_PLAN : plans
  TREATMENT_PLAN ||--o{ TREATMENT_PLAN_ITEM : contains
  PROCEDURE_CATALOG |o--o{ TREATMENT_PLAN_ITEM : estimates
  ENCOUNTER ||--o{ PROCEDURE_EXECUTION : performs
  PROCEDURE_CATALOG |o--o{ PROCEDURE_EXECUTION : references
  ENCOUNTER ||--o{ MEDICAL_AMENDMENT : amended_by
  ENCOUNTER |o--o{ VACCINATION_RECORD : administers
  ENCOUNTER ||--o{ REFERRAL : refers
  ENCOUNTER |o--o{ DISCHARGE_SUMMARY : summarizes
  ADMISSION |o--o{ DISCHARGE_SUMMARY : discharges
  CONSENT_TEMPLATE |o--o{ CONSENT : instantiates
  ENCOUNTER |o--o{ CONSENT : authorizes
  CONSENT ||--o{ CONSENT_SIGNATURE : signed_by
```

---

## Diagram 5 — Inventory, Procurement & Pharmacy (29 Models)

```mermaid
erDiagram
  PRODUCT_CATEGORY {
    uuid id PK
    uuid organizationId FK
    uuid parentId FK
    string code
  }

  UNIT_OF_MEASURE {
    uuid id PK
    uuid organizationId FK
    string code
    boolean isFractional
  }

  PRODUCT {
    uuid id PK
    uuid organizationId FK
    uuid categoryId FK
    string sku
    enum kind
    boolean trackBatch
    boolean trackExpiry
  }

  PRODUCT_VARIANT {
    uuid id PK
    uuid organizationId FK
    uuid productId FK
    uuid unitOfMeasureId FK
    string sku
    string barcode
    string baseUnit
    decimal sellPrice
  }

  WAREHOUSE {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    string code
    string warehouseType
  }

  WAREHOUSE_LOCATION {
    uuid id PK
    uuid organizationId FK
    uuid warehouseId FK
    string code
  }

  PRODUCT_BATCH {
    uuid id PK
    uuid organizationId FK
    uuid productVariantId FK
    uuid warehouseId FK
    string batchNumber
    date expiresAt
    boolean isRecalled
  }

  STOCK_MOVEMENT {
    uuid id PK
    uuid organizationId FK
    uuid warehouseId FK
    uuid productVariantId FK
    uuid batchId FK
    enum movementType
    decimal quantityDelta
    string idempotencyKey
    timestamptz occurredAt
  }

  STOCK_BALANCE {
    uuid id PK
    uuid organizationId FK
    uuid warehouseId FK
    uuid productVariantId FK
    uuid batchId FK
    decimal quantityOnHand
    decimal quantityReserved
  }

  STOCK_COUNT {
    uuid id PK
    uuid organizationId FK
    uuid warehouseId FK
    string countNumber
    enum status
    boolean isBlindCount
    int version
  }

  STOCK_COUNT_LINE {
    uuid id PK
    uuid organizationId FK
    uuid stockCountId FK
    uuid productVariantId FK
    decimal systemQuantity
    decimal countedQuantity
  }

  STOCK_TRANSFER {
    uuid id PK
    uuid organizationId FK
    uuid sourceWarehouseId FK
    uuid destinationWarehouseId FK
    enum status
    int version
  }

  STOCK_TRANSFER_LINE {
    uuid id PK
    uuid organizationId FK
    uuid stockTransferId FK
    uuid productVariantId FK
    decimal quantityShipped
    decimal quantityReceived
  }

  SUPPLIER {
    uuid id PK
    uuid organizationId FK
    string code
    string name
  }

  PURCHASE_ORDER {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid supplierId FK
    string poNumber
    enum status
    decimal total
    int version
  }

  PURCHASE_ORDER_LINE {
    uuid id PK
    uuid organizationId FK
    uuid purchaseOrderId FK
    uuid productVariantId FK
    decimal quantityOrdered
    decimal quantityReceived
  }

  GOODS_RECEIPT {
    uuid id PK
    uuid organizationId FK
    uuid warehouseId FK
    uuid supplierId FK
    uuid purchaseOrderId FK
    enum status
  }

  GOODS_RECEIPT_LINE {
    uuid id PK
    uuid organizationId FK
    uuid goodsReceiptId FK
    uuid productVariantId FK
    uuid productBatchId FK
    decimal quantityReceived
  }

  SUPPLIER_RETURN {
    uuid id PK
    uuid organizationId FK
    uuid warehouseId FK
    uuid supplierId FK
    enum status
  }

  SUPPLIER_RETURN_LINE {
    uuid id PK
    uuid organizationId FK
    uuid supplierReturnId FK
    uuid productVariantId FK
    decimal quantity
  }

  DRUG_PROFILE {
    uuid id PK
    uuid organizationId FK
    uuid productId UK
    string genericName
    boolean isControlledSubstance
  }

  DRUG_INTERACTION_RULE {
    uuid id PK
    uuid organizationId FK
    uuid drugProfileAId FK
    uuid drugProfileBId FK
    enum severity
  }

  PRESCRIPTION {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    uuid encounterId FK
    enum status
    int version
  }

  PRESCRIPTION_ITEM {
    uuid id PK
    uuid organizationId FK
    uuid prescriptionId FK
    uuid productId FK
    uuid productVariantId FK
    uuid unitOfMeasureId FK
    decimal quantityPrescribed
    decimal quantityDispensed
  }

  DISPENSING {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid warehouseId FK
    uuid prescriptionId FK
    enum status
    int version
  }

  DISPENSING_ITEM {
    uuid id PK
    uuid organizationId FK
    uuid dispensingId FK
    uuid prescriptionItemId FK
    uuid productVariantId FK
    uuid productBatchId FK
    decimal quantity
  }

  MEDICATION_ADMINISTRATION {
    uuid id PK
    uuid organizationId FK
    uuid petId FK
    uuid admissionId FK
    uuid prescriptionItemId FK
    uuid productVariantId FK
    uuid sourceWarehouseId FK
    decimal doseQuantity
    enum route
  }

  CONTROLLED_MEDICINE_LOG {
    uuid id PK
    uuid organizationId FK
    uuid warehouseId FK
    uuid productVariantId FK
    decimal quantityDelta
    decimal balanceAfter
  }

  MEDICATION_RECALL {
    uuid id PK
    uuid organizationId FK
    uuid productVariantId FK
    uuid productBatchId FK
    string batchNumber
  }

  PRODUCT_CATEGORY |o--o{ PRODUCT : categorizes
  PRODUCT ||--o{ PRODUCT_VARIANT : variants
  UNIT_OF_MEASURE |o--o{ PRODUCT_VARIANT : measured_in
  WAREHOUSE ||--o{ WAREHOUSE_LOCATION : contains
  WAREHOUSE ||--o{ PRODUCT_BATCH : stocks
  PRODUCT_VARIANT ||--o{ PRODUCT_BATCH : batched_as
  WAREHOUSE ||--o{ STOCK_MOVEMENT : ledger
  PRODUCT_VARIANT ||--o{ STOCK_MOVEMENT : moved
  PRODUCT_BATCH |o--o{ STOCK_MOVEMENT : batch_ref
  WAREHOUSE ||--o{ STOCK_BALANCE : projects
  PRODUCT_VARIANT ||--o{ STOCK_BALANCE : balance_for
  PRODUCT_BATCH |o--o{ STOCK_BALANCE : batch_balance

  WAREHOUSE ||--o{ STOCK_COUNT : counted_in
  STOCK_COUNT ||--o{ STOCK_COUNT_LINE : lines
  WAREHOUSE ||--o{ STOCK_TRANSFER : ships_or_receives
  STOCK_TRANSFER ||--o{ STOCK_TRANSFER_LINE : lines

  SUPPLIER ||--o{ PURCHASE_ORDER : receives_po
  PURCHASE_ORDER ||--o{ PURCHASE_ORDER_LINE : orders
  PRODUCT_VARIANT ||--o{ PURCHASE_ORDER_LINE : item
  PURCHASE_ORDER |o--o{ GOODS_RECEIPT : fulfilled_by
  GOODS_RECEIPT ||--o{ GOODS_RECEIPT_LINE : receives
  SUPPLIER ||--o{ SUPPLIER_RETURN : returned_to
  SUPPLIER_RETURN ||--o{ SUPPLIER_RETURN_LINE : lines

  PRODUCT ||--o| DRUG_PROFILE : clinical_profile
  DRUG_PROFILE ||--o{ DRUG_INTERACTION_RULE : interacts
  PRESCRIPTION ||--o{ PRESCRIPTION_ITEM : orders
  PRODUCT ||--o{ PRESCRIPTION_ITEM : prescribed_product
  PRODUCT_VARIANT |o--o{ PRESCRIPTION_ITEM : optional_variant
  UNIT_OF_MEASURE |o--o{ PRESCRIPTION_ITEM : prescribed_unit
  PRESCRIPTION ||--o{ DISPENSING : fulfilled_by
  WAREHOUSE ||--o{ DISPENSING : dispensed_from
  DISPENSING ||--o{ DISPENSING_ITEM : items
  PRESCRIPTION_ITEM ||--o{ DISPENSING_ITEM : fulfills
  PRODUCT_VARIANT ||--o{ DISPENSING_ITEM : deducts_variant
  PRODUCT_BATCH |o--o{ DISPENSING_ITEM : uses_batch
  PRESCRIPTION_ITEM |o--o{ MEDICATION_ADMINISTRATION : administered_for
  PRODUCT_VARIANT ||--o{ MEDICATION_ADMINISTRATION : given_as
  PRODUCT_VARIANT ||--o{ CONTROLLED_MEDICINE_LOG : logged_in
  PRODUCT_VARIANT ||--o{ MEDICATION_RECALL : recalled_in
```

---

## Diagram 6 — Hospitalization, Emergency & Surgery / Anesthesia (21 Models)

```mermaid
erDiagram
  PET {
    uuid id PK
  }

  ENCOUNTER {
    uuid id PK
  }

  RESOURCE {
    uuid id PK
  }

  WARD {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    string code
    boolean isIsolation
  }

  ROOM {
    uuid id PK
    uuid organizationId FK
    uuid wardId FK
    string code
  }

  BED {
    uuid id PK
    uuid organizationId FK
    uuid roomId FK
    string code
    decimal dailyRate
  }

  ADMISSION {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    enum status
    enum acuityLevel
    timestamptz admittedAt
    timestamptz dischargedAt
    int version
  }

  BED_ASSIGNMENT {
    uuid id PK
    uuid organizationId FK
    uuid admissionId FK
    uuid bedId FK
    timestamptz assignedAt
    timestamptz releasedAt
  }

  PATIENT_MONITORING {
    uuid id PK
    uuid organizationId FK
    uuid admissionId FK
    string observationCode
    decimal numericValue
    timestamptz observedAt
  }

  NURSING_NOTE {
    uuid id PK
    uuid organizationId FK
    uuid admissionId FK
    uuid authorUserId FK
    timestamptz recordedAt
  }

  DOCTOR_ROUND {
    uuid id PK
    uuid organizationId FK
    uuid admissionId FK
    uuid authorUserId FK
    timestamptz roundedAt
  }

  HANDOVER {
    uuid id PK
    uuid organizationId FK
    uuid admissionId FK
    uuid fromUserId FK
    uuid toUserId FK
    timestamptz handedOverAt
  }

  FEEDING_SCHEDULE {
    uuid id PK
    uuid organizationId FK
    uuid admissionId FK
    string dietDescription
  }

  FLUID_THERAPY_RECORD {
    uuid id PK
    uuid organizationId FK
    uuid admissionId FK
    string fluidType
    decimal rateMlPerHour
  }

  EMERGENCY_CASE {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    uuid admissionId FK
    enum acuityLevel
  }

  TRIAGE_ASSESSMENT {
    uuid id PK
    uuid organizationId FK
    uuid emergencyCaseId FK
    enum acuityLevel
    timestamptz assessedAt
  }

  SURGERY {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    uuid encounterId FK
    uuid admissionId FK
    uuid operatingRoomId FK
    enum status
    int version
  }

  SURGERY_TEAM_MEMBER {
    uuid id PK
    uuid organizationId FK
    uuid surgeryId FK
    uuid userId FK
    string roleInSurgery
  }

  SURGERY_CHECKLIST {
    uuid id PK
    uuid organizationId FK
    uuid surgeryId FK
    string phase
    timestamptz completedAt
  }

  ANESTHESIA_RECORD {
    uuid id PK
    uuid organizationId FK
    uuid surgeryId FK
    uuid clinicianUserId FK
    timestamptz finalizedAt
  }

  ANESTHESIA_OBSERVATION {
    uuid id PK
    uuid organizationId FK
    uuid anesthesiaRecordId FK
    string metricCode
    decimal numericValue
    timestamptz observedAt
  }

  SURGICAL_NOTE {
    uuid id PK
    uuid organizationId FK
    uuid surgeryId FK
    uuid authorUserId FK
    timestamptz finalizedAt
  }

  RECOVERY_RECORD {
    uuid id PK
    uuid organizationId FK
    uuid surgeryId FK
    timestamptz recordedAt
  }

  SURGERY_MATERIAL_USAGE {
    uuid id PK
    uuid organizationId FK
    uuid surgeryId FK
    uuid warehouseId FK
    uuid productVariantId FK
    decimal quantity
  }

  WARD ||--o{ ROOM : contains
  ROOM ||--o{ BED : contains
  PET ||--o{ ADMISSION : admitted_in
  ADMISSION ||--o{ BED_ASSIGNMENT : occupies
  BED ||--o{ BED_ASSIGNMENT : assigned_to
  ADMISSION ||--o{ PATIENT_MONITORING : monitored
  ADMISSION ||--o{ NURSING_NOTE : nursed
  ADMISSION ||--o{ DOCTOR_ROUND : rounded
  ADMISSION ||--o{ HANDOVER : handed_over
  ADMISSION ||--o{ FEEDING_SCHEDULE : fed_via
  ADMISSION ||--o{ FLUID_THERAPY_RECORD : infused_via
  PET ||--o{ EMERGENCY_CASE : arrives_as
  ADMISSION |o--o{ EMERGENCY_CASE : escalates_to
  EMERGENCY_CASE ||--o{ TRIAGE_ASSESSMENT : triaged_by

  PET ||--o{ SURGERY : undergoes
  ENCOUNTER |o--o{ SURGERY : ordered_from
  ADMISSION |o--o{ SURGERY : inpatient_surgery
  RESOURCE |o--o{ SURGERY : performed_in_or
  SURGERY ||--o{ SURGERY_TEAM_MEMBER : staffed_by
  SURGERY ||--o{ SURGERY_CHECKLIST : verified_by
  SURGERY ||--o{ ANESTHESIA_RECORD : anesthetized_in
  ANESTHESIA_RECORD ||--o{ ANESTHESIA_OBSERVATION : monitored_by
  SURGERY ||--o{ SURGICAL_NOTE : documented_in
  SURGERY ||--o{ RECOVERY_RECORD : recovered_in
  SURGERY ||--o{ SURGERY_MATERIAL_USAGE : consumes
```

---

## Diagram 7 — Retail/POS, Financial Sub-Ledger, Grooming/Boarding, Notification & Integration (29 Models)

```mermaid
erDiagram
  CURRENCY {
    string code PK
    string symbol
    int decimalPlaces
  }

  EXCHANGE_RATE {
    uuid id PK
    uuid organizationId FK
    string baseCurrency
    string quoteCurrency
    decimal rate
    timestamptz effectiveAt
  }

  TAX_RATE {
    uuid id PK
    uuid organizationId FK
    string code
    decimal ratePercent
    boolean isInclusive
    date effectiveFrom
  }

  CASH_SESSION {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    date businessDate
    enum status
    decimal openingBalance
    decimal varianceAmount
    int version
  }

  CASH_MOVEMENT {
    uuid id PK
    uuid organizationId FK
    uuid cashSessionId FK
    enum movementType
    decimal amountDelta
  }

  SALE {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid cashSessionId FK
    uuid invoiceId FK
    enum status
    decimal grandTotal
    int version
  }

  SALE_LINE {
    uuid id PK
    uuid organizationId FK
    uuid saleId FK
    uuid productVariantId FK
    decimal quantity
    decimal lineTotal
  }

  INVOICE {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid customerId FK
    string invoiceNumber
    decimal grandTotal
    decimal amountPaid
    decimal amountCredited
    enum status
    int version
  }

  INVOICE_LINE {
    uuid id PK
    uuid organizationId FK
    uuid invoiceId FK
    uuid taxRateId FK
    decimal lineTotal
    string sourceType
    uuid sourceId
    boolean isActiveClaim
  }

  PAYMENT {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid cashSessionId FK
    enum paymentMethod
    string provider
    string providerRef
    decimal amount
    enum status
  }

  PAYMENT_ALLOCATION {
    uuid id PK
    uuid organizationId FK
    uuid paymentId FK
    uuid invoiceId FK
    decimal amount
  }

  CREDIT_NOTE {
    uuid id PK
    uuid organizationId FK
    uuid invoiceId FK
    string creditNoteNumber
    decimal grandTotal
    enum status
  }

  CREDIT_NOTE_LINE {
    uuid id PK
    uuid organizationId FK
    uuid creditNoteId FK
    decimal lineTotal
  }

  REFUND {
    uuid id PK
    uuid organizationId FK
    uuid paymentId FK
    uuid creditNoteId FK
    decimal amount
    enum status
  }

  EXPENSE {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    decimal amount
    date incurredDate
  }

  PAYMENT_WEBHOOK_EVENT {
    uuid id PK
    uuid organizationId FK
    string provider
    string providerEventId
    boolean signatureValid
    enum status
  }

  GROOMING_BOOKING {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    uuid serviceId FK
    enum status
    int version
  }

  GROOMING_CHECKLIST {
    uuid id PK
    uuid organizationId FK
    uuid groomingBookingId FK
    string phase
  }

  BOARDING_FACILITY_ROOM {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    string code
    decimal dailyRate
  }

  BOARDING_RESERVATION {
    uuid id PK
    uuid organizationId FK
    uuid branchId FK
    uuid petId FK
    enum status
    int version
  }

  BOARDING_STAY {
    uuid id PK
    uuid organizationId FK
    uuid reservationId FK
    uuid boardingFacilityRoomId FK
    timestamptz checkedInAt
    timestamptz checkedOutAt
  }

  BOARDING_DAILY_LOG {
    uuid id PK
    uuid organizationId FK
    uuid boardingStayId FK
    date logDate
    boolean isSharedWithCustomer
  }

  NOTIFICATION_TEMPLATE {
    uuid id PK
    uuid organizationId FK
    string code
    enum channel
  }

  NOTIFICATION_PREFERENCE {
    uuid id PK
    uuid organizationId FK
    uuid userId FK
    uuid customerId FK
    enum channel
  }

  NOTIFICATION_DELIVERY {
    uuid id PK
    uuid organizationId FK
    uuid templateId FK
    enum channel
    enum status
  }

  INTEGRATION_CREDENTIAL {
    uuid id PK
    uuid organizationId FK
    string provider
    string keyVersion
  }

  WEBHOOK_ENDPOINT {
    uuid id PK
    uuid organizationId FK
    string url
    boolean isActive
  }

  WEBHOOK_DELIVERY {
    uuid id PK
    uuid organizationId FK
    uuid webhookEndpointId FK
    string eventType
    enum status
  }

  EXTERNAL_REFERENCE {
    uuid id PK
    uuid organizationId FK
    string provider
    string entityType
    uuid entityId
    string externalId
  }

  CASH_SESSION ||--o{ CASH_MOVEMENT : records
  CASH_SESSION |o--o{ SALE : settles
  CASH_SESSION |o--o{ PAYMENT : collects
  INVOICE |o--o{ SALE : billed_via
  SALE ||--o{ SALE_LINE : contains
  INVOICE ||--o{ INVOICE_LINE : lines
  TAX_RATE |o--o{ INVOICE_LINE : taxes
  INVOICE ||--o{ PAYMENT_ALLOCATION : settled_by
  PAYMENT ||--o{ PAYMENT_ALLOCATION : allocated_to
  INVOICE ||--o{ CREDIT_NOTE : reversed_by
  CREDIT_NOTE ||--o{ CREDIT_NOTE_LINE : lines
  PAYMENT ||--o{ REFUND : refunded_by
  CREDIT_NOTE |o--o{ REFUND : triggers

  GROOMING_BOOKING ||--o{ GROOMING_CHECKLIST : verified_by
  BOARDING_RESERVATION ||--o{ BOARDING_STAY : checks_into
  BOARDING_FACILITY_ROOM ||--o{ BOARDING_STAY : houses
  BOARDING_STAY ||--o{ BOARDING_DAILY_LOG : logged_in

  NOTIFICATION_TEMPLATE |o--o{ NOTIFICATION_DELIVERY : renders
  WEBHOOK_ENDPOINT ||--o{ WEBHOOK_DELIVERY : delivers
```
