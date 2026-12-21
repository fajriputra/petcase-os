/* eslint-disable */
// AUTO-GENERATED FILE — DO NOT EDIT MANUALLY.
// Regenerate with: pnpm openapi:generate
// Source: docs/api/OPENAPI.yaml (sha256: 0d134ed9f746d1c0b9e8d4dba771cf32fcecc2b867e8bc6288d11de6e7d41f90)

export const OPENAPI_METADATA = {
  openapi: '3.1.0',
  title: 'PetCare OS REST API',
  version: '1.0.0',
  source_sha256: '0d134ed9f746d1c0b9e8d4dba771cf32fcecc2b867e8bc6288d11de6e7d41f90',
  path_count: 245,
  operation_count: 306,
  schema_count: 127,
} as const;

export type OpenApiHttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface OpenApiOperationMeta {
  readonly operation_id: string | null;
  readonly summary: string | null;
  readonly tags: readonly string[];
  readonly scope: string | null;
  readonly permission: string | null;
  readonly entitlement: string | null;
}

export const OPENAPI_SCHEMA_NAMES = [
  'Uuid',
  'IsoTimestamp',
  'IsoDate',
  'MoneyDecimalString',
  'QuantityDecimalString',
  'WeightDecimalString',
  'RateDecimalString',
  'ResponseMeta',
  'ErrorEnvelope',
  'GenericDataResponse',
  'GenericListResponse',
  'BusinessType',
  'MembershipStatus',
  'BranchScopeMode',
  'PlatformAccessScope',
  'PetGender',
  'DataProvenance',
  'SeverityLevel',
  'AppointmentStatus',
  'EncounterStatus',
  'AmendmentType',
  'PrescriptionStatus',
  'DispensingStatus',
  'AdministrationRoute',
  'StockMovementType',
  'PurchaseOrderStatus',
  'AdmissionStatus',
  'AcuityLevel',
  'SurgeryStatus',
  'InvoiceStatus',
  'PaymentMethod',
  'PaymentStatus',
  'GroomingStatus',
  'BoardingReservationStatus',
  'NotificationChannel',
  'RegisterRequest',
  'LoginRequest',
  'CreateOrganizationRequest',
  'AssignMembershipRolesRequest',
  'PlatformAccessGrantRequest',
  'CreateFileUploadUrlRequest',
  'CreateCustomerRequest',
  'CreatePetRequest',
  'CreatePetAllergyRequest',
  'CreateAppointmentRequest',
  'CreateEncounterRequest',
  'UpdateEncounterDraftRequest',
  'FinalizeEncounterRequest',
  'VoidEncounterRequest',
  'CreateMedicalAmendmentRequest',
  'CreatePrescriptionRequest',
  'CreateDispensingRequest',
  'ConfirmVersionedActionRequest',
  'CreateMedicationAdministrationRequest',
  'StockAdjustmentRequest',
  'CreateInvoiceRequest',
  'RecordPaymentRequest',
  'CreateRefundRequest',
  'CreateAdmissionRequest',
  'CreateSurgeryRequest',
  'CreateWebhookEndpointRequest',
  'TreatmentPlanStatus',
  'StockTransferStatus',
  'SupplierReturnStatus',
  'CashMovementType',
  'ApprovalStatus',
  'IncidentStatus',
  'CreatePetIdentificationRequest',
  'CreatePetPhotoRequest',
  'UpdatePetOwnerRequest',
  'UpdatePetAllergyRequest',
  'UpdatePetConditionRequest',
  'UpdateTreatmentPlanRequest',
  'CreateDrugInteractionRequest',
  'CreateProductVariantRequest',
  'CreateWarehouseLocationRequest',
  'UpdateStockCountLinesRequest',
  'CreateSupplierReturnRequest',
  'CreateRoomRequest',
  'CreateBedRequest',
  'UpdateAdmissionStatusRequest',
  'CreateNursingNoteRequest',
  'CreateDoctorRoundRequest',
  'CreateFeedingScheduleRequest',
  'CreateFluidTherapyRequest',
  'CreateTriageAssessmentRequest',
  'ReplaceSurgeryTeamRequest',
  'CreateAnesthesiaRecordRequest',
  'CreateAnesthesiaObservationRequest',
  'CreateSurgicalNoteRequest',
  'CreateRecoveryRecordRequest',
  'CreateCashMovementRequest',
  'UpdateGroomingStatusRequest',
  'CreateGroomingChecklistRequest',
  'CreateApprovalWorkflowRequest',
  'CreateClinicalProtocolRequest',
  'CreateClinicalProtocolVersionRequest',
  'CreateCorrectiveActionRequest',
  'GenericPatchPayload',
  'CreatePetWeightRequest',
  'CreateTaxRateRequest',
  'UpdateMembershipBranchesRequest',
  'UpdateNotificationPreferencesRequest',
  'DispensingSummary',
  'PaymentSummary',
  'SupplierReturnSummary',
  'DischargeAdmissionRequest',
  'RefundStatus',
  'RefundSummary',
  'QrisMode',
  'WhatsappAdapterType',
  'ChannelConnectionStatus',
  'DiscountType',
  'LoyaltyPointEntryType',
  'UpsertBranchOperatingHoursRequest',
  'CreateBranchHolidayRequest',
  'SetBranchStaticQrisRequest',
  'VerifyManualPaymentRequest',
  'CreateIntegrationCredentialRequest',
  'CreateWhatsappChannelRequest',
  'TestWhatsappChannelRequest',
  'WhatsappChannelSummary',
  'CreateNotificationTemplateRequest',
  'CreatePromoVoucherRequest',
  'ValidatePromoVoucherRequest',
  'UpsertLoyaltyProgramRequest',
  'AdjustLoyaltyPointsRequest',
] as const;

export type OpenApiSchemaName = (typeof OPENAPI_SCHEMA_NAMES)[number];

export interface OpenApiSchemas {
  'Uuid': string;
  'IsoTimestamp': string;
  'IsoDate': string;
  'MoneyDecimalString': string;
  'QuantityDecimalString': string;
  'WeightDecimalString': string;
  'RateDecimalString': string;
  'ResponseMeta': {
    'request_id': OpenApiSchemas['Uuid'];
    'next_cursor'?: string | null;
    'has_more'?: boolean;
  };
  'ErrorEnvelope': {
    'error': Record<string, unknown>;
  };
  'GenericDataResponse': {
    'data': Record<string, unknown>;
    'meta': OpenApiSchemas['ResponseMeta'];
  };
  'GenericListResponse': {
    'data': unknown[];
    'meta': OpenApiSchemas['ResponseMeta'];
  };
  'BusinessType': 'PETSHOP' | 'VETERINARY_PRACTICE' | 'VETERINARY_CLINIC' | 'ANIMAL_HOSPITAL' | 'MIXED';
  'MembershipStatus': 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  'BranchScopeMode': 'EXPLICIT' | 'ALL_BRANCHES';
  'PlatformAccessScope': 'METADATA_ONLY' | 'CLINICAL_EMERGENCY_APPROVED';
  'PetGender': 'MALE' | 'FEMALE' | 'UNKNOWN';
  'DataProvenance': 'CLINICIAN_VERIFIED' | 'OWNER_REPORTED' | 'IMPORTED';
  'SeverityLevel': 'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL';
  'AppointmentStatus': 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  'EncounterStatus': 'DRAFT' | 'IN_PROGRESS' | 'PENDING_REVIEW' | 'FINALIZED' | 'AMENDED' | 'VOIDED';
  'AmendmentType': 'ADDENDUM' | 'CORRECTION' | 'ENTERED_IN_ERROR';
  'PrescriptionStatus': 'DRAFT' | 'PENDING_REVIEW' | 'AUTHORIZED' | 'PARTIALLY_DISPENSED' | 'DISPENSED' | 'CANCELLED';
  'DispensingStatus': 'DRAFT' | 'CONFIRMED' | 'CANCELLED';
  'AdministrationRoute': 'ORAL' | 'IV' | 'IM' | 'SC' | 'TOPICAL' | 'INHALATION' | 'OPHTHALMIC' | 'OTIC' | 'OTHER';
  'StockMovementType': 'OPENING' | 'PURCHASE_RECEIPT' | 'SALE' | 'DISPENSING' | 'CONSUMPTION' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'ADJUSTMENT' | 'RETURN' | 'WASTAGE';
  'PurchaseOrderStatus': 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'SENT_TO_SUPPLIER' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CLOSED' | 'CANCELLED';
  'AdmissionStatus': 'ADMITTED' | 'IN_TREATMENT' | 'RECOVERING' | 'READY_FOR_DISCHARGE' | 'DISCHARGED' | 'TRANSFERRED' | 'DECEASED';
  'AcuityLevel': 'STABLE' | 'GUARDED' | 'SERIOUS' | 'CRITICAL';
  'SurgeryStatus': 'REQUESTED' | 'SCHEDULED' | 'PREPARATION' | 'IN_PROGRESS' | 'RECOVERY' | 'COMPLETED' | 'CANCELLED';
  'InvoiceStatus': 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'VOIDED' | 'REFUNDED';
  'PaymentMethod': 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'QRIS' | 'EWALLET' | 'VIRTUAL_ACCOUNT' | 'INSURANCE' | 'OTHER';
  'PaymentStatus': 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'REFUNDED';
  'GroomingStatus': 'BOOKED' | 'CHECKED_IN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  'BoardingReservationStatus': 'BOOKED' | 'CONFIRMED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED' | 'NO_SHOW';
  'NotificationChannel': 'IN_APP' | 'EMAIL' | 'WHATSAPP' | 'SMS' | 'PUSH';
  'RegisterRequest': {
    'email': string;
    'password': string;
    'full_name': string;
    'phone'?: string;
  };
  'LoginRequest': {
    'email': string;
    'password': string;
    'transport'?: string;
  };
  'CreateOrganizationRequest': {
    'name': string;
    'slug': string;
    'business_type': OpenApiSchemas['BusinessType'];
    'country_code'?: string;
    'locale'?: string;
    'timezone'?: string;
    'currency_code'?: string;
    'default_branch_name'?: string;
  };
  'AssignMembershipRolesRequest': {
    'assignments': unknown[];
  };
  'PlatformAccessGrantRequest': {
    'organization_id': OpenApiSchemas['Uuid'];
    'scope'?: OpenApiSchemas['PlatformAccessScope'];
    'reason': string;
    'ticket_ref'?: string;
    'expires_at': OpenApiSchemas['IsoTimestamp'];
  };
  'CreateFileUploadUrlRequest': {
    'owner_resource_type': string;
    'owner_resource_id': OpenApiSchemas['Uuid'];
    'original_file_name': string;
    'declared_mime_type': string;
    'size_bytes': number;
    'is_shared_with_customer'?: boolean;
  };
  'CreateCustomerRequest': {
    'full_name': string;
    'email'?: string;
    'phone'?: string;
    'notes'?: string;
  };
  'CreatePetRequest': {
    'species_id': OpenApiSchemas['Uuid'];
    'breed_id'?: OpenApiSchemas['Uuid'];
    'name': string;
    'gender'?: OpenApiSchemas['PetGender'];
    'is_neutered'?: boolean;
    'birth_date'?: OpenApiSchemas['IsoDate'];
    'microchip_no'?: string;
    'color'?: string;
    'primary_owner_customer_id': OpenApiSchemas['Uuid'];
  };
  'CreatePetAllergyRequest': {
    'allergen_name': string;
    'allergen_category'?: string;
    'reaction'?: string;
    'severity'?: OpenApiSchemas['SeverityLevel'];
    'provenance': OpenApiSchemas['DataProvenance'];
    'notes'?: string;
  };
  'CreateAppointmentRequest': {
    'pet_id': OpenApiSchemas['Uuid'];
    'service_ids': unknown[];
    'resource_ids': unknown[];
    'starts_at': OpenApiSchemas['IsoTimestamp'];
    'ends_at': OpenApiSchemas['IsoTimestamp'];
    'reason'?: string;
    'notes'?: string;
  };
  'CreateEncounterRequest': {
    'pet_id': OpenApiSchemas['Uuid'];
    'appointment_id'?: OpenApiSchemas['Uuid'];
    'admission_id'?: OpenApiSchemas['Uuid'];
    'attending_user_id'?: OpenApiSchemas['Uuid'];
    'chief_complaint'?: string;
  };
  'UpdateEncounterDraftRequest': {
    'version': number;
    'chief_complaint'?: string;
    'subjective'?: string;
    'objective'?: string;
    'assessment'?: string;
    'plan'?: string;
    'attending_user_id'?: OpenApiSchemas['Uuid'];
  };
  'FinalizeEncounterRequest': {
    'version': number;
    'attestation': boolean;
    'finalization_note'?: string;
  };
  'VoidEncounterRequest': {
    'version': number;
    'void_reason': string;
  };
  'CreateMedicalAmendmentRequest': {
    'amendment_type': OpenApiSchemas['AmendmentType'];
    'target_section'?: string;
    'target_record_id'?: OpenApiSchemas['Uuid'];
    'amended_content': string;
    'reason': string;
  };
  'CreatePrescriptionRequest': {
    'encounter_id': OpenApiSchemas['Uuid'];
    'expires_at'?: OpenApiSchemas['IsoTimestamp'];
    'notes'?: string;
    'items': unknown[];
  };
  'CreateDispensingRequest': {
    'warehouse_id': OpenApiSchemas['Uuid'];
    'items': unknown[];
  };
  'ConfirmVersionedActionRequest': {
    'version': number;
    'notes'?: string;
  };
  'CreateMedicationAdministrationRequest': {
    'pet_id': OpenApiSchemas['Uuid'];
    'admission_id'?: OpenApiSchemas['Uuid'];
    'prescription_id'?: OpenApiSchemas['Uuid'];
    'prescription_item_id'?: OpenApiSchemas['Uuid'];
    'product_variant_id': OpenApiSchemas['Uuid'];
    'product_batch_id'?: OpenApiSchemas['Uuid'];
    'source_warehouse_id'?: OpenApiSchemas['Uuid'];
    'dose_quantity': OpenApiSchemas['QuantityDecimalString'];
    'dose_unit': string;
    'route': OpenApiSchemas['AdministrationRoute'];
    'administered_at'?: OpenApiSchemas['IsoTimestamp'];
    'notes'?: string;
  };
  'StockAdjustmentRequest': {
    'warehouse_id': OpenApiSchemas['Uuid'];
    'product_variant_id': OpenApiSchemas['Uuid'];
    'batch_id'?: OpenApiSchemas['Uuid'];
    'movement_type': string;
    'quantity_delta': OpenApiSchemas['QuantityDecimalString'];
    'unit_cost'?: OpenApiSchemas['MoneyDecimalString'];
    'reason': string;
  };
  'CreateInvoiceRequest': {
    'customer_id'?: OpenApiSchemas['Uuid'];
    'currency_code'?: string;
    'due_at'?: OpenApiSchemas['IsoTimestamp'];
    'lines': unknown[];
  };
  'RecordPaymentRequest': {
    'cash_session_id'?: OpenApiSchemas['Uuid'];
    'payment_method': OpenApiSchemas['PaymentMethod'];
    'provider'?: string;
    'provider_ref'?: string;
    'currency_code'?: string;
    'amount': OpenApiSchemas['MoneyDecimalString'];
    'allocations': unknown[];
    'qris_mode'?: unknown;
    'proof_file_asset_id'?: unknown;
  };
  'CreateRefundRequest': {
    'credit_note_id'?: OpenApiSchemas['Uuid'];
    'amount': OpenApiSchemas['MoneyDecimalString'];
    'reason': string;
    'cash_session_id'?: unknown;
  };
  'CreateAdmissionRequest': {
    'pet_id': OpenApiSchemas['Uuid'];
    'attending_user_id'?: OpenApiSchemas['Uuid'];
    'acuity_level'?: OpenApiSchemas['AcuityLevel'];
    'bed_id'?: OpenApiSchemas['Uuid'];
    'reason'?: string;
  };
  'CreateSurgeryRequest': {
    'pet_id': OpenApiSchemas['Uuid'];
    'encounter_id'?: OpenApiSchemas['Uuid'];
    'admission_id'?: OpenApiSchemas['Uuid'];
    'operating_room_id'?: OpenApiSchemas['Uuid'];
    'procedure_name': string;
    'scheduled_at'?: OpenApiSchemas['IsoTimestamp'];
    'notes'?: string;
  };
  'CreateWebhookEndpointRequest': {
    'url': string;
    'subscribed_events': unknown[];
  };
  'TreatmentPlanStatus': 'DRAFT' | 'PROPOSED' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  'StockTransferStatus': 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'SHIPPED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CLOSED' | 'CANCELLED';
  'SupplierReturnStatus': 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'SHIPPED' | 'COMPLETED' | 'CANCELLED';
  'CashMovementType': 'OPENING_FLOAT' | 'CASH_IN' | 'CASH_OUT' | 'SALE_PAYMENT' | 'REFUND_PAYOUT' | 'VARIANCE_ADJUSTMENT';
  'ApprovalStatus': 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  'IncidentStatus': 'REPORTED' | 'UNDER_INVESTIGATION' | 'ACTION_REQUIRED' | 'RESOLVED' | 'CLOSED';
  'CreatePetIdentificationRequest': {
    'type': string;
    'identifier': string;
    'issued_by'?: string | null;
    'issued_at'?: unknown;
  };
  'CreatePetPhotoRequest': {
    'file_asset_id': OpenApiSchemas['Uuid'];
    'is_primary'?: boolean;
    'caption'?: string | null;
  };
  'UpdatePetOwnerRequest': {
    'relationship'?: string;
    'is_primary'?: boolean;
    'valid_until'?: unknown;
    'transfer_reason'?: string | null;
  };
  'UpdatePetAllergyRequest': {
    'reaction'?: string | null;
    'severity'?: OpenApiSchemas['SeverityLevel'];
    'provenance'?: OpenApiSchemas['DataProvenance'];
    'is_active'?: boolean;
    'notes'?: string | null;
  };
  'UpdatePetConditionRequest': {
    'status'?: string;
    'is_chronic'?: boolean;
    'resolved_date'?: unknown;
    'provenance'?: OpenApiSchemas['DataProvenance'];
    'notes'?: string | null;
  };
  'UpdateTreatmentPlanRequest': {
    'title'?: string;
    'status'?: OpenApiSchemas['TreatmentPlanStatus'];
    'notes'?: string | null;
  };
  'CreateDrugInteractionRequest': {
    'drug_profile_a_id': OpenApiSchemas['Uuid'];
    'drug_profile_b_id': OpenApiSchemas['Uuid'];
    'severity': OpenApiSchemas['SeverityLevel'];
    'clinical_guidance': string;
    'requires_override'?: boolean;
  };
  'CreateProductVariantRequest': {
    'unit_of_measure_id'?: unknown;
    'sku': string;
    'barcode'?: string | null;
    'name': string;
    'base_unit': string;
    'sell_price': OpenApiSchemas['MoneyDecimalString'];
    'currency_code': string;
    'tax_rate_id'?: unknown;
    'reorder_level'?: unknown;
  };
  'CreateWarehouseLocationRequest': {
    'code': string;
    'name': string;
  };
  'UpdateStockCountLinesRequest': {
    'version': number;
    'lines': unknown[];
  };
  'CreateSupplierReturnRequest': {
    'warehouse_id': OpenApiSchemas['Uuid'];
    'supplier_id': OpenApiSchemas['Uuid'];
    'purchase_order_id'?: unknown;
    'reason': string;
    'lines': unknown[];
  };
  'CreateRoomRequest': {
    'code': string;
    'name': string;
  };
  'CreateBedRequest': {
    'code': string;
    'daily_rate'?: unknown;
  };
  'UpdateAdmissionStatusRequest': {
    'version': number;
    'status': OpenApiSchemas['AdmissionStatus'];
    'notes'?: string | null;
  };
  'CreateNursingNoteRequest': {
    'content': string;
    'recorded_at'?: OpenApiSchemas['IsoTimestamp'];
  };
  'CreateDoctorRoundRequest': {
    'assessment': string;
    'plan_update'?: string | null;
    'rounded_at'?: OpenApiSchemas['IsoTimestamp'];
  };
  'CreateFeedingScheduleRequest': {
    'diet_description': string;
    'amount_notes'?: string | null;
    'frequency_notes': string;
  };
  'CreateFluidTherapyRequest': {
    'fluid_type': string;
    'rate_ml_per_hour'?: unknown;
    'volume_ml'?: unknown;
    'started_at': OpenApiSchemas['IsoTimestamp'];
    'ended_at'?: unknown;
    'notes'?: string | null;
  };
  'CreateTriageAssessmentRequest': {
    'acuity_level': OpenApiSchemas['AcuityLevel'];
    'vitals_summary'?: Record<string, unknown> | null;
    'notes'?: string | null;
  };
  'ReplaceSurgeryTeamRequest': {
    'members': unknown[];
  };
  'CreateAnesthesiaRecordRequest': {
    'protocol_summary': string;
    'induction_at'?: unknown;
    'extubation_at'?: unknown;
    'complications'?: string | null;
  };
  'CreateAnesthesiaObservationRequest': {
    'metric_code': string;
    'numeric_value'?: unknown;
    'text_value'?: string | null;
    'unit'?: string | null;
    'observed_at': OpenApiSchemas['IsoTimestamp'];
  };
  'CreateSurgicalNoteRequest': {
    'findings': string;
    'procedure_steps': string;
    'closure_notes'?: string | null;
  };
  'CreateRecoveryRecordRequest': {
    'status_summary': string;
    'pain_score_notes'?: string | null;
    'recorded_at'?: OpenApiSchemas['IsoTimestamp'];
  };
  'CreateCashMovementRequest': {
    'movement_type': OpenApiSchemas['CashMovementType'];
    'amount_delta': OpenApiSchemas['MoneyDecimalString'];
    'notes'?: string | null;
  };
  'UpdateGroomingStatusRequest': {
    'version': number;
    'status': OpenApiSchemas['GroomingStatus'];
    'completion_notes'?: string | null;
  };
  'CreateGroomingChecklistRequest': {
    'phase': string;
    'items_json': Record<string, unknown>;
    'notes'?: string | null;
  };
  'CreateApprovalWorkflowRequest': {
    'code': string;
    'name': string;
    'target_type': string;
    'is_active'?: boolean;
  };
  'CreateClinicalProtocolRequest': {
    'code': string;
    'title': string;
    'category': string;
  };
  'CreateClinicalProtocolVersionRequest': {
    'content_json': Record<string, unknown>;
    'effective_from': OpenApiSchemas['IsoTimestamp'];
  };
  'CreateCorrectiveActionRequest': {
    'action_plan': string;
    'owner_user_id': OpenApiSchemas['Uuid'];
    'due_date'?: unknown;
  };
  'GenericPatchPayload': Record<string, unknown>;
  'CreatePetWeightRequest': {
    'weight_kg': OpenApiSchemas['WeightDecimalString'];
    'recorded_at'?: OpenApiSchemas['IsoTimestamp'];
    'notes'?: string | null;
  };
  'CreateTaxRateRequest': {
    'code': string;
    'name': string;
    'rate_percent': OpenApiSchemas['RateDecimalString'];
    'is_inclusive'?: boolean;
    'effective_from': OpenApiSchemas['IsoTimestamp'];
    'effective_until'?: unknown;
  };
  'UpdateMembershipBranchesRequest': {
    'branch_scope_mode': OpenApiSchemas['BranchScopeMode'];
    'branch_ids': unknown[];
  };
  'UpdateNotificationPreferencesRequest': {
    'preferences': unknown[];
  };
  'DispensingSummary': {
    'id': OpenApiSchemas['Uuid'];
    'status': OpenApiSchemas['DispensingStatus'];
    'version'?: number;
  };
  'PaymentSummary': {
    'id': OpenApiSchemas['Uuid'];
    'status': OpenApiSchemas['PaymentStatus'];
    'amount': OpenApiSchemas['MoneyDecimalString'];
    'currency_code': string;
    'qris_mode'?: unknown;
    'qr_string'?: string | null;
    'qr_image_url'?: string | null;
    'payment_expires_at'?: unknown;
  };
  'SupplierReturnSummary': {
    'id': OpenApiSchemas['Uuid'];
    'return_number': string;
    'status': OpenApiSchemas['SupplierReturnStatus'];
  };
  'DischargeAdmissionRequest': {
    'version': number;
    'outcome_status'?: string;
    'discharge_summary_id'?: unknown;
  };
  'RefundStatus': 'REQUESTED' | 'APPROVED' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED' | 'REJECTED';
  'RefundSummary': {
    'id': OpenApiSchemas['Uuid'];
    'payment_id': OpenApiSchemas['Uuid'];
    'status': OpenApiSchemas['RefundStatus'];
    'amount': OpenApiSchemas['MoneyDecimalString'];
    'currency_code': string;
  };
  'QrisMode': 'STATIC' | 'DYNAMIC';
  'WhatsappAdapterType': 'WHATSAPP_CLOUD_OFFICIAL' | 'CUSTOM_WEBHOOK_GATEWAY';
  'ChannelConnectionStatus': 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'ERROR';
  'DiscountType': 'PERCENTAGE' | 'FIXED_AMOUNT';
  'LoyaltyPointEntryType': 'EARN' | 'REDEEM' | 'ADJUST' | 'EXPIRE' | 'REVERSAL';
  'UpsertBranchOperatingHoursRequest': {
    'hours': unknown[];
  };
  'CreateBranchHolidayRequest': {
    'holiday_date': OpenApiSchemas['IsoDate'];
    'name': string;
    'is_closed'?: boolean;
    'open_time'?: string | null;
    'close_time'?: string | null;
  };
  'SetBranchStaticQrisRequest': {
    'static_qris_file_asset_id': OpenApiSchemas['Uuid'];
    'static_qris_merchant_name'?: string | null;
  };
  'VerifyManualPaymentRequest': {
    'proof_file_asset_id'?: unknown;
    'notes'?: string | null;
  };
  'CreateIntegrationCredentialRequest': {
    'provider': string;
    'label': string;
    'config': Record<string, unknown>;
  };
  'CreateWhatsappChannelRequest': {
    'branch_id'?: unknown;
    'adapter_type': OpenApiSchemas['WhatsappAdapterType'];
    'phone_number_display': string;
    'sender_identifier': string;
    'credential_id'?: unknown;
    'opt_in_policy_accepted': boolean;
  };
  'TestWhatsappChannelRequest': {
    'recipient_phone': string;
    'message'?: string;
  };
  'WhatsappChannelSummary': {
    'id': OpenApiSchemas['Uuid'];
    'adapter_type': OpenApiSchemas['WhatsappAdapterType'];
    'phone_number_display': string;
    'connection_status': OpenApiSchemas['ChannelConnectionStatus'];
  };
  'CreateNotificationTemplateRequest': {
    'code': string;
    'channel': OpenApiSchemas['NotificationChannel'];
    'locale'?: string;
    'subject'?: string | null;
    'body_template': string;
    'is_active'?: boolean;
  };
  'CreatePromoVoucherRequest': {
    'branch_id'?: unknown;
    'code': string;
    'name': string;
    'discount_type': OpenApiSchemas['DiscountType'];
    'discount_value': OpenApiSchemas['MoneyDecimalString'];
    'max_discount_amount'?: unknown;
    'min_order_amount'?: unknown;
    'currency_code'?: string;
    'usage_limit_total'?: number | null;
    'usage_limit_per_customer'?: number | null;
    'starts_at': OpenApiSchemas['IsoTimestamp'];
    'ends_at': OpenApiSchemas['IsoTimestamp'];
  };
  'ValidatePromoVoucherRequest': {
    'code': string;
    'customer_id'?: unknown;
    'order_subtotal': OpenApiSchemas['MoneyDecimalString'];
  };
  'UpsertLoyaltyProgramRequest': {
    'name': string;
    'points_per_currency_unit': OpenApiSchemas['QuantityDecimalString'];
    'currency_unit_amount': OpenApiSchemas['MoneyDecimalString'];
    'point_redemption_value': OpenApiSchemas['MoneyDecimalString'];
    'tiers_json'?: Record<string, unknown> | null;
    'is_active'?: boolean;
  };
  'AdjustLoyaltyPointsRequest': {
    'entry_type': OpenApiSchemas['LoyaltyPointEntryType'];
    'points_delta': number;
    'reference_type'?: string | null;
    'reference_id'?: unknown;
    'notes': string;
  };
}

export interface OpenApiPaths {
  '/auth/register': {
    post: { operation_id: 'postAuthRegister' };
  };
  '/auth/login': {
    post: { operation_id: 'postAuthLogin' };
  };
  '/auth/mfa/verify': {
    post: { operation_id: 'postAuthMfaVerify' };
  };
  '/auth/logout': {
    post: { operation_id: 'postAuthLogout' };
  };
  '/auth/refresh': {
    post: { operation_id: 'postAuthRefresh' };
  };
  '/auth/forgot-password': {
    post: { operation_id: 'postAuthForgotPassword' };
  };
  '/auth/reset-password': {
    post: { operation_id: 'postAuthResetPassword' };
  };
  '/me': {
    get: { operation_id: 'getMe' };
  };
  '/me/mfa/enroll': {
    post: { operation_id: 'postMeMfaEnroll' };
  };
  '/me/mfa/confirm': {
    post: { operation_id: 'postMeMfaConfirm' };
  };
  '/me/organizations': {
    get: { operation_id: 'getMeOrganizations' };
  };
  '/organizations': {
    post: { operation_id: 'postOrganizations' };
  };
  '/organizations/current': {
    get: { operation_id: 'getOrganizationsCurrent' };
    patch: { operation_id: 'patchOrganizationsCurrent' };
  };
  '/branches': {
    get: { operation_id: 'listBranches' };
    post: { operation_id: 'postBranches' };
  };
  '/branches/{branchId}': {
    patch: { operation_id: 'patchBranchesByBranchId' };
  };
  '/branches/{branchId}/departments': {
    get: { operation_id: 'listBranchesDepartments' };
    post: { operation_id: 'postBranchesDepartments' };
  };
  '/departments/{id}': {
    patch: { operation_id: 'patchDepartmentsById' };
  };
  '/platform/access-grants': {
    post: { operation_id: 'postPlatformAccessGrants' };
  };
  '/platform/access-grants/{id}/revoke': {
    post: { operation_id: 'postPlatformAccessGrantsRevoke' };
  };
  '/platform/organizations/{orgId}/diagnostics': {
    get: { operation_id: 'getPlatformOrganizationsDiagnostics' };
  };
  '/memberships': {
    get: { operation_id: 'listMemberships' };
  };
  '/memberships/invite': {
    post: { operation_id: 'postMembershipsInvite' };
  };
  '/memberships/{id}': {
    patch: { operation_id: 'patchMembershipsById' };
  };
  '/memberships/{id}/branches': {
    put: { operation_id: 'putMembershipsBranches' };
  };
  '/memberships/{id}/roles': {
    put: { operation_id: 'putMembershipsRoles' };
  };
  '/roles': {
    get: { operation_id: 'listRoles' };
    post: { operation_id: 'postRoles' };
  };
  '/roles/{id}': {
    patch: { operation_id: 'patchRolesById' };
  };
  '/permissions': {
    get: { operation_id: 'listPermissions' };
  };
  '/subscription/current': {
    get: { operation_id: 'getSubscriptionCurrent' };
  };
  '/subscription/entitlements': {
    get: { operation_id: 'listSubscriptionEntitlements' };
  };
  '/subscription/usage': {
    get: { operation_id: 'getSubscriptionUsage' };
  };
  '/subscription/checkout': {
    post: { operation_id: 'postSubscriptionCheckout' };
  };
  '/subscription/change-plan': {
    post: { operation_id: 'postSubscriptionChangePlan' };
  };
  '/files/upload-url': {
    post: { operation_id: 'postFilesUploadUrl' };
  };
  '/files/{id}/confirm': {
    post: { operation_id: 'postFilesConfirm' };
  };
  '/files/{id}/download-url': {
    get: { operation_id: 'getFilesDownloadUrl' };
  };
  '/files/{id}': {
    delete: { operation_id: 'deleteFilesById' };
  };
  '/catalogs/species': {
    get: { operation_id: 'listCatalogsSpecies' };
  };
  '/catalogs/species/{speciesId}/breeds': {
    get: { operation_id: 'listCatalogsSpeciesBreeds' };
  };
  '/catalogs/currencies': {
    get: { operation_id: 'listCatalogsCurrencies' };
  };
  '/catalogs/diagnoses': {
    get: { operation_id: 'listCatalogsDiagnoses' };
    post: { operation_id: 'postCatalogsDiagnoses' };
  };
  '/catalogs/observation-types': {
    get: { operation_id: 'listCatalogsObservationTypes' };
    post: { operation_id: 'postCatalogsObservationTypes' };
  };
  '/catalogs/procedures': {
    get: { operation_id: 'listCatalogsProcedures' };
    post: { operation_id: 'postCatalogsProcedures' };
  };
  '/catalogs/services': {
    get: { operation_id: 'listCatalogsServices' };
    post: { operation_id: 'postCatalogsServices' };
  };
  '/catalogs/resources': {
    get: { operation_id: 'listCatalogsResources' };
    post: { operation_id: 'postCatalogsResources' };
  };
  '/catalogs/units-of-measure': {
    get: { operation_id: 'listCatalogsUnitsOfMeasure' };
    post: { operation_id: 'postCatalogsUnitsOfMeasure' };
  };
  '/catalogs/product-categories': {
    get: { operation_id: 'listCatalogsProductCategories' };
    post: { operation_id: 'postCatalogsProductCategories' };
  };
  '/catalogs/tax-rates': {
    get: { operation_id: 'listCatalogsTaxRates' };
    post: { operation_id: 'postCatalogsTaxRates' };
  };
  '/customers': {
    get: { operation_id: 'listCustomers' };
    post: { operation_id: 'postCustomers' };
  };
  '/customers/{id}': {
    get: { operation_id: 'getCustomersById' };
    patch: { operation_id: 'patchCustomersById' };
    delete: { operation_id: 'deleteCustomersById' };
  };
  '/customers/{id}/pseudonymize': {
    post: { operation_id: 'postCustomersPseudonymize' };
  };
  '/customers/{id}/pets': {
    get: { operation_id: 'listCustomersPets' };
  };
  '/pets': {
    get: { operation_id: 'listPets' };
    post: { operation_id: 'postPets' };
  };
  '/pets/{id}': {
    get: { operation_id: 'getPetsById' };
    patch: { operation_id: 'patchPetsById' };
    delete: { operation_id: 'deletePetsById' };
  };
  '/pets/{id}/owners': {
    post: { operation_id: 'postPetsOwners' };
  };
  '/pets/{id}/allergies': {
    get: { operation_id: 'listPetsAllergies' };
    post: { operation_id: 'postPetsAllergies' };
  };
  '/pets/{id}/conditions': {
    get: { operation_id: 'listPetsConditions' };
    post: { operation_id: 'postPetsConditions' };
  };
  '/pets/{id}/weights': {
    get: { operation_id: 'listPetsWeights' };
    post: { operation_id: 'postPetsWeights' };
  };
  '/pets/{id}/timeline': {
    get: { operation_id: 'getPetsTimeline' };
  };
  '/pets/{id}/vaccinations': {
    get: { operation_id: 'listPetsVaccinations' };
  };
  '/resources/{id}/availability': {
    get: { operation_id: 'getResourcesAvailability' };
    put: { operation_id: 'putResourcesAvailability' };
  };
  '/appointments': {
    get: { operation_id: 'listAppointments' };
    post: { operation_id: 'postAppointments' };
  };
  '/appointments/{id}': {
    get: { operation_id: 'getAppointmentsById' };
  };
  '/appointments/{id}/check-in': {
    post: { operation_id: 'postAppointmentsCheckIn' };
  };
  '/appointments/{id}/reschedule': {
    post: { operation_id: 'postAppointmentsReschedule' };
  };
  '/appointments/{id}/cancel': {
    post: { operation_id: 'postAppointmentsCancel' };
  };
  '/appointments/{id}/no-show': {
    post: { operation_id: 'postAppointmentsNoShow' };
  };
  '/appointments/{id}/complete': {
    post: { operation_id: 'postAppointmentsComplete' };
  };
  '/queues': {
    get: { operation_id: 'listQueues' };
    post: { operation_id: 'postQueues' };
  };
  '/queues/{id}/call': {
    post: { operation_id: 'postQueuesCall' };
  };
  '/queues/{id}/complete': {
    post: { operation_id: 'postQueuesComplete' };
  };
  '/encounters': {
    get: { operation_id: 'listEncounters' };
    post: { operation_id: 'postEncounters' };
  };
  '/pets/{petId}/encounters': {
    get: { operation_id: 'listPetsEncounters' };
  };
  '/encounters/{id}': {
    get: { operation_id: 'getEncountersById' };
  };
  '/encounters/{id}/draft': {
    patch: { operation_id: 'patchEncountersDraft' };
  };
  '/encounters/{id}/observations': {
    post: { operation_id: 'postEncountersObservations' };
  };
  '/encounters/{id}/diagnoses': {
    post: { operation_id: 'postEncountersDiagnoses' };
  };
  '/encounters/{id}/treatment-plans': {
    post: { operation_id: 'postEncountersTreatmentPlans' };
  };
  '/encounters/{id}/procedures': {
    post: { operation_id: 'postEncountersProcedures' };
  };
  '/encounters/{id}/finalize': {
    post: { operation_id: 'postEncountersFinalize' };
  };
  '/encounters/{id}/void': {
    post: { operation_id: 'postEncountersVoid' };
  };
  '/encounters/{id}/amendments': {
    post: { operation_id: 'postEncountersAmendments' };
  };
  '/vaccinations': {
    post: { operation_id: 'postVaccinations' };
  };
  '/consents': {
    post: { operation_id: 'postConsents' };
  };
  '/consents/{id}/sign': {
    post: { operation_id: 'postConsentsSign' };
  };
  '/referrals': {
    post: { operation_id: 'postReferrals' };
  };
  '/discharge-summaries': {
    post: { operation_id: 'postDischargeSummaries' };
  };
  '/pharmacy/drug-profiles': {
    get: { operation_id: 'listPharmacyDrugProfiles' };
    post: { operation_id: 'postPharmacyDrugProfiles' };
  };
  '/prescriptions': {
    get: { operation_id: 'listPrescriptions' };
    post: { operation_id: 'postPrescriptions' };
  };
  '/prescriptions/{id}': {
    get: { operation_id: 'getPrescriptionsById' };
  };
  '/prescriptions/{id}/review': {
    post: { operation_id: 'postPrescriptionsReview' };
  };
  '/prescriptions/{id}/cancel': {
    post: { operation_id: 'postPrescriptionsCancel' };
  };
  '/prescriptions/{id}/dispensings': {
    post: { operation_id: 'postPrescriptionsDispensings' };
  };
  '/dispensings/{id}/confirm': {
    post: { operation_id: 'postDispensingsConfirm' };
  };
  '/dispensings/{id}/cancel': {
    post: { operation_id: 'postDispensingsCancel' };
  };
  '/medication-administrations': {
    post: { operation_id: 'postMedicationAdministrations' };
  };
  '/drug-batches': {
    get: { operation_id: 'listDrugBatches' };
  };
  '/pharmacy/expiry-report': {
    get: { operation_id: 'getPharmacyExpiryReport' };
  };
  '/pharmacy/controlled-logs': {
    get: { operation_id: 'listPharmacyControlledLogs' };
  };
  '/pharmacy/recalls': {
    get: { operation_id: 'listPharmacyRecalls' };
    post: { operation_id: 'postPharmacyRecalls' };
  };
  '/products': {
    get: { operation_id: 'listProducts' };
    post: { operation_id: 'postProducts' };
  };
  '/warehouses': {
    get: { operation_id: 'listWarehouses' };
    post: { operation_id: 'postWarehouses' };
  };
  '/inventory/balances': {
    get: { operation_id: 'listInventoryBalances' };
  };
  '/inventory/movements': {
    get: { operation_id: 'listInventoryMovements' };
  };
  '/inventory/adjustments': {
    post: { operation_id: 'postInventoryAdjustments' };
  };
  '/stock-counts': {
    get: { operation_id: 'listStockCounts' };
    post: { operation_id: 'postStockCounts' };
  };
  '/stock-counts/{id}': {
    get: { operation_id: 'getStockCountsById' };
  };
  '/stock-counts/{id}/submit': {
    post: { operation_id: 'postStockCountsSubmit' };
  };
  '/stock-counts/{id}/approve': {
    post: { operation_id: 'postStockCountsApprove' };
  };
  '/stock-transfers': {
    get: { operation_id: 'listStockTransfers' };
    post: { operation_id: 'postStockTransfers' };
  };
  '/stock-transfers/{id}/ship': {
    post: { operation_id: 'postStockTransfersShip' };
  };
  '/stock-transfers/{id}/receive': {
    post: { operation_id: 'postStockTransfersReceive' };
  };
  '/suppliers': {
    get: { operation_id: 'listSuppliers' };
    post: { operation_id: 'postSuppliers' };
  };
  '/purchase-orders': {
    get: { operation_id: 'listPurchaseOrders' };
    post: { operation_id: 'postPurchaseOrders' };
  };
  '/purchase-orders/{id}/submit': {
    post: { operation_id: 'postPurchaseOrdersSubmit' };
  };
  '/purchase-orders/{id}/approve': {
    post: { operation_id: 'postPurchaseOrdersApprove' };
  };
  '/purchase-orders/{id}/send': {
    post: { operation_id: 'postPurchaseOrdersSend' };
  };
  '/purchase-orders/{id}/receive': {
    post: { operation_id: 'postPurchaseOrdersReceive' };
  };
  '/wards': {
    get: { operation_id: 'listWards' };
    post: { operation_id: 'postWards' };
  };
  '/admissions': {
    get: { operation_id: 'listAdmissions' };
    post: { operation_id: 'postAdmissions' };
  };
  '/admissions/{id}/bed-assignments': {
    post: { operation_id: 'postAdmissionsBedAssignments' };
  };
  '/admissions/{id}/monitorings': {
    post: { operation_id: 'postAdmissionsMonitorings' };
  };
  '/admissions/{id}/handovers': {
    post: { operation_id: 'postAdmissionsHandovers' };
  };
  '/admissions/{id}/discharge': {
    post: { operation_id: 'postAdmissionsDischarge' };
  };
  '/emergency-cases': {
    get: { operation_id: 'listEmergencyCases' };
    post: { operation_id: 'postEmergencyCases' };
  };
  '/surgeries': {
    get: { operation_id: 'listSurgeries' };
    post: { operation_id: 'postSurgeries' };
  };
  '/surgeries/{id}/consents': {
    post: { operation_id: 'postSurgeriesConsents' };
  };
  '/surgeries/{id}/checklists': {
    post: { operation_id: 'postSurgeriesChecklists' };
  };
  '/surgeries/{id}/start': {
    post: { operation_id: 'postSurgeriesStart' };
  };
  '/surgeries/{id}/materials': {
    post: { operation_id: 'postSurgeriesMaterials' };
  };
  '/surgeries/{id}/complete': {
    post: { operation_id: 'postSurgeriesComplete' };
  };
  '/cash-sessions': {
    get: { operation_id: 'listCashSessions' };
    post: { operation_id: 'postCashSessions' };
  };
  '/cash-sessions/{id}/close': {
    post: { operation_id: 'postCashSessionsClose' };
  };
  '/sales': {
    post: { operation_id: 'postSales' };
    get: { operation_id: 'listSales' };
  };
  '/sales/{id}/complete': {
    post: { operation_id: 'postSalesComplete' };
  };
  '/invoices': {
    get: { operation_id: 'listInvoices' };
    post: { operation_id: 'postInvoices' };
  };
  '/invoices/{id}': {
    get: { operation_id: 'getInvoicesById' };
    patch: { operation_id: 'patchInvoicesById' };
  };
  '/invoices/{id}/issue': {
    post: { operation_id: 'postInvoicesIssue' };
  };
  '/invoices/{id}/void': {
    post: { operation_id: 'postInvoicesVoid' };
  };
  '/payments': {
    post: { operation_id: 'postPayments' };
  };
  '/credit-notes': {
    post: { operation_id: 'postCreditNotes' };
  };
  '/credit-notes/{id}/issue': {
    post: { operation_id: 'postCreditNotesIssue' };
  };
  '/payments/{id}/refunds': {
    post: { operation_id: 'postPaymentsRefunds' };
  };
  '/expenses': {
    get: { operation_id: 'listExpenses' };
    post: { operation_id: 'postExpenses' };
  };
  '/webhooks/payments/{provider}': {
    post: { operation_id: 'postWebhooksPaymentsByProvider' };
  };
  '/grooming-bookings': {
    get: { operation_id: 'listGroomingBookings' };
    post: { operation_id: 'postGroomingBookings' };
  };
  '/boarding-rooms': {
    get: { operation_id: 'listBoardingRooms' };
    post: { operation_id: 'postBoardingRooms' };
  };
  '/boarding-reservations': {
    get: { operation_id: 'listBoardingReservations' };
    post: { operation_id: 'postBoardingReservations' };
  };
  '/boarding-reservations/{id}/check-in': {
    post: { operation_id: 'postBoardingReservationsCheckIn' };
  };
  '/boarding-stays/{id}/daily-logs': {
    post: { operation_id: 'postBoardingStaysDailyLogs' };
  };
  '/boarding-stays/{id}/check-out': {
    post: { operation_id: 'postBoardingStaysCheckOut' };
  };
  '/approvals': {
    get: { operation_id: 'listApprovals' };
  };
  '/approvals/{id}/approve': {
    post: { operation_id: 'postApprovalsApprove' };
  };
  '/approvals/{id}/reject': {
    post: { operation_id: 'postApprovalsReject' };
  };
  '/audit-logs': {
    get: { operation_id: 'listAuditLogs' };
  };
  '/medical-access-logs': {
    get: { operation_id: 'listMedicalAccessLogs' };
  };
  '/clinical-incidents': {
    get: { operation_id: 'listClinicalIncidents' };
    post: { operation_id: 'postClinicalIncidents' };
  };
  '/notifications': {
    get: { operation_id: 'listNotifications' };
  };
  '/notification-preferences': {
    get: { operation_id: 'listNotificationPreferences' };
    patch: { operation_id: 'patchNotificationPreferences' };
  };
  '/webhook-endpoints': {
    get: { operation_id: 'listWebhookEndpoints' };
    post: { operation_id: 'postWebhookEndpoints' };
  };
  '/webhook-endpoints/{id}/deliveries': {
    get: { operation_id: 'listWebhookEndpointsDeliveries' };
  };
  '/catalogs/procedures/{id}': {
    patch: { operation_id: 'patchCatalogsProceduresById' };
  };
  '/catalogs/services/{id}': {
    patch: { operation_id: 'patchCatalogsServicesById' };
  };
  '/catalogs/resources/{id}': {
    patch: { operation_id: 'patchCatalogsResourcesById' };
  };
  '/catalogs/product-categories/{id}': {
    patch: { operation_id: 'patchCatalogsProductCategoriesById' };
  };
  '/catalogs/tax-rates/{id}': {
    patch: { operation_id: 'patchCatalogsTaxRatesById' };
  };
  '/pets/{id}/owners/{ownerId}': {
    patch: { operation_id: 'patchPetsOwnersByOwnerId' };
  };
  '/pets/{id}/allergies/{allergyId}': {
    patch: { operation_id: 'patchPetsAllergiesByAllergyId' };
  };
  '/pets/{id}/conditions/{conditionId}': {
    patch: { operation_id: 'patchPetsConditionsByConditionId' };
  };
  '/pets/{id}/identifications': {
    get: { operation_id: 'listPetsIdentifications' };
    post: { operation_id: 'postPetsIdentifications' };
  };
  '/pets/{id}/photos': {
    post: { operation_id: 'postPetsPhotos' };
  };
  '/appointments/{id}/confirm': {
    post: { operation_id: 'postAppointmentsConfirm' };
  };
  '/queues/{id}/start': {
    post: { operation_id: 'postQueuesStart' };
  };
  '/encounters/{id}/treatment-plans/{planId}': {
    patch: { operation_id: 'patchEncountersTreatmentPlansByPlanId' };
  };
  '/encounters/{id}/submit-review': {
    post: { operation_id: 'postEncountersSubmitReview' };
  };
  '/consents/{id}': {
    get: { operation_id: 'getConsentsById' };
  };
  '/referrals/{id}': {
    get: { operation_id: 'getReferralsById' };
  };
  '/discharge-summaries/{id}': {
    get: { operation_id: 'getDischargeSummariesById' };
  };
  '/pharmacy/drug-profiles/{id}': {
    patch: { operation_id: 'patchPharmacyDrugProfilesById' };
  };
  '/pharmacy/drug-interactions': {
    post: { operation_id: 'postPharmacyDrugInteractions' };
  };
  '/products/{id}': {
    get: { operation_id: 'getProductsById' };
    patch: { operation_id: 'patchProductsById' };
  };
  '/products/{id}/variants': {
    post: { operation_id: 'postProductsVariants' };
  };
  '/product-variants/{id}': {
    patch: { operation_id: 'patchProductVariantsById' };
  };
  '/warehouses/{id}': {
    patch: { operation_id: 'patchWarehousesById' };
  };
  '/warehouses/{id}/locations': {
    post: { operation_id: 'postWarehousesLocations' };
  };
  '/stock-counts/{id}/lines': {
    patch: { operation_id: 'patchStockCountsLines' };
  };
  '/stock-transfers/{id}/submit': {
    post: { operation_id: 'postStockTransfersSubmit' };
  };
  '/stock-transfers/{id}/approve': {
    post: { operation_id: 'postStockTransfersApprove' };
  };
  '/suppliers/{id}': {
    patch: { operation_id: 'patchSuppliersById' };
  };
  '/purchase-orders/{id}': {
    get: { operation_id: 'getPurchaseOrdersById' };
  };
  '/purchase-orders/{id}/cancel': {
    post: { operation_id: 'postPurchaseOrdersCancel' };
  };
  '/goods-receipts': {
    get: { operation_id: 'listGoodsReceipts' };
  };
  '/goods-receipts/{id}': {
    get: { operation_id: 'getGoodsReceiptsById' };
  };
  '/supplier-returns': {
    post: { operation_id: 'postSupplierReturns' };
  };
  '/supplier-returns/{id}/ship': {
    post: { operation_id: 'postSupplierReturnsShip' };
  };
  '/wards/{wardId}/rooms': {
    post: { operation_id: 'postWardsRooms' };
  };
  '/rooms/{roomId}/beds': {
    post: { operation_id: 'postRoomsBeds' };
  };
  '/beds/{id}': {
    patch: { operation_id: 'patchBedsById' };
  };
  '/admissions/{id}': {
    get: { operation_id: 'getAdmissionsById' };
  };
  '/admissions/{id}/status': {
    patch: { operation_id: 'patchAdmissionsStatus' };
  };
  '/admissions/{id}/nursing-notes': {
    post: { operation_id: 'postAdmissionsNursingNotes' };
  };
  '/admissions/{id}/doctor-rounds': {
    post: { operation_id: 'postAdmissionsDoctorRounds' };
  };
  '/admissions/{id}/feeding-schedules': {
    post: { operation_id: 'postAdmissionsFeedingSchedules' };
  };
  '/admissions/{id}/fluid-therapies': {
    post: { operation_id: 'postAdmissionsFluidTherapies' };
  };
  '/emergency-cases/{id}/triages': {
    post: { operation_id: 'postEmergencyCasesTriages' };
  };
  '/surgeries/{id}': {
    get: { operation_id: 'getSurgeriesById' };
  };
  '/surgeries/{id}/team': {
    put: { operation_id: 'putSurgeriesTeam' };
  };
  '/surgeries/{id}/anesthesia': {
    post: { operation_id: 'postSurgeriesAnesthesia' };
  };
  '/anesthesia-records/{id}/observations': {
    post: { operation_id: 'postAnesthesiaRecordsObservations' };
  };
  '/surgeries/{id}/notes': {
    post: { operation_id: 'postSurgeriesNotes' };
  };
  '/surgeries/{id}/recovery': {
    post: { operation_id: 'postSurgeriesRecovery' };
  };
  '/surgeries/{id}/cancel': {
    post: { operation_id: 'postSurgeriesCancel' };
  };
  '/cash-sessions/{id}/movements': {
    post: { operation_id: 'postCashSessionsMovements' };
  };
  '/sales/{id}': {
    get: { operation_id: 'getSalesById' };
  };
  '/payments/{id}': {
    get: { operation_id: 'getPaymentsById' };
  };
  '/grooming-bookings/{id}': {
    get: { operation_id: 'getGroomingBookingsById' };
  };
  '/grooming-bookings/{id}/status': {
    post: { operation_id: 'postGroomingBookingsStatus' };
  };
  '/grooming-bookings/{id}/checklists': {
    post: { operation_id: 'postGroomingBookingsChecklists' };
  };
  '/boarding-rooms/{id}': {
    patch: { operation_id: 'patchBoardingRoomsById' };
  };
  '/boarding-reservations/{id}': {
    patch: { operation_id: 'patchBoardingReservationsById' };
  };
  '/approval-workflows': {
    get: { operation_id: 'listApprovalWorkflows' };
    post: { operation_id: 'postApprovalWorkflows' };
  };
  '/clinical-protocols': {
    get: { operation_id: 'listClinicalProtocols' };
    post: { operation_id: 'postClinicalProtocols' };
  };
  '/clinical-protocols/{id}/versions': {
    post: { operation_id: 'postClinicalProtocolsVersions' };
  };
  '/clinical-incidents/{id}': {
    patch: { operation_id: 'patchClinicalIncidentsById' };
  };
  '/clinical-incidents/{id}/corrective-actions': {
    post: { operation_id: 'postClinicalIncidentsCorrectiveActions' };
  };
  '/notifications/{id}/read': {
    patch: { operation_id: 'patchNotificationsRead' };
  };
  '/webhook-endpoints/{id}': {
    patch: { operation_id: 'patchWebhookEndpointsById' };
  };
  '/branches/{branchId}/operating-hours': {
    get: { operation_id: 'listBranchOperatingHours' };
    put: { operation_id: 'putBranchOperatingHours' };
  };
  '/branches/{branchId}/holidays': {
    get: { operation_id: 'listBranchHolidays' };
    post: { operation_id: 'postBranchHolidays' };
  };
  '/branches/{branchId}/holidays/{holidayId}': {
    delete: { operation_id: 'deleteBranchHolidayById' };
  };
  '/branches/{branchId}/static-qris': {
    put: { operation_id: 'putBranchStaticQris' };
  };
  '/payments/{id}/verify-manual': {
    post: { operation_id: 'postPaymentsVerifyManual' };
  };
  '/integrations/credentials': {
    get: { operation_id: 'listIntegrationCredentials' };
    post: { operation_id: 'postIntegrationCredentials' };
  };
  '/integrations/credentials/{id}': {
    patch: { operation_id: 'patchIntegrationCredentialById' };
    delete: { operation_id: 'deleteIntegrationCredentialById' };
  };
  '/integrations/whatsapp': {
    get: { operation_id: 'listWhatsappChannels' };
    post: { operation_id: 'postWhatsappChannels' };
  };
  '/integrations/whatsapp/{id}': {
    patch: { operation_id: 'patchWhatsappChannelById' };
  };
  '/integrations/whatsapp/{id}/test': {
    post: { operation_id: 'postWhatsappChannelTest' };
  };
  '/notification-templates': {
    get: { operation_id: 'listNotificationTemplates' };
    post: { operation_id: 'postNotificationTemplates' };
  };
  '/notification-templates/{id}': {
    patch: { operation_id: 'patchNotificationTemplateById' };
  };
  '/promos/vouchers': {
    get: { operation_id: 'listPromoVouchers' };
    post: { operation_id: 'postPromoVouchers' };
  };
  '/promos/vouchers/{id}': {
    patch: { operation_id: 'patchPromoVoucherById' };
  };
  '/promos/vouchers/validate': {
    post: { operation_id: 'postPromoVouchersValidate' };
  };
  '/loyalty/program': {
    get: { operation_id: 'getLoyaltyProgram' };
    put: { operation_id: 'putLoyaltyProgram' };
  };
  '/customers/{id}/loyalty': {
    get: { operation_id: 'getCustomerLoyalty' };
  };
  '/customers/{id}/loyalty/adjust': {
    post: { operation_id: 'postCustomerLoyaltyAdjust' };
  };
}

export type OpenApiPath = keyof OpenApiPaths;

export type OpenApiOperationId =
  | 'postAuthRegister'
  | 'postAuthLogin'
  | 'postAuthMfaVerify'
  | 'postAuthLogout'
  | 'postAuthRefresh'
  | 'postAuthForgotPassword'
  | 'postAuthResetPassword'
  | 'getMe'
  | 'postMeMfaEnroll'
  | 'postMeMfaConfirm'
  | 'getMeOrganizations'
  | 'postOrganizations'
  | 'getOrganizationsCurrent'
  | 'patchOrganizationsCurrent'
  | 'listBranches'
  | 'postBranches'
  | 'patchBranchesByBranchId'
  | 'listBranchesDepartments'
  | 'postBranchesDepartments'
  | 'patchDepartmentsById'
  | 'postPlatformAccessGrants'
  | 'postPlatformAccessGrantsRevoke'
  | 'getPlatformOrganizationsDiagnostics'
  | 'listMemberships'
  | 'postMembershipsInvite'
  | 'patchMembershipsById'
  | 'putMembershipsBranches'
  | 'putMembershipsRoles'
  | 'listRoles'
  | 'postRoles'
  | 'patchRolesById'
  | 'listPermissions'
  | 'getSubscriptionCurrent'
  | 'listSubscriptionEntitlements'
  | 'getSubscriptionUsage'
  | 'postSubscriptionCheckout'
  | 'postSubscriptionChangePlan'
  | 'postFilesUploadUrl'
  | 'postFilesConfirm'
  | 'getFilesDownloadUrl'
  | 'deleteFilesById'
  | 'listCatalogsSpecies'
  | 'listCatalogsSpeciesBreeds'
  | 'listCatalogsCurrencies'
  | 'listCatalogsDiagnoses'
  | 'postCatalogsDiagnoses'
  | 'listCatalogsObservationTypes'
  | 'postCatalogsObservationTypes'
  | 'listCatalogsProcedures'
  | 'postCatalogsProcedures'
  | 'listCatalogsServices'
  | 'postCatalogsServices'
  | 'listCatalogsResources'
  | 'postCatalogsResources'
  | 'listCatalogsUnitsOfMeasure'
  | 'postCatalogsUnitsOfMeasure'
  | 'listCatalogsProductCategories'
  | 'postCatalogsProductCategories'
  | 'listCatalogsTaxRates'
  | 'postCatalogsTaxRates'
  | 'listCustomers'
  | 'postCustomers'
  | 'getCustomersById'
  | 'patchCustomersById'
  | 'deleteCustomersById'
  | 'postCustomersPseudonymize'
  | 'listCustomersPets'
  | 'listPets'
  | 'postPets'
  | 'getPetsById'
  | 'patchPetsById'
  | 'deletePetsById'
  | 'postPetsOwners'
  | 'listPetsAllergies'
  | 'postPetsAllergies'
  | 'listPetsConditions'
  | 'postPetsConditions'
  | 'listPetsWeights'
  | 'postPetsWeights'
  | 'getPetsTimeline'
  | 'listPetsVaccinations'
  | 'getResourcesAvailability'
  | 'putResourcesAvailability'
  | 'listAppointments'
  | 'postAppointments'
  | 'getAppointmentsById'
  | 'postAppointmentsCheckIn'
  | 'postAppointmentsReschedule'
  | 'postAppointmentsCancel'
  | 'postAppointmentsNoShow'
  | 'postAppointmentsComplete'
  | 'listQueues'
  | 'postQueues'
  | 'postQueuesCall'
  | 'postQueuesComplete'
  | 'listEncounters'
  | 'postEncounters'
  | 'listPetsEncounters'
  | 'getEncountersById'
  | 'patchEncountersDraft'
  | 'postEncountersObservations'
  | 'postEncountersDiagnoses'
  | 'postEncountersTreatmentPlans'
  | 'postEncountersProcedures'
  | 'postEncountersFinalize'
  | 'postEncountersVoid'
  | 'postEncountersAmendments'
  | 'postVaccinations'
  | 'postConsents'
  | 'postConsentsSign'
  | 'postReferrals'
  | 'postDischargeSummaries'
  | 'listPharmacyDrugProfiles'
  | 'postPharmacyDrugProfiles'
  | 'listPrescriptions'
  | 'postPrescriptions'
  | 'getPrescriptionsById'
  | 'postPrescriptionsReview'
  | 'postPrescriptionsCancel'
  | 'postPrescriptionsDispensings'
  | 'postDispensingsConfirm'
  | 'postDispensingsCancel'
  | 'postMedicationAdministrations'
  | 'listDrugBatches'
  | 'getPharmacyExpiryReport'
  | 'listPharmacyControlledLogs'
  | 'listPharmacyRecalls'
  | 'postPharmacyRecalls'
  | 'listProducts'
  | 'postProducts'
  | 'listWarehouses'
  | 'postWarehouses'
  | 'listInventoryBalances'
  | 'listInventoryMovements'
  | 'postInventoryAdjustments'
  | 'listStockCounts'
  | 'postStockCounts'
  | 'getStockCountsById'
  | 'postStockCountsSubmit'
  | 'postStockCountsApprove'
  | 'listStockTransfers'
  | 'postStockTransfers'
  | 'postStockTransfersShip'
  | 'postStockTransfersReceive'
  | 'listSuppliers'
  | 'postSuppliers'
  | 'listPurchaseOrders'
  | 'postPurchaseOrders'
  | 'postPurchaseOrdersSubmit'
  | 'postPurchaseOrdersApprove'
  | 'postPurchaseOrdersSend'
  | 'postPurchaseOrdersReceive'
  | 'listWards'
  | 'postWards'
  | 'listAdmissions'
  | 'postAdmissions'
  | 'postAdmissionsBedAssignments'
  | 'postAdmissionsMonitorings'
  | 'postAdmissionsHandovers'
  | 'postAdmissionsDischarge'
  | 'listEmergencyCases'
  | 'postEmergencyCases'
  | 'listSurgeries'
  | 'postSurgeries'
  | 'postSurgeriesConsents'
  | 'postSurgeriesChecklists'
  | 'postSurgeriesStart'
  | 'postSurgeriesMaterials'
  | 'postSurgeriesComplete'
  | 'listCashSessions'
  | 'postCashSessions'
  | 'postCashSessionsClose'
  | 'postSales'
  | 'listSales'
  | 'postSalesComplete'
  | 'listInvoices'
  | 'postInvoices'
  | 'getInvoicesById'
  | 'patchInvoicesById'
  | 'postInvoicesIssue'
  | 'postInvoicesVoid'
  | 'postPayments'
  | 'postCreditNotes'
  | 'postCreditNotesIssue'
  | 'postPaymentsRefunds'
  | 'listExpenses'
  | 'postExpenses'
  | 'postWebhooksPaymentsByProvider'
  | 'listGroomingBookings'
  | 'postGroomingBookings'
  | 'listBoardingRooms'
  | 'postBoardingRooms'
  | 'listBoardingReservations'
  | 'postBoardingReservations'
  | 'postBoardingReservationsCheckIn'
  | 'postBoardingStaysDailyLogs'
  | 'postBoardingStaysCheckOut'
  | 'listApprovals'
  | 'postApprovalsApprove'
  | 'postApprovalsReject'
  | 'listAuditLogs'
  | 'listMedicalAccessLogs'
  | 'listClinicalIncidents'
  | 'postClinicalIncidents'
  | 'listNotifications'
  | 'listNotificationPreferences'
  | 'patchNotificationPreferences'
  | 'listWebhookEndpoints'
  | 'postWebhookEndpoints'
  | 'listWebhookEndpointsDeliveries'
  | 'patchCatalogsProceduresById'
  | 'patchCatalogsServicesById'
  | 'patchCatalogsResourcesById'
  | 'patchCatalogsProductCategoriesById'
  | 'patchCatalogsTaxRatesById'
  | 'patchPetsOwnersByOwnerId'
  | 'patchPetsAllergiesByAllergyId'
  | 'patchPetsConditionsByConditionId'
  | 'listPetsIdentifications'
  | 'postPetsIdentifications'
  | 'postPetsPhotos'
  | 'postAppointmentsConfirm'
  | 'postQueuesStart'
  | 'patchEncountersTreatmentPlansByPlanId'
  | 'postEncountersSubmitReview'
  | 'getConsentsById'
  | 'getReferralsById'
  | 'getDischargeSummariesById'
  | 'patchPharmacyDrugProfilesById'
  | 'postPharmacyDrugInteractions'
  | 'getProductsById'
  | 'patchProductsById'
  | 'postProductsVariants'
  | 'patchProductVariantsById'
  | 'patchWarehousesById'
  | 'postWarehousesLocations'
  | 'patchStockCountsLines'
  | 'postStockTransfersSubmit'
  | 'postStockTransfersApprove'
  | 'patchSuppliersById'
  | 'getPurchaseOrdersById'
  | 'postPurchaseOrdersCancel'
  | 'listGoodsReceipts'
  | 'getGoodsReceiptsById'
  | 'postSupplierReturns'
  | 'postSupplierReturnsShip'
  | 'postWardsRooms'
  | 'postRoomsBeds'
  | 'patchBedsById'
  | 'getAdmissionsById'
  | 'patchAdmissionsStatus'
  | 'postAdmissionsNursingNotes'
  | 'postAdmissionsDoctorRounds'
  | 'postAdmissionsFeedingSchedules'
  | 'postAdmissionsFluidTherapies'
  | 'postEmergencyCasesTriages'
  | 'getSurgeriesById'
  | 'putSurgeriesTeam'
  | 'postSurgeriesAnesthesia'
  | 'postAnesthesiaRecordsObservations'
  | 'postSurgeriesNotes'
  | 'postSurgeriesRecovery'
  | 'postSurgeriesCancel'
  | 'postCashSessionsMovements'
  | 'getSalesById'
  | 'getPaymentsById'
  | 'getGroomingBookingsById'
  | 'postGroomingBookingsStatus'
  | 'postGroomingBookingsChecklists'
  | 'patchBoardingRoomsById'
  | 'patchBoardingReservationsById'
  | 'listApprovalWorkflows'
  | 'postApprovalWorkflows'
  | 'listClinicalProtocols'
  | 'postClinicalProtocols'
  | 'postClinicalProtocolsVersions'
  | 'patchClinicalIncidentsById'
  | 'postClinicalIncidentsCorrectiveActions'
  | 'patchNotificationsRead'
  | 'patchWebhookEndpointsById'
  | 'listBranchOperatingHours'
  | 'putBranchOperatingHours'
  | 'listBranchHolidays'
  | 'postBranchHolidays'
  | 'deleteBranchHolidayById'
  | 'putBranchStaticQris'
  | 'postPaymentsVerifyManual'
  | 'listIntegrationCredentials'
  | 'postIntegrationCredentials'
  | 'patchIntegrationCredentialById'
  | 'deleteIntegrationCredentialById'
  | 'listWhatsappChannels'
  | 'postWhatsappChannels'
  | 'patchWhatsappChannelById'
  | 'postWhatsappChannelTest'
  | 'listNotificationTemplates'
  | 'postNotificationTemplates'
  | 'patchNotificationTemplateById'
  | 'listPromoVouchers'
  | 'postPromoVouchers'
  | 'patchPromoVoucherById'
  | 'postPromoVouchersValidate'
  | 'getLoyaltyProgram'
  | 'putLoyaltyProgram'
  | 'getCustomerLoyalty'
  | 'postCustomerLoyaltyAdjust';

export const OPENAPI_OPERATIONS = [
  { path: '/auth/register', method: 'post', operation_id: 'postAuthRegister', summary: 'Register a new user identity', tags: ['Auth'], scope: 'PUBLIC', permission: null, entitlement: null },
  { path: '/auth/login', method: 'post', operation_id: 'postAuthLogin', summary: 'Authenticate user (HttpOnly Cookie + CSRF for web, or Bearer token)', tags: ['Auth'], scope: 'PUBLIC', permission: null, entitlement: null },
  { path: '/auth/mfa/verify', method: 'post', operation_id: 'postAuthMfaVerify', summary: 'Complete TOTP / recovery code MFA login challenge', tags: ['Auth'], scope: 'PUBLIC', permission: null, entitlement: null },
  { path: '/auth/logout', method: 'post', operation_id: 'postAuthLogout', summary: 'Revoke current UserSession and invalidate Redis revocation cache', tags: ['Auth'], scope: 'AUTH_ONLY', permission: null, entitlement: null },
  { path: '/auth/refresh', method: 'post', operation_id: 'postAuthRefresh', summary: 'Rotate opaque refresh token (enforces Origin + X-CSRF-Token for COOKIE transport; reuse revokes token family)', tags: ['Auth'], scope: 'PUBLIC', permission: null, entitlement: null },
  { path: '/auth/forgot-password', method: 'post', operation_id: 'postAuthForgotPassword', summary: 'Initiate password reset (anti-enumeration)', tags: ['Auth'], scope: 'PUBLIC', permission: null, entitlement: null },
  { path: '/auth/reset-password', method: 'post', operation_id: 'postAuthResetPassword', summary: 'Complete password reset and revoke all active sessions', tags: ['Auth'], scope: 'PUBLIC', permission: null, entitlement: null },
  { path: '/me', method: 'get', operation_id: 'getMe', summary: 'Get current authenticated principal profile', tags: ['Auth'], scope: 'AUTH_ONLY', permission: null, entitlement: null },
  { path: '/me/mfa/enroll', method: 'post', operation_id: 'postMeMfaEnroll', summary: 'Enroll TOTP MFA factor', tags: ['Auth'], scope: 'AUTH_ONLY', permission: null, entitlement: null },
  { path: '/me/mfa/confirm', method: 'post', operation_id: 'postMeMfaConfirm', summary: 'Verify and activate enrolled TOTP MFA factor', tags: ['Auth'], scope: 'AUTH_ONLY', permission: null, entitlement: null },
  { path: '/me/organizations', method: 'get', operation_id: 'getMeOrganizations', summary: 'List authorized memberships, branches, and entitlements for current user', tags: ['Auth'], scope: 'AUTH_ONLY', permission: null, entitlement: null },
  { path: '/organizations', method: 'post', operation_id: 'postOrganizations', summary: 'Create organization with default branch, system roles, owner membership, and trial subscription', tags: ['Platform'], scope: 'AUTH_ONLY', permission: null, entitlement: null },
  { path: '/organizations/current', method: 'get', operation_id: 'getOrganizationsCurrent', summary: 'Get active organization and localization settings', tags: ['Platform'], scope: 'ORG_WIDE', permission: 'org.settings.read', entitlement: null },
  { path: '/organizations/current', method: 'patch', operation_id: 'patchOrganizationsCurrent', summary: 'Update active organization profile and localization settings', tags: ['Platform'], scope: 'ORG_WIDE', permission: 'org.settings.update', entitlement: null },
  { path: '/branches', method: 'get', operation_id: 'listBranches', summary: 'List branches permitted to caller', tags: ['Platform'], scope: 'ORG_WIDE', permission: 'org.branch.read', entitlement: null },
  { path: '/branches', method: 'post', operation_id: 'postBranches', summary: 'Create branch (checks limit.max_branches)', tags: ['Platform'], scope: 'ORG_WIDE', permission: 'org.branch.manage', entitlement: 'limit.max_branches' },
  { path: '/branches/{branchId}', method: 'patch', operation_id: 'patchBranchesByBranchId', summary: 'Update branch configuration', tags: ['Platform'], scope: 'BRANCH_SCOPED', permission: 'org.branch.manage', entitlement: null },
  { path: '/branches/{branchId}/departments', method: 'get', operation_id: 'listBranchesDepartments', summary: 'List departments under branch', tags: ['Platform'], scope: 'BRANCH_SCOPED', permission: 'org.department.read', entitlement: null },
  { path: '/branches/{branchId}/departments', method: 'post', operation_id: 'postBranchesDepartments', summary: 'Create department under branch', tags: ['Platform'], scope: 'BRANCH_SCOPED', permission: 'org.department.manage', entitlement: null },
  { path: '/departments/{id}', method: 'patch', operation_id: 'patchDepartmentsById', summary: 'Update or soft-delete department', tags: ['Platform'], scope: 'BRANCH_SCOPED', permission: 'org.department.manage', entitlement: null },
  { path: '/platform/access-grants', method: 'post', operation_id: 'postPlatformAccessGrants', summary: 'Create audited time-bound PlatformAdminAccessGrant (MFA required)', tags: ['Platform'], scope: 'PLATFORM_ADMIN', permission: 'platform.break_glass.manage', entitlement: null },
  { path: '/platform/access-grants/{id}/revoke', method: 'post', operation_id: 'postPlatformAccessGrantsRevoke', summary: 'Immediately revoke PlatformAdminAccessGrant', tags: ['Platform'], scope: 'PLATFORM_ADMIN', permission: 'platform.break_glass.manage', entitlement: null },
  { path: '/platform/organizations/{orgId}/diagnostics', method: 'get', operation_id: 'getPlatformOrganizationsDiagnostics', summary: 'Inspect tenant metadata under active break-glass grant (clinical content redacted)', tags: ['Platform'], scope: 'PLATFORM_ADMIN', permission: 'platform.diagnostics.read', entitlement: null },
  { path: '/memberships', method: 'get', operation_id: 'listMemberships', summary: 'List organization memberships, branch grants, and roles', tags: ['RBAC'], scope: 'ORG_WIDE', permission: 'org.membership.read', entitlement: null },
  { path: '/memberships/invite', method: 'post', operation_id: 'postMembershipsInvite', summary: 'Invite staff user to organization (checks limit.max_staff)', tags: ['RBAC'], scope: 'ORG_WIDE', permission: 'org.membership.manage', entitlement: 'limit.max_staff' },
  { path: '/memberships/{id}', method: 'patch', operation_id: 'patchMembershipsById', summary: 'Update membership status (SUSPENDED/REVOKED triggers immediate session invalidation)', tags: ['RBAC'], scope: 'ORG_WIDE', permission: 'org.membership.manage', entitlement: null },
  { path: '/memberships/{id}/branches', method: 'put', operation_id: 'putMembershipsBranches', summary: 'Set membership branchScopeMode and MembershipBranch grants', tags: ['RBAC'], scope: 'ORG_WIDE', permission: 'org.membership.manage', entitlement: null },
  { path: '/memberships/{id}/roles', method: 'put', operation_id: 'putMembershipsRoles', summary: 'Assign org-wide or branch-scoped MembershipRoles (anti-escalation enforced)', tags: ['RBAC'], scope: 'ORG_WIDE', permission: 'org.membership.manage', entitlement: null },
  { path: '/roles', method: 'get', operation_id: 'listRoles', summary: 'List system and custom organization roles', tags: ['RBAC'], scope: 'ORG_WIDE', permission: 'org.role.read', entitlement: null },
  { path: '/roles', method: 'post', operation_id: 'postRoles', summary: 'Create custom role (anti-escalation enforced)', tags: ['RBAC'], scope: 'ORG_WIDE', permission: 'org.role.manage', entitlement: null },
  { path: '/roles/{id}', method: 'patch', operation_id: 'patchRolesById', summary: 'Update custom role (rejects isSystem=true with 422 SYSTEM_ROLE_IMMUTABLE)', tags: ['RBAC'], scope: 'ORG_WIDE', permission: 'org.role.manage', entitlement: null },
  { path: '/permissions', method: 'get', operation_id: 'listPermissions', summary: 'List canonical platform permission catalog', tags: ['RBAC'], scope: 'ORG_WIDE', permission: 'org.role.read', entitlement: null },
  { path: '/subscription/current', method: 'get', operation_id: 'getSubscriptionCurrent', summary: 'Get current Subscription, Plan, and grace window status', tags: ['Subscriptions'], scope: 'ORG_WIDE', permission: 'org.billing.read', entitlement: null },
  { path: '/subscription/entitlements', method: 'get', operation_id: 'listSubscriptionEntitlements', summary: 'Get resolved OrganizationEntitlement map', tags: ['Subscriptions'], scope: 'ORG_WIDE', permission: null, entitlement: null },
  { path: '/subscription/usage', method: 'get', operation_id: 'getSubscriptionUsage', summary: 'Get current UsageRecord summary vs limits', tags: ['Subscriptions'], scope: 'ORG_WIDE', permission: 'org.billing.read', entitlement: null },
  { path: '/subscription/checkout', method: 'post', operation_id: 'postSubscriptionCheckout', summary: 'Start SaaS plan checkout', tags: ['Subscriptions'], scope: 'ORG_WIDE', permission: 'org.billing.manage', entitlement: null },
  { path: '/subscription/change-plan', method: 'post', operation_id: 'postSubscriptionChangePlan', summary: 'Upgrade or downgrade plan (retains read-only historical clinical/financial continuity)', tags: ['Subscriptions'], scope: 'ORG_WIDE', permission: 'org.billing.manage', entitlement: null },
  { path: '/files/upload-url', method: 'post', operation_id: 'postFilesUploadUrl', summary: 'Issue presigned S3 PUT upload URL (blocks unsafe MIME and blocks attaching new files to FINALIZED/AMENDED Encounters)', tags: ['Files'], scope: 'ORG_WIDE', permission: 'file.upload', entitlement: null },
  { path: '/files/{id}/confirm', method: 'post', operation_id: 'postFilesConfirm', summary: 'Confirm upload, set QUARANTINED, and enqueue magic-byte/malware/EXIF scan job', tags: ['Files'], scope: 'ORG_WIDE', permission: 'file.upload', entitlement: null },
  { path: '/files/{id}/download-url', method: 'get', operation_id: 'getFilesDownloadUrl', summary: 'Authorize resource access, audit clinical read, and return short-lived signed GET URL (60-300s)', tags: ['Files'], scope: 'ORG_READ_BRANCH_WRITE', permission: null, entitlement: null },
  { path: '/files/{id}', method: 'delete', operation_id: 'deleteFilesById', summary: 'Soft-delete FileAsset (blocked with 422 FINALIZED_FILE_LOCKED if attached to finalized record)', tags: ['Files'], scope: 'ORG_WIDE', permission: 'file.delete', entitlement: null },
  { path: '/catalogs/species', method: 'get', operation_id: 'listCatalogsSpecies', summary: 'List global Species catalog', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: null, entitlement: null },
  { path: '/catalogs/species/{speciesId}/breeds', method: 'get', operation_id: 'listCatalogsSpeciesBreeds', summary: 'List global Breeds for Species', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: null, entitlement: null },
  { path: '/catalogs/currencies', method: 'get', operation_id: 'listCatalogsCurrencies', summary: 'List ISO 4217 currencies and active exchange rates', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: null, entitlement: null },
  { path: '/catalogs/diagnoses', method: 'get', operation_id: 'listCatalogsDiagnoses', summary: 'Search global and organization-custom DiagnosisCatalog', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'clinical.catalog.read', entitlement: 'module.clinical' },
  { path: '/catalogs/diagnoses', method: 'post', operation_id: 'postCatalogsDiagnoses', summary: 'Create organization-custom DiagnosisCatalog entry', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'clinical.catalog.manage', entitlement: 'module.clinical' },
  { path: '/catalogs/observation-types', method: 'get', operation_id: 'listCatalogsObservationTypes', summary: 'List global and organization ObservationTypes', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'clinical.catalog.read', entitlement: 'module.clinical' },
  { path: '/catalogs/observation-types', method: 'post', operation_id: 'postCatalogsObservationTypes', summary: 'Create organization ObservationType', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'clinical.catalog.manage', entitlement: 'module.clinical' },
  { path: '/catalogs/procedures', method: 'get', operation_id: 'listCatalogsProcedures', summary: 'List ProcedureCatalog', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'clinical.catalog.read', entitlement: 'module.clinical' },
  { path: '/catalogs/procedures', method: 'post', operation_id: 'postCatalogsProcedures', summary: 'Create ProcedureCatalog entry', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'clinical.catalog.manage', entitlement: 'module.clinical' },
  { path: '/catalogs/services', method: 'get', operation_id: 'listCatalogsServices', summary: 'List Services (consultation, vaccination, grooming, surgery)', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'scheduling.catalog.read', entitlement: null },
  { path: '/catalogs/services', method: 'post', operation_id: 'postCatalogsServices', summary: 'Create Service', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'scheduling.catalog.manage', entitlement: null },
  { path: '/catalogs/resources', method: 'get', operation_id: 'listCatalogsResources', summary: 'List branch Resources (staff, exam rooms, OR, grooming stations, equipment)', tags: ['Catalogs'], scope: 'BRANCH_SCOPED', permission: 'scheduling.resource.read', entitlement: null },
  { path: '/catalogs/resources', method: 'post', operation_id: 'postCatalogsResources', summary: 'Create branch Resource', tags: ['Catalogs'], scope: 'BRANCH_SCOPED', permission: 'scheduling.resource.manage', entitlement: null },
  { path: '/catalogs/units-of-measure', method: 'get', operation_id: 'listCatalogsUnitsOfMeasure', summary: 'List UnitOfMeasure catalog', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'inventory.catalog.read', entitlement: 'module.inventory' },
  { path: '/catalogs/units-of-measure', method: 'post', operation_id: 'postCatalogsUnitsOfMeasure', summary: 'Create UnitOfMeasure', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'inventory.catalog.manage', entitlement: 'module.inventory' },
  { path: '/catalogs/product-categories', method: 'get', operation_id: 'listCatalogsProductCategories', summary: 'List ProductCategory hierarchy', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'inventory.catalog.read', entitlement: 'module.inventory' },
  { path: '/catalogs/product-categories', method: 'post', operation_id: 'postCatalogsProductCategories', summary: 'Create ProductCategory', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'inventory.catalog.manage', entitlement: 'module.inventory' },
  { path: '/catalogs/tax-rates', method: 'get', operation_id: 'listCatalogsTaxRates', summary: 'List effective-dated configurable TaxRates', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'finance.tax.read', entitlement: null },
  { path: '/catalogs/tax-rates', method: 'post', operation_id: 'postCatalogsTaxRates', summary: 'Create configurable TaxRate', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'finance.tax.manage', entitlement: null },
  { path: '/customers', method: 'get', operation_id: 'listCustomers', summary: 'Search customers (trigram indexed)', tags: ['Customers'], scope: 'ORG_WIDE', permission: 'customer.read', entitlement: null },
  { path: '/customers', method: 'post', operation_id: 'postCustomers', summary: 'Create customer profile', tags: ['Customers'], scope: 'ORG_WIDE', permission: 'customer.manage', entitlement: null },
  { path: '/customers/{id}', method: 'get', operation_id: 'getCustomersById', summary: 'Get customer detail', tags: ['Customers'], scope: 'ORG_WIDE', permission: 'customer.read', entitlement: null },
  { path: '/customers/{id}', method: 'patch', operation_id: 'patchCustomersById', summary: 'Update customer profile', tags: ['Customers'], scope: 'ORG_WIDE', permission: 'customer.manage', entitlement: null },
  { path: '/customers/{id}', method: 'delete', operation_id: 'deleteCustomersById', summary: 'Soft-delete customer (preserves historical clinical & financial FKs)', tags: ['Customers'], scope: 'ORG_WIDE', permission: 'customer.manage', entitlement: null },
  { path: '/customers/{id}/pseudonymize', method: 'post', operation_id: 'postCustomersPseudonymize', summary: 'Pseudonymize customer direct PII while retaining legal clinical/financial records', tags: ['Customers'], scope: 'ORG_WIDE', permission: 'customer.privacy.pseudonymize', entitlement: null },
  { path: '/customers/{id}/pets', method: 'get', operation_id: 'listCustomersPets', summary: 'List pets associated with customer', tags: ['Customers'], scope: 'ORG_WIDE', permission: 'patient.read', entitlement: null },
  { path: '/pets', method: 'get', operation_id: 'listPets', summary: 'Search patients across organization', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.read', entitlement: null },
  { path: '/pets', method: 'post', operation_id: 'postPets', summary: 'Register pet and effective-dated primary owner atomically', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.manage', entitlement: null },
  { path: '/pets/{id}', method: 'get', operation_id: 'getPetsById', summary: 'Get patient profile with persistent allergy/condition alerts and latest weight', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.read', entitlement: null },
  { path: '/pets/{id}', method: 'patch', operation_id: 'patchPetsById', summary: 'Update patient demographics', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.manage', entitlement: null },
  { path: '/pets/{id}', method: 'delete', operation_id: 'deletePetsById', summary: 'Soft-delete Pet profile (preserves clinical/financial history)', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.manage', entitlement: null },
  { path: '/pets/{id}/owners', method: 'post', operation_id: 'postPetsOwners', summary: 'Add or transfer effective-dated owner/caregiver (audited)', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.owner.manage', entitlement: null },
  { path: '/pets/{id}/allergies', method: 'get', operation_id: 'listPetsAllergies', summary: 'List pet allergies', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.read', entitlement: null },
  { path: '/pets/{id}/allergies', method: 'post', operation_id: 'postPetsAllergies', summary: 'Add pet allergy with explicit DataProvenance', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.manage', entitlement: null },
  { path: '/pets/{id}/conditions', method: 'get', operation_id: 'listPetsConditions', summary: 'List pet chronic/active conditions', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.read', entitlement: null },
  { path: '/pets/{id}/conditions', method: 'post', operation_id: 'postPetsConditions', summary: 'Record pet condition', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.manage', entitlement: null },
  { path: '/pets/{id}/weights', method: 'get', operation_id: 'listPetsWeights', summary: 'List pet weight history', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.read', entitlement: null },
  { path: '/pets/{id}/weights', method: 'post', operation_id: 'postPetsWeights', summary: 'Record pet weight (kg decimal string)', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.manage', entitlement: null },
  { path: '/pets/{id}/timeline', method: 'get', operation_id: 'getPetsTimeline', summary: 'Cross-branch chronological clinical & service timeline (audited in MedicalAccessLog)', tags: ['Patients'], scope: 'ORG_READ_BRANCH_WRITE', permission: 'patient.timeline.read', entitlement: null },
  { path: '/pets/{id}/vaccinations', method: 'get', operation_id: 'listPetsVaccinations', summary: 'Get pet vaccination history & due dates (cross-branch clinical continuity)', tags: ['Patients'], scope: 'ORG_READ_BRANCH_WRITE', permission: 'clinical.encounter.read', entitlement: 'module.clinical' },
  { path: '/resources/{id}/availability', method: 'get', operation_id: 'getResourcesAvailability', summary: 'Get ResourceAvailability schedule', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.resource.read', entitlement: null },
  { path: '/resources/{id}/availability', method: 'put', operation_id: 'putResourcesAvailability', summary: 'Replace ResourceAvailability windows', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.resource.manage', entitlement: null },
  { path: '/appointments', method: 'get', operation_id: 'listAppointments', summary: 'Search branch appointments', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.read', entitlement: null },
  { path: '/appointments', method: 'post', operation_id: 'postAppointments', summary: 'Book appointment (enforces btree_gist anti-overlap constraint)', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.manage', entitlement: null },
  { path: '/appointments/{id}', method: 'get', operation_id: 'getAppointmentsById', summary: 'Get appointment detail', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.read', entitlement: null },
  { path: '/appointments/{id}/check-in', method: 'post', operation_id: 'postAppointmentsCheckIn', summary: 'Check in patient and optionally issue QueueTicket', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.manage', entitlement: null },
  { path: '/appointments/{id}/reschedule', method: 'post', operation_id: 'postAppointmentsReschedule', summary: 'Reschedule appointment atomically with BookingChange audit', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.manage', entitlement: null },
  { path: '/appointments/{id}/cancel', method: 'post', operation_id: 'postAppointmentsCancel', summary: 'Cancel appointment and release AppointmentResource slots', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.manage', entitlement: null },
  { path: '/appointments/{id}/no-show', method: 'post', operation_id: 'postAppointmentsNoShow', summary: 'Mark appointment NO_SHOW and release resources', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.manage', entitlement: null },
  { path: '/appointments/{id}/complete', method: 'post', operation_id: 'postAppointmentsComplete', summary: 'Complete appointment', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.manage', entitlement: null },
  { path: '/queues', method: 'get', operation_id: 'listQueues', summary: 'List live branch QueueTickets for branch local date', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.read', entitlement: null },
  { path: '/queues', method: 'post', operation_id: 'postQueues', summary: 'Create walk-in QueueTicket', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.manage', entitlement: null },
  { path: '/queues/{id}/call', method: 'post', operation_id: 'postQueuesCall', summary: 'Call patient from queue', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.manage', entitlement: null },
  { path: '/queues/{id}/complete', method: 'post', operation_id: 'postQueuesComplete', summary: 'Complete queue ticket', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.manage', entitlement: null },
  { path: '/encounters', method: 'get', operation_id: 'listEncounters', summary: 'Search branch encounters', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.read', entitlement: 'module.clinical' },
  { path: '/encounters', method: 'post', operation_id: 'postEncounters', summary: 'Start clinical encounter (DRAFT)', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.draft', entitlement: 'module.clinical' },
  { path: '/pets/{petId}/encounters', method: 'get', operation_id: 'listPetsEncounters', summary: 'Cross-branch patient encounter history (MedicalAccessLog audited)', tags: ['Clinical'], scope: 'ORG_READ_BRANCH_WRITE', permission: 'clinical.encounter.read', entitlement: 'module.clinical' },
  { path: '/encounters/{id}', method: 'get', operation_id: 'getEncountersById', summary: 'Get encounter with SOAP, children, and chronological MedicalAmendments (MedicalAccessLog audited)', tags: ['Clinical'], scope: 'ORG_READ_BRANCH_WRITE', permission: 'clinical.encounter.read', entitlement: 'module.clinical' },
  { path: '/encounters/{id}/draft', method: 'patch', operation_id: 'patchEncountersDraft', summary: 'Update/autosave draft SOAP encounter (optimistic version lock; blocked post-finalization)', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.draft', entitlement: 'module.clinical' },
  { path: '/encounters/{id}/observations', method: 'post', operation_id: 'postEncountersObservations', summary: 'Add structured Observation to draft encounter', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.draft', entitlement: 'module.clinical' },
  { path: '/encounters/{id}/diagnoses', method: 'post', operation_id: 'postEncountersDiagnoses', summary: 'Add coded EncounterDiagnosis to draft encounter', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.draft', entitlement: 'module.clinical' },
  { path: '/encounters/{id}/treatment-plans', method: 'post', operation_id: 'postEncountersTreatmentPlans', summary: 'Add TreatmentPlan & items to draft encounter', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.draft', entitlement: 'module.clinical' },
  { path: '/encounters/{id}/procedures', method: 'post', operation_id: 'postEncountersProcedures', summary: 'Record ProcedureExecution on draft encounter', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.draft', entitlement: 'module.clinical' },
  { path: '/encounters/{id}/finalize', method: 'post', operation_id: 'postEncountersFinalize', summary: 'Atomically finalize Encounter, lock linked FileAssets, and emit encounter.finalized (requires Idempotency-Key & version)', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.finalize', entitlement: 'module.clinical' },
  { path: '/encounters/{id}/void', method: 'post', operation_id: 'postEncountersVoid', summary: 'Void draft encounter (strictly prohibited post-finalization)', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.finalize', entitlement: 'module.clinical' },
  { path: '/encounters/{id}/amendments', method: 'post', operation_id: 'postEncountersAmendments', summary: 'Append immutable MedicalAmendment to FINALIZED/AMENDED Encounter (requires Idempotency-Key)', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.amend', entitlement: 'module.clinical' },
  { path: '/vaccinations', method: 'post', operation_id: 'postVaccinations', summary: 'Record VaccinationRecord', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.vaccination.manage', entitlement: 'module.clinical' },
  { path: '/consents', method: 'post', operation_id: 'postConsents', summary: 'Generate Consent document from ConsentTemplate', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.consent.manage', entitlement: 'module.clinical' },
  { path: '/consents/{id}/sign', method: 'post', operation_id: 'postConsentsSign', summary: 'Record append-only ConsentSignature', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.consent.manage', entitlement: 'module.clinical' },
  { path: '/referrals', method: 'post', operation_id: 'postReferrals', summary: 'Issue clinical Referral', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.document.manage', entitlement: 'module.clinical' },
  { path: '/discharge-summaries', method: 'post', operation_id: 'postDischargeSummaries', summary: 'Create or finalize DischargeSummary', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.document.manage', entitlement: 'module.clinical' },
  { path: '/pharmacy/drug-profiles', method: 'get', operation_id: 'listPharmacyDrugProfiles', summary: 'List DrugProfiles', tags: ['Pharmacy'], scope: 'ORG_WIDE', permission: 'pharmacy.prescription.read', entitlement: 'module.pharmacy' },
  { path: '/pharmacy/drug-profiles', method: 'post', operation_id: 'postPharmacyDrugProfiles', summary: 'Create DrugProfile for drug Product', tags: ['Pharmacy'], scope: 'ORG_WIDE', permission: 'pharmacy.catalog.manage', entitlement: 'module.pharmacy' },
  { path: '/prescriptions', method: 'get', operation_id: 'listPrescriptions', summary: 'List branch prescriptions (Pharmacy Workbench)', tags: ['Pharmacy'], scope: 'BRANCH_SCOPED', permission: 'pharmacy.prescription.read', entitlement: 'module.pharmacy' },
  { path: '/prescriptions', method: 'post', operation_id: 'postPrescriptions', summary: 'Create clinical Prescription (DRAFT; never deducts stock)', tags: ['Pharmacy'], scope: 'BRANCH_SCOPED', permission: 'pharmacy.prescription.create', entitlement: 'module.pharmacy' },
  { path: '/prescriptions/{id}', method: 'get', operation_id: 'getPrescriptionsById', summary: 'Get prescription detail with remaining dispensable quantities (MedicalAccessLog audited)', tags: ['Pharmacy'], scope: 'ORG_READ_BRANCH_WRITE', permission: 'pharmacy.prescription.read', entitlement: 'module.pharmacy' },
  { path: '/prescriptions/{id}/review', method: 'post', operation_id: 'postPrescriptionsReview', summary: 'Review and authorize Prescription (DRAFT/PENDING_REVIEW -> AUTHORIZED)', tags: ['Pharmacy'], scope: 'BRANCH_SCOPED', permission: 'pharmacy.prescription.authorize', entitlement: 'module.pharmacy' },
  { path: '/prescriptions/{id}/cancel', method: 'post', operation_id: 'postPrescriptionsCancel', summary: 'Cancel undisbursed prescription', tags: ['Pharmacy'], scope: 'BRANCH_SCOPED', permission: 'pharmacy.prescription.create', entitlement: 'module.pharmacy' },
  { path: '/prescriptions/{id}/dispensings', method: 'post', operation_id: 'postPrescriptionsDispensings', summary: 'Create Dispensing(DRAFT) specifying fulfillment warehouse, variants, and FEFO batches', tags: ['Pharmacy'], scope: 'BRANCH_SCOPED', permission: 'pharmacy.dispensing.create', entitlement: 'module.pharmacy' },
  { path: '/dispensings/{id}/confirm', method: 'post', operation_id: 'postDispensingsConfirm', summary: 'Atomically confirm dispensing, deduct inventory ledger + sync balance, update prescription', tags: ['Pharmacy'], scope: 'BRANCH_SCOPED', permission: 'pharmacy.dispensing.confirm', entitlement: 'module.pharmacy' },
  { path: '/dispensings/{id}/cancel', method: 'post', operation_id: 'postDispensingsCancel', summary: 'Cancel DRAFT Dispensing only (CONFIRMED dispensings are immutable; post-confirm returns use StockMovement(RETURN) + CreditNote/Refund)', tags: ['Pharmacy'], scope: 'BRANCH_SCOPED', permission: 'pharmacy.dispensing.create', entitlement: 'module.pharmacy' },
  { path: '/medication-administrations', method: 'post', operation_id: 'postMedicationAdministrations', summary: 'Record actual patient MedicationAdministration (deducts ward stock if sourceWarehouseId supplied)', tags: ['Pharmacy'], scope: 'BRANCH_SCOPED', permission: 'clinical.medication.administer', entitlement: 'module.pharmacy' },
  { path: '/drug-batches', method: 'get', operation_id: 'listDrugBatches', summary: 'Search active non-recalled drug batches sorted FEFO (expiresAt ASC)', tags: ['Pharmacy'], scope: 'BRANCH_SCOPED', permission: 'pharmacy.dispensing.create', entitlement: 'module.pharmacy' },
  { path: '/pharmacy/expiry-report', method: 'get', operation_id: 'getPharmacyExpiryReport', summary: 'List batches expiring within N days', tags: ['Pharmacy'], scope: 'BRANCH_SCOPED', permission: 'pharmacy.dispensing.create', entitlement: 'module.pharmacy' },
  { path: '/pharmacy/controlled-logs', method: 'get', operation_id: 'listPharmacyControlledLogs', summary: 'Read append-only ControlledMedicineLog register', tags: ['Pharmacy'], scope: 'BRANCH_SCOPED', permission: 'pharmacy.controlled.read', entitlement: 'module.pharmacy' },
  { path: '/pharmacy/recalls', method: 'get', operation_id: 'listPharmacyRecalls', summary: 'List MedicationRecalls', tags: ['Pharmacy'], scope: 'ORG_WIDE', permission: 'pharmacy.prescription.read', entitlement: 'module.pharmacy' },
  { path: '/pharmacy/recalls', method: 'post', operation_id: 'postPharmacyRecalls', summary: 'Issue MedicationRecall and flag ProductBatch.isRecalled=true', tags: ['Pharmacy'], scope: 'ORG_WIDE', permission: 'pharmacy.recall.manage', entitlement: 'module.pharmacy' },
  { path: '/products', method: 'get', operation_id: 'listProducts', summary: 'Search Products and Variants (trigram indexed)', tags: ['Inventory'], scope: 'ORG_WIDE', permission: 'inventory.catalog.read', entitlement: 'module.inventory' },
  { path: '/products', method: 'post', operation_id: 'postProducts', summary: 'Create Product and initial ProductVariants', tags: ['Inventory'], scope: 'ORG_WIDE', permission: 'inventory.catalog.manage', entitlement: 'module.inventory' },
  { path: '/warehouses', method: 'get', operation_id: 'listWarehouses', summary: 'List permitted branch and central warehouses', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.stock.read', entitlement: 'module.inventory' },
  { path: '/warehouses', method: 'post', operation_id: 'postWarehouses', summary: 'Create branch or central warehouse', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.warehouse.manage', entitlement: 'module.inventory' },
  { path: '/inventory/balances', method: 'get', operation_id: 'listInventoryBalances', summary: 'Read synchronous StockBalance projections', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.stock.read', entitlement: 'module.inventory' },
  { path: '/inventory/movements', method: 'get', operation_id: 'listInventoryMovements', summary: 'Read append-only StockMovement ledger', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.stock.read', entitlement: 'module.inventory' },
  { path: '/inventory/adjustments', method: 'post', operation_id: 'postInventoryAdjustments', summary: 'Post compensating StockMovement (OPENING/ADJUSTMENT/WASTAGE/RETURN) + sync StockBalance', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.movement.adjust', entitlement: 'module.inventory' },
  { path: '/stock-counts', method: 'get', operation_id: 'listStockCounts', summary: 'List StockCount (stock opname) sessions', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.count.execute', entitlement: 'module.inventory' },
  { path: '/stock-counts', method: 'post', operation_id: 'postStockCounts', summary: 'Start StockCount session (honors blindStockOpname setting)', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.count.execute', entitlement: 'module.inventory' },
  { path: '/stock-counts/{id}', method: 'get', operation_id: 'getStockCountsById', summary: 'Get StockCount detail (omits systemQuantity/variance while blind count in DRAFT/IN_PROGRESS)', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.count.execute', entitlement: 'module.inventory' },
  { path: '/stock-counts/{id}/submit', method: 'post', operation_id: 'postStockCountsSubmit', summary: 'Submit physical counts for discrepancy approval', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.count.execute', entitlement: 'module.inventory' },
  { path: '/stock-counts/{id}/approve', method: 'post', operation_id: 'postStockCountsApprove', summary: 'Approve StockCount and atomically post compensating ADJUSTMENT movements', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.count.approve', entitlement: 'module.inventory' },
  { path: '/stock-transfers', method: 'get', operation_id: 'listStockTransfers', summary: 'List inter-warehouse StockTransfers', tags: ['Inventory'], scope: 'CENTRAL_INVENTORY', permission: 'inventory.transfer.manage', entitlement: 'module.inventory' },
  { path: '/stock-transfers', method: 'post', operation_id: 'postStockTransfers', summary: 'Create StockTransfer(DRAFT)', tags: ['Inventory'], scope: 'CENTRAL_INVENTORY', permission: 'inventory.transfer.manage', entitlement: 'module.inventory' },
  { path: '/stock-transfers/{id}/ship', method: 'post', operation_id: 'postStockTransfersShip', summary: 'Ship StockTransfer and post TRANSFER_OUT movements', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.transfer.manage', entitlement: 'module.inventory' },
  { path: '/stock-transfers/{id}/receive', method: 'post', operation_id: 'postStockTransfersReceive', summary: 'Receive StockTransfer and post TRANSFER_IN movements (+ discrepancy notes)', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.transfer.manage', entitlement: 'module.inventory' },
  { path: '/suppliers', method: 'get', operation_id: 'listSuppliers', summary: 'Search Suppliers', tags: ['Procurement'], scope: 'ORG_WIDE', permission: 'procurement.supplier.manage', entitlement: 'module.procurement' },
  { path: '/suppliers', method: 'post', operation_id: 'postSuppliers', summary: 'Create Supplier', tags: ['Procurement'], scope: 'ORG_WIDE', permission: 'procurement.supplier.manage', entitlement: 'module.procurement' },
  { path: '/purchase-orders', method: 'get', operation_id: 'listPurchaseOrders', summary: 'List branch PurchaseOrders', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.po.manage', entitlement: 'module.procurement' },
  { path: '/purchase-orders', method: 'post', operation_id: 'postPurchaseOrders', summary: 'Create PurchaseOrder(DRAFT)', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.po.manage', entitlement: 'module.procurement' },
  { path: '/purchase-orders/{id}/submit', method: 'post', operation_id: 'postPurchaseOrdersSubmit', summary: 'Submit PurchaseOrder for approval', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.po.manage', entitlement: 'module.procurement' },
  { path: '/purchase-orders/{id}/approve', method: 'post', operation_id: 'postPurchaseOrdersApprove', summary: 'Approve PurchaseOrder', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.po.approve', entitlement: 'module.procurement' },
  { path: '/purchase-orders/{id}/send', method: 'post', operation_id: 'postPurchaseOrdersSend', summary: 'Mark approved PO as SENT_TO_SUPPLIER', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.po.manage', entitlement: 'module.procurement' },
  { path: '/purchase-orders/{id}/receive', method: 'post', operation_id: 'postPurchaseOrdersReceive', summary: 'Receive goods (creates GoodsReceipt, upserts ProductBatch, posts PURCHASE_RECEIPT stock)', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.receive', entitlement: 'module.procurement' },
  { path: '/wards', method: 'get', operation_id: 'listWards', summary: 'List branch clinical Wards, Rooms, and Beds', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.admission.read', entitlement: 'module.hospital' },
  { path: '/wards', method: 'post', operation_id: 'postWards', summary: 'Create clinical Ward (with optional isIsolation flag)', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.facility.manage', entitlement: 'module.hospital' },
  { path: '/admissions', method: 'get', operation_id: 'listAdmissions', summary: 'List branch inpatient Admissions (Ward Board)', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.admission.read', entitlement: 'module.hospital' },
  { path: '/admissions', method: 'post', operation_id: 'postAdmissions', summary: 'Admit inpatient (optional initial BedAssignment + patient.admitted event)', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.admission.manage', entitlement: 'module.hospital' },
  { path: '/admissions/{id}/bed-assignments', method: 'post', operation_id: 'postAdmissionsBedAssignments', summary: 'Atomically assign or transfer inpatient Bed (validates active Ward/Room/Bed and enforces partial unique occupancy)', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.admission.manage', entitlement: 'module.hospital' },
  { path: '/admissions/{id}/monitorings', method: 'post', operation_id: 'postAdmissionsMonitorings', summary: 'Append PatientMonitoring observation', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.care.record', entitlement: 'module.hospital' },
  { path: '/admissions/{id}/handovers', method: 'post', operation_id: 'postAdmissionsHandovers', summary: 'Append shift Handover record', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.care.record', entitlement: 'module.hospital' },
  { path: '/admissions/{id}/discharge', method: 'post', operation_id: 'postAdmissionsDischarge', summary: 'Complete inpatient Admission (DISCHARGED, TRANSFERRED, or DECEASED), atomically release active BedAssignment, and emit patient.discharged', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.admission.manage', entitlement: 'module.hospital' },
  { path: '/emergency-cases', method: 'get', operation_id: 'listEmergencyCases', summary: 'List active emergency cases', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.admission.read', entitlement: 'module.hospital' },
  { path: '/emergency-cases', method: 'post', operation_id: 'postEmergencyCases', summary: 'Register EmergencyCase with initial triage', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.admission.manage', entitlement: 'module.hospital' },
  { path: '/surgeries', method: 'get', operation_id: 'listSurgeries', summary: 'List branch Surgeries', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.read', entitlement: 'module.surgery' },
  { path: '/surgeries', method: 'post', operation_id: 'postSurgeries', summary: 'Schedule Surgery', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.manage', entitlement: 'module.surgery' },
  { path: '/surgeries/{id}/consents', method: 'post', operation_id: 'postSurgeriesConsents', summary: 'Link signed Consent to Surgery', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.manage', entitlement: 'module.surgery' },
  { path: '/surgeries/{id}/checklists', method: 'post', operation_id: 'postSurgeriesChecklists', summary: 'Record SurgeryChecklist phase (PRE_OP/SIGN_IN/TIME_OUT/SIGN_OUT)', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.manage', entitlement: 'module.surgery' },
  { path: '/surgeries/{id}/start', method: 'post', operation_id: 'postSurgeriesStart', summary: 'Start Surgery (verifies configured pre-op consent & checklist gates)', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.operate', entitlement: 'module.surgery' },
  { path: '/surgeries/{id}/materials', method: 'post', operation_id: 'postSurgeriesMaterials', summary: 'Record SurgeryMaterialUsage and post StockMovement(CONSUMPTION)', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.operate', entitlement: 'module.surgery' },
  { path: '/surgeries/{id}/complete', method: 'post', operation_id: 'postSurgeriesComplete', summary: 'Complete Surgery and atomically freeze AnesthesiaRecord.finalizedAt, SurgicalNote.finalizedAt, and surgical FileAssets', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.operate', entitlement: 'module.surgery' },
  { path: '/cash-sessions', method: 'get', operation_id: 'listCashSessions', summary: 'List branch CashSessions', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'pos.session.manage', entitlement: 'module.pos' },
  { path: '/cash-sessions', method: 'post', operation_id: 'postCashSessions', summary: 'Open cashier shift CashSession', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'pos.session.manage', entitlement: 'module.pos' },
  { path: '/cash-sessions/{id}/close', method: 'post', operation_id: 'postCashSessionsClose', summary: 'Close CashSession with counted cash variance reconciliation', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'pos.session.manage', entitlement: 'module.pos' },
  { path: '/sales', method: 'post', operation_id: 'postSales', summary: 'Create POS Sale(DRAFT)', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'pos.sale.execute', entitlement: 'module.pos' },
  { path: '/sales', method: 'get', operation_id: 'listSales', summary: 'List retail POS Sales for active branch', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'pos.sale.execute', entitlement: 'module.pos' },
  { path: '/sales/{id}/complete', method: 'post', operation_id: 'postSalesComplete', summary: 'Atomically complete POS Sale (deduct stock, issue Invoice, record Payment & CashMovement)', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'pos.sale.execute', entitlement: 'module.pos' },
  { path: '/invoices', method: 'get', operation_id: 'listInvoices', summary: 'Search branch Invoices', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.invoice.read', entitlement: null },
  { path: '/invoices', method: 'post', operation_id: 'postInvoices', summary: 'Create draft Invoice with server-computed taxes and totals', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.invoice.manage', entitlement: null },
  { path: '/invoices/{id}', method: 'get', operation_id: 'getInvoicesById', summary: 'Get Invoice detail with lines, allocations, and credit notes', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.invoice.read', entitlement: null },
  { path: '/invoices/{id}', method: 'patch', operation_id: 'patchInvoicesById', summary: 'Update DRAFT Invoice lines/notes (blocked after ISSUED; version-locked)', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.invoice.manage', entitlement: null },
  { path: '/invoices/{id}/issue', method: 'post', operation_id: 'postInvoicesIssue', summary: 'Issue Invoice (DocumentSequence number, isActiveClaim anti-double-billing, invoice.issued)', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.invoice.manage', entitlement: null },
  { path: '/invoices/{id}/void', method: 'post', operation_id: 'postInvoicesVoid', summary: 'Void unpaid issued Invoice and release InvoiceLine.isActiveClaim=false', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.invoice.void', entitlement: null },
  { path: '/payments', method: 'post', operation_id: 'postPayments', summary: 'Record Payment with split allocations (sync SUCCEEDED for cashier methods + CashMovement(SALE_PAYMENT); async PENDING for gateway settled via webhook)', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.payment.record', entitlement: null },
  { path: '/credit-notes', method: 'post', operation_id: 'postCreditNotes', summary: 'Create CreditNote linked to issued Invoice', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.credit_note.issue', entitlement: null },
  { path: '/credit-notes/{id}/issue', method: 'post', operation_id: 'postCreditNotesIssue', summary: 'Issue CreditNote and update Invoice.amountCredited', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.credit_note.issue', entitlement: null },
  { path: '/payments/{id}/refunds', method: 'post', operation_id: 'postPaymentsRefunds', summary: 'Create Payment Refund (cash refunds require OPEN CashSession + CashMovement(REFUND_PAYOUT); subject to ApprovalWorkflow if configured)', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.refund.manage', entitlement: null },
  { path: '/expenses', method: 'get', operation_id: 'listExpenses', summary: 'List branch operational Expenses', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.invoice.read', entitlement: null },
  { path: '/expenses', method: 'post', operation_id: 'postExpenses', summary: 'Record branch Expense', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.payment.record', entitlement: null },
  { path: '/webhooks/payments/{provider}', method: 'post', operation_id: 'postWebhooksPaymentsByProvider', summary: 'Inbound payment gateway webhook (raw-body HMAC + unique PaymentWebhookEvent deduplication)', tags: ['Finance'], scope: 'PUBLIC', permission: null, entitlement: null },
  { path: '/grooming-bookings', method: 'get', operation_id: 'listGroomingBookings', summary: 'List branch GroomingBookings', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'grooming.manage', entitlement: 'module.grooming' },
  { path: '/grooming-bookings', method: 'post', operation_id: 'postGroomingBookings', summary: 'Create GroomingBooking', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'grooming.manage', entitlement: 'module.grooming' },
  { path: '/boarding-rooms', method: 'get', operation_id: 'listBoardingRooms', summary: 'List commercial BoardingFacilityRooms (isolated from Hospital clinical Wards)', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'boarding.manage', entitlement: 'module.boarding' },
  { path: '/boarding-rooms', method: 'post', operation_id: 'postBoardingRooms', summary: 'Create BoardingFacilityRoom', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'boarding.manage', entitlement: 'module.boarding' },
  { path: '/boarding-reservations', method: 'get', operation_id: 'listBoardingReservations', summary: 'List BoardingReservations', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'boarding.manage', entitlement: 'module.boarding' },
  { path: '/boarding-reservations', method: 'post', operation_id: 'postBoardingReservations', summary: 'Create BoardingReservation', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'boarding.manage', entitlement: 'module.boarding' },
  { path: '/boarding-reservations/{id}/check-in', method: 'post', operation_id: 'postBoardingReservationsCheckIn', summary: 'Check in BoardingStay (enforces partial unique active room index)', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'boarding.manage', entitlement: 'module.boarding' },
  { path: '/boarding-stays/{id}/daily-logs', method: 'post', operation_id: 'postBoardingStaysDailyLogs', summary: 'Record BoardingDailyLog update', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'boarding.manage', entitlement: 'module.boarding' },
  { path: '/boarding-stays/{id}/check-out', method: 'post', operation_id: 'postBoardingStaysCheckOut', summary: 'Check out BoardingStay and release facility room', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'boarding.manage', entitlement: 'module.boarding' },
  { path: '/approvals', method: 'get', operation_id: 'listApprovals', summary: 'List pending ApprovalRequests for caller\'s roles', tags: ['Governance'], scope: 'ORG_WIDE', permission: 'governance.approval.read', entitlement: null },
  { path: '/approvals/{id}/approve', method: 'post', operation_id: 'postApprovalsApprove', summary: 'Approve pending ApprovalRequest step', tags: ['Governance'], scope: 'ORG_WIDE', permission: 'governance.approval.act', entitlement: null },
  { path: '/approvals/{id}/reject', method: 'post', operation_id: 'postApprovalsReject', summary: 'Reject pending ApprovalRequest', tags: ['Governance'], scope: 'ORG_WIDE', permission: 'governance.approval.act', entitlement: null },
  { path: '/audit-logs', method: 'get', operation_id: 'listAuditLogs', summary: 'Search append-only AuditLog trail', tags: ['Governance'], scope: 'ORG_WIDE', permission: 'governance.audit.read', entitlement: null },
  { path: '/medical-access-logs', method: 'get', operation_id: 'listMedicalAccessLogs', summary: 'Search append-only MedicalAccessLog clinical read-audit trail', tags: ['Governance'], scope: 'ORG_WIDE', permission: 'governance.medical_audit.read', entitlement: null },
  { path: '/clinical-incidents', method: 'get', operation_id: 'listClinicalIncidents', summary: 'List ClinicalIncidents', tags: ['Governance'], scope: 'BRANCH_SCOPED', permission: 'governance.incident.manage', entitlement: null },
  { path: '/clinical-incidents', method: 'post', operation_id: 'postClinicalIncidents', summary: 'Report ClinicalIncident', tags: ['Governance'], scope: 'BRANCH_SCOPED', permission: 'governance.incident.manage', entitlement: null },
  { path: '/notifications', method: 'get', operation_id: 'listNotifications', summary: 'List current user\'s in-app NotificationDeliveries', tags: ['Notifications'], scope: 'ORG_WIDE', permission: null, entitlement: null },
  { path: '/notification-preferences', method: 'get', operation_id: 'listNotificationPreferences', summary: 'Get current user\'s NotificationPreferences', tags: ['Notifications'], scope: 'ORG_WIDE', permission: null, entitlement: null },
  { path: '/notification-preferences', method: 'patch', operation_id: 'patchNotificationPreferences', summary: 'Update current user\'s NotificationPreferences', tags: ['Notifications'], scope: 'ORG_WIDE', permission: null, entitlement: null },
  { path: '/webhook-endpoints', method: 'get', operation_id: 'listWebhookEndpoints', summary: 'List outbound WebhookEndpoints', tags: ['Webhooks'], scope: 'ORG_WIDE', permission: 'integration.webhook.manage', entitlement: 'module.webhooks' },
  { path: '/webhook-endpoints', method: 'post', operation_id: 'postWebhookEndpoints', summary: 'Register HTTPS outbound WebhookEndpoint (enforces SSRF IP blocklist)', tags: ['Webhooks'], scope: 'ORG_WIDE', permission: 'integration.webhook.manage', entitlement: 'module.webhooks' },
  { path: '/webhook-endpoints/{id}/deliveries', method: 'get', operation_id: 'listWebhookEndpointsDeliveries', summary: 'Inspect append-only outbound WebhookDelivery attempts', tags: ['Webhooks'], scope: 'ORG_WIDE', permission: 'integration.webhook.manage', entitlement: 'module.webhooks' },
  { path: '/catalogs/procedures/{id}', method: 'patch', operation_id: 'patchCatalogsProceduresById', summary: 'Update ProcedureCatalog item', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'clinical.catalog.manage', entitlement: 'module.clinical' },
  { path: '/catalogs/services/{id}', method: 'patch', operation_id: 'patchCatalogsServicesById', summary: 'Update ServiceCatalog item', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'scheduling.catalog.manage', entitlement: null },
  { path: '/catalogs/resources/{id}', method: 'patch', operation_id: 'patchCatalogsResourcesById', summary: 'Update branch Resource', tags: ['Catalogs'], scope: 'BRANCH_SCOPED', permission: 'scheduling.resource.manage', entitlement: null },
  { path: '/catalogs/product-categories/{id}', method: 'patch', operation_id: 'patchCatalogsProductCategoriesById', summary: 'Update ProductCategory', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'inventory.catalog.manage', entitlement: 'module.inventory' },
  { path: '/catalogs/tax-rates/{id}', method: 'patch', operation_id: 'patchCatalogsTaxRatesById', summary: 'Update effective-dated TaxRate', tags: ['Catalogs'], scope: 'ORG_WIDE', permission: 'finance.tax.manage', entitlement: null },
  { path: '/pets/{id}/owners/{ownerId}', method: 'patch', operation_id: 'patchPetsOwnersByOwnerId', summary: 'Update effective-dated PetOwner assignment or end ownership (audited)', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.owner.manage', entitlement: null },
  { path: '/pets/{id}/allergies/{allergyId}', method: 'patch', operation_id: 'patchPetsAllergiesByAllergyId', summary: 'Update PetAllergy status, severity, or clinician verification provenance', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.manage', entitlement: null },
  { path: '/pets/{id}/conditions/{conditionId}', method: 'patch', operation_id: 'patchPetsConditionsByConditionId', summary: 'Update PetCondition status or resolved date', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.manage', entitlement: null },
  { path: '/pets/{id}/identifications', method: 'get', operation_id: 'listPetsIdentifications', summary: 'List PetIdentifications (microchips, tags, passports)', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.read', entitlement: null },
  { path: '/pets/{id}/identifications', method: 'post', operation_id: 'postPetsIdentifications', summary: 'Add PetIdentification record', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.manage', entitlement: null },
  { path: '/pets/{id}/photos', method: 'post', operation_id: 'postPetsPhotos', summary: 'Link READY FileAsset as PetPhoto', tags: ['Patients'], scope: 'ORG_WIDE', permission: 'patient.manage', entitlement: null },
  { path: '/appointments/{id}/confirm', method: 'post', operation_id: 'postAppointmentsConfirm', summary: 'Confirm PENDING Appointment (version-locked)', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.manage', entitlement: null },
  { path: '/queues/{id}/start', method: 'post', operation_id: 'postQueuesStart', summary: 'Start service on CALLED QueueTicket (CALLED -> IN_SERVICE)', tags: ['Scheduling'], scope: 'BRANCH_SCOPED', permission: 'scheduling.appointment.manage', entitlement: null },
  { path: '/encounters/{id}/treatment-plans/{planId}', method: 'patch', operation_id: 'patchEncountersTreatmentPlansByPlanId', summary: 'Update TreatmentPlan while Encounter is unfinalized (blocked post-finalization)', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.draft', entitlement: 'module.clinical' },
  { path: '/encounters/{id}/submit-review', method: 'post', operation_id: 'postEncountersSubmitReview', summary: 'Submit Encounter draft for supervising veterinarian review (IN_PROGRESS -> PENDING_REVIEW)', tags: ['Clinical'], scope: 'BRANCH_SCOPED', permission: 'clinical.encounter.draft', entitlement: 'module.clinical' },
  { path: '/consents/{id}', method: 'get', operation_id: 'getConsentsById', summary: 'Get Consent record and append-only ConsentSignatures (MedicalAccessLog)', tags: ['Clinical'], scope: 'ORG_READ_BRANCH_WRITE', permission: 'clinical.encounter.read', entitlement: 'module.clinical' },
  { path: '/referrals/{id}', method: 'get', operation_id: 'getReferralsById', summary: 'Get clinical Referral document (MedicalAccessLog)', tags: ['Clinical'], scope: 'ORG_READ_BRANCH_WRITE', permission: 'clinical.encounter.read', entitlement: 'module.clinical' },
  { path: '/discharge-summaries/{id}', method: 'get', operation_id: 'getDischargeSummariesById', summary: 'Get DischargeSummary document (MedicalAccessLog)', tags: ['Clinical'], scope: 'ORG_READ_BRANCH_WRITE', permission: 'clinical.encounter.read', entitlement: 'module.clinical' },
  { path: '/pharmacy/drug-profiles/{id}', method: 'patch', operation_id: 'patchPharmacyDrugProfilesById', summary: 'Update DrugProfile metadata', tags: ['Pharmacy'], scope: 'ORG_WIDE', permission: 'pharmacy.catalog.manage', entitlement: 'module.pharmacy' },
  { path: '/pharmacy/drug-interactions', method: 'post', operation_id: 'postPharmacyDrugInteractions', summary: 'Create DrugInteractionRule pair for organization warning checks', tags: ['Pharmacy'], scope: 'ORG_WIDE', permission: 'pharmacy.catalog.manage', entitlement: 'module.pharmacy' },
  { path: '/products/{id}', method: 'get', operation_id: 'getProductsById', summary: 'Get Product detail with ProductVariants and DrugProfile if applicable', tags: ['Inventory'], scope: 'ORG_WIDE', permission: 'inventory.catalog.read', entitlement: 'module.inventory' },
  { path: '/products/{id}', method: 'patch', operation_id: 'patchProductsById', summary: 'Update Product metadata', tags: ['Inventory'], scope: 'ORG_WIDE', permission: 'inventory.catalog.manage', entitlement: 'module.inventory' },
  { path: '/products/{id}/variants', method: 'post', operation_id: 'postProductsVariants', summary: 'Create ProductVariant under Product', tags: ['Inventory'], scope: 'ORG_WIDE', permission: 'inventory.catalog.manage', entitlement: 'module.inventory' },
  { path: '/product-variants/{id}', method: 'patch', operation_id: 'patchProductVariantsById', summary: 'Update ProductVariant pricing, barcode, or reorderLevel', tags: ['Inventory'], scope: 'ORG_WIDE', permission: 'inventory.catalog.manage', entitlement: 'module.inventory' },
  { path: '/warehouses/{id}', method: 'patch', operation_id: 'patchWarehousesById', summary: 'Update Warehouse settings', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.warehouse.manage', entitlement: 'module.inventory' },
  { path: '/warehouses/{id}/locations', method: 'post', operation_id: 'postWarehousesLocations', summary: 'Create WarehouseLocation bin/shelf', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.warehouse.manage', entitlement: 'module.inventory' },
  { path: '/stock-counts/{id}/lines', method: 'patch', operation_id: 'patchStockCountsLines', summary: 'Record physical counted quantities on StockCountLines (version-locked)', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.count.execute', entitlement: 'module.inventory' },
  { path: '/stock-transfers/{id}/submit', method: 'post', operation_id: 'postStockTransfersSubmit', summary: 'Submit DRAFT StockTransfer for approval (version-locked)', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.transfer.manage', entitlement: 'module.inventory' },
  { path: '/stock-transfers/{id}/approve', method: 'post', operation_id: 'postStockTransfersApprove', summary: 'Approve SUBMITTED StockTransfer (version-locked)', tags: ['Inventory'], scope: 'BRANCH_SCOPED', permission: 'inventory.transfer.manage', entitlement: 'module.inventory' },
  { path: '/suppliers/{id}', method: 'patch', operation_id: 'patchSuppliersById', summary: 'Update Supplier profile', tags: ['Procurement'], scope: 'ORG_WIDE', permission: 'procurement.supplier.manage', entitlement: 'module.procurement' },
  { path: '/purchase-orders/{id}', method: 'get', operation_id: 'getPurchaseOrdersById', summary: 'Get PurchaseOrder details with lines and linked GoodsReceipts', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.po.manage', entitlement: 'module.procurement' },
  { path: '/purchase-orders/{id}/cancel', method: 'post', operation_id: 'postPurchaseOrdersCancel', summary: 'Cancel unreceived PurchaseOrder (version-locked)', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.po.manage', entitlement: 'module.procurement' },
  { path: '/goods-receipts', method: 'get', operation_id: 'listGoodsReceipts', summary: 'List GoodsReceipts for active branch', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.receive', entitlement: 'module.procurement' },
  { path: '/goods-receipts/{id}', method: 'get', operation_id: 'getGoodsReceiptsById', summary: 'Get GoodsReceipt detail with received batches and stock movement references', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.receive', entitlement: 'module.procurement' },
  { path: '/supplier-returns', method: 'post', operation_id: 'postSupplierReturns', summary: 'Create DRAFT SupplierReturn', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.receive', entitlement: 'module.procurement' },
  { path: '/supplier-returns/{id}/ship', method: 'post', operation_id: 'postSupplierReturnsShip', summary: 'Ship SupplierReturn and post negative StockMovement(RETURN) atomically', tags: ['Procurement'], scope: 'BRANCH_SCOPED', permission: 'procurement.receive', entitlement: 'module.procurement' },
  { path: '/wards/{wardId}/rooms', method: 'post', operation_id: 'postWardsRooms', summary: 'Create Room inside clinical Ward', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.facility.manage', entitlement: 'module.hospital' },
  { path: '/rooms/{roomId}/beds', method: 'post', operation_id: 'postRoomsBeds', summary: 'Create clinical Bed inside Room', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.facility.manage', entitlement: 'module.hospital' },
  { path: '/beds/{id}', method: 'patch', operation_id: 'patchBedsById', summary: 'Update clinical Bed dailyRate or active flag', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.facility.manage', entitlement: 'module.hospital' },
  { path: '/admissions/{id}', method: 'get', operation_id: 'getAdmissionsById', summary: 'Get Admission detail including active BedAssignment, monitorings, and care records (MedicalAccessLog)', tags: ['Hospital'], scope: 'ORG_READ_BRANCH_WRITE', permission: 'hospital.admission.read', entitlement: 'module.hospital' },
  { path: '/admissions/{id}/status', method: 'patch', operation_id: 'patchAdmissionsStatus', summary: 'Transition Admission clinical status (version-locked)', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.admission.manage', entitlement: 'module.hospital' },
  { path: '/admissions/{id}/nursing-notes', method: 'post', operation_id: 'postAdmissionsNursingNotes', summary: 'Append NursingNote to active Admission', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.care.record', entitlement: 'module.hospital' },
  { path: '/admissions/{id}/doctor-rounds', method: 'post', operation_id: 'postAdmissionsDoctorRounds', summary: 'Append DoctorRound assessment to active Admission', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.care.record', entitlement: 'module.hospital' },
  { path: '/admissions/{id}/feeding-schedules', method: 'post', operation_id: 'postAdmissionsFeedingSchedules', summary: 'Create inpatient FeedingSchedule', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.care.record', entitlement: 'module.hospital' },
  { path: '/admissions/{id}/fluid-therapies', method: 'post', operation_id: 'postAdmissionsFluidTherapies', summary: 'Record inpatient FluidTherapyRecord', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.care.record', entitlement: 'module.hospital' },
  { path: '/emergency-cases/{id}/triages', method: 'post', operation_id: 'postEmergencyCasesTriages', summary: 'Record TriageAssessment and update EmergencyCase acuity level', tags: ['Hospital'], scope: 'BRANCH_SCOPED', permission: 'hospital.care.record', entitlement: 'module.hospital' },
  { path: '/surgeries/{id}', method: 'get', operation_id: 'getSurgeriesById', summary: 'Get Surgery detail with team, consents, checklists, anesthesia, notes, and recovery (MedicalAccessLog)', tags: ['Surgery'], scope: 'ORG_READ_BRANCH_WRITE', permission: 'surgery.read', entitlement: 'module.surgery' },
  { path: '/surgeries/{id}/team', method: 'put', operation_id: 'putSurgeriesTeam', summary: 'Set SurgeryTeamMembers (lead surgeon, anesthetist, surgical nurses)', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.manage', entitlement: 'module.surgery' },
  { path: '/surgeries/{id}/anesthesia', method: 'post', operation_id: 'postSurgeriesAnesthesia', summary: 'Create AnesthesiaRecord for Surgery', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.anesthesia.record', entitlement: 'module.surgery' },
  { path: '/anesthesia-records/{id}/observations', method: 'post', operation_id: 'postAnesthesiaRecordsObservations', summary: 'Append time-series AnesthesiaObservation vitals reading', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.anesthesia.record', entitlement: 'module.surgery' },
  { path: '/surgeries/{id}/notes', method: 'post', operation_id: 'postSurgeriesNotes', summary: 'Record operative SurgicalNote', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.operate', entitlement: 'module.surgery' },
  { path: '/surgeries/{id}/recovery', method: 'post', operation_id: 'postSurgeriesRecovery', summary: 'Append post-operative RecoveryRecord', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.operate', entitlement: 'module.surgery' },
  { path: '/surgeries/{id}/cancel', method: 'post', operation_id: 'postSurgeriesCancel', summary: 'Cancel pre-start Surgery (version-locked)', tags: ['Surgery'], scope: 'BRANCH_SCOPED', permission: 'surgery.manage', entitlement: 'module.surgery' },
  { path: '/cash-sessions/{id}/movements', method: 'post', operation_id: 'postCashSessionsMovements', summary: 'Record CASH_IN or CASH_OUT drawer CashMovement on OPEN CashSession', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'pos.session.manage', entitlement: 'module.pos' },
  { path: '/sales/{id}', method: 'get', operation_id: 'getSalesById', summary: 'Get POS Sale detail with lines and linked Invoice', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'pos.sale.execute', entitlement: 'module.pos' },
  { path: '/payments/{id}', method: 'get', operation_id: 'getPaymentsById', summary: 'Get Payment detail with PaymentAllocations and Refunds', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.invoice.read', entitlement: null },
  { path: '/grooming-bookings/{id}', method: 'get', operation_id: 'getGroomingBookingsById', summary: 'Get GroomingBooking detail with checklists and photos', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'grooming.manage', entitlement: 'module.grooming' },
  { path: '/grooming-bookings/{id}/status', method: 'post', operation_id: 'postGroomingBookingsStatus', summary: 'Transition GroomingBooking status (version-locked)', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'grooming.manage', entitlement: 'module.grooming' },
  { path: '/grooming-bookings/{id}/checklists', method: 'post', operation_id: 'postGroomingBookingsChecklists', summary: 'Record INTAKE or COMPLETION GroomingChecklist', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'grooming.manage', entitlement: 'module.grooming' },
  { path: '/boarding-rooms/{id}', method: 'patch', operation_id: 'patchBoardingRoomsById', summary: 'Update commercial BoardingFacilityRoom tier, dailyRate, or active status', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'boarding.manage', entitlement: 'module.boarding' },
  { path: '/boarding-reservations/{id}', method: 'patch', operation_id: 'patchBoardingReservationsById', summary: 'Update BoardingReservation dates or special instructions (version-locked)', tags: ['PetServices'], scope: 'BRANCH_SCOPED', permission: 'boarding.manage', entitlement: 'module.boarding' },
  { path: '/approval-workflows', method: 'get', operation_id: 'listApprovalWorkflows', summary: 'List organization ApprovalWorkflows', tags: ['Governance'], scope: 'ORG_WIDE', permission: 'governance.approval.read', entitlement: null },
  { path: '/approval-workflows', method: 'post', operation_id: 'postApprovalWorkflows', summary: 'Configure organization ApprovalWorkflow', tags: ['Governance'], scope: 'ORG_WIDE', permission: 'governance.approval.configure', entitlement: null },
  { path: '/clinical-protocols', method: 'get', operation_id: 'listClinicalProtocols', summary: 'List clinic-configured ClinicalProtocols and active versions', tags: ['Governance'], scope: 'ORG_WIDE', permission: 'clinical.protocol.manage', entitlement: 'module.clinical' },
  { path: '/clinical-protocols', method: 'post', operation_id: 'postClinicalProtocols', summary: 'Create clinic-configured ClinicalProtocol', tags: ['Governance'], scope: 'ORG_WIDE', permission: 'clinical.protocol.manage', entitlement: 'module.clinical' },
  { path: '/clinical-protocols/{id}/versions', method: 'post', operation_id: 'postClinicalProtocolsVersions', summary: 'Publish immutable ClinicalProtocolVersion', tags: ['Governance'], scope: 'ORG_WIDE', permission: 'clinical.protocol.manage', entitlement: 'module.clinical' },
  { path: '/clinical-incidents/{id}', method: 'patch', operation_id: 'patchClinicalIncidentsById', summary: 'Update ClinicalIncident investigation status', tags: ['Governance'], scope: 'BRANCH_SCOPED', permission: 'governance.incident.manage', entitlement: null },
  { path: '/clinical-incidents/{id}/corrective-actions', method: 'post', operation_id: 'postClinicalIncidentsCorrectiveActions', summary: 'Add CorrectiveAction plan to ClinicalIncident', tags: ['Governance'], scope: 'BRANCH_SCOPED', permission: 'governance.incident.manage', entitlement: null },
  { path: '/notifications/{id}/read', method: 'patch', operation_id: 'patchNotificationsRead', summary: 'Mark current user in-app NotificationDelivery as read', tags: ['Notifications'], scope: 'ORG_WIDE', permission: null, entitlement: null },
  { path: '/webhook-endpoints/{id}', method: 'patch', operation_id: 'patchWebhookEndpointsById', summary: 'Update outbound WebhookEndpoint URL, subscribed events, or active flag (enforces SSRF IP blocklist)', tags: ['Webhooks'], scope: 'ORG_WIDE', permission: 'integration.webhook.manage', entitlement: 'module.webhooks' },
  { path: '/branches/{branchId}/operating-hours', method: 'get', operation_id: 'listBranchOperatingHours', summary: 'List 7-day BranchOperatingHours for a branch', tags: ['Platform'], scope: 'BRANCH_SCOPED', permission: 'org.branch.read', entitlement: null },
  { path: '/branches/{branchId}/operating-hours', method: 'put', operation_id: 'putBranchOperatingHours', summary: 'Upsert 7-day BranchOperatingHours for a branch', tags: ['Platform'], scope: 'BRANCH_SCOPED', permission: 'org.branch.manage', entitlement: null },
  { path: '/branches/{branchId}/holidays', method: 'get', operation_id: 'listBranchHolidays', summary: 'List BranchHolidays for a branch', tags: ['Platform'], scope: 'BRANCH_SCOPED', permission: 'org.branch.read', entitlement: null },
  { path: '/branches/{branchId}/holidays', method: 'post', operation_id: 'postBranchHolidays', summary: 'Create BranchHoliday override date', tags: ['Platform'], scope: 'BRANCH_SCOPED', permission: 'org.branch.manage', entitlement: null },
  { path: '/branches/{branchId}/holidays/{holidayId}', method: 'delete', operation_id: 'deleteBranchHolidayById', summary: 'Delete BranchHoliday entry', tags: ['Platform'], scope: 'BRANCH_SCOPED', permission: 'org.branch.manage', entitlement: null },
  { path: '/branches/{branchId}/static-qris', method: 'put', operation_id: 'putBranchStaticQris', summary: 'Link READY FileAsset as Branch Static QRIS image & merchant name', tags: ['Platform'], scope: 'BRANCH_SCOPED', permission: 'org.branch.manage', entitlement: null },
  { path: '/payments/{id}/verify-manual', method: 'post', operation_id: 'postPaymentsVerifyManual', summary: 'Verify manual bank transfer or static QRIS payment proof and settle Payment atomically', tags: ['Finance'], scope: 'BRANCH_SCOPED', permission: 'finance.payment.record', entitlement: null },
  { path: '/integrations/credentials', method: 'get', operation_id: 'listIntegrationCredentials', summary: 'List organization IntegrationCredentials (masked metadata only; never returns plaintext secrets)', tags: ['Integrations'], scope: 'ORG_WIDE', permission: 'integration.credential.manage', entitlement: null },
  { path: '/integrations/credentials', method: 'post', operation_id: 'postIntegrationCredentials', summary: 'Store envelope-encrypted AES-256-GCM IntegrationCredential (Midtrans/Xendit/WhatsApp/SMTP)', tags: ['Integrations'], scope: 'ORG_WIDE', permission: 'integration.credential.manage', entitlement: null },
  { path: '/integrations/credentials/{id}', method: 'patch', operation_id: 'patchIntegrationCredentialById', summary: 'Rotate or toggle IntegrationCredential', tags: ['Integrations'], scope: 'ORG_WIDE', permission: 'integration.credential.manage', entitlement: null },
  { path: '/integrations/credentials/{id}', method: 'delete', operation_id: 'deleteIntegrationCredentialById', summary: 'Deactivate and delete IntegrationCredential', tags: ['Integrations'], scope: 'ORG_WIDE', permission: 'integration.credential.manage', entitlement: null },
  { path: '/integrations/whatsapp', method: 'get', operation_id: 'listWhatsappChannels', summary: 'List tenant/branch TenantWhatsappChannels and connection statuses', tags: ['Integrations'], scope: 'ORG_WIDE', permission: 'integration.whatsapp.manage', entitlement: 'module.whatsapp' },
  { path: '/integrations/whatsapp', method: 'post', operation_id: 'postWhatsappChannels', summary: 'Configure per-tenant or per-branch TenantWhatsappChannel (WhatsApp Cloud API default)', tags: ['Integrations'], scope: 'ORG_WIDE', permission: 'integration.whatsapp.manage', entitlement: 'module.whatsapp' },
  { path: '/integrations/whatsapp/{id}', method: 'patch', operation_id: 'patchWhatsappChannelById', summary: 'Update TenantWhatsappChannel settings or active state', tags: ['Integrations'], scope: 'ORG_WIDE', permission: 'integration.whatsapp.manage', entitlement: 'module.whatsapp' },
  { path: '/integrations/whatsapp/{id}/test', method: 'post', operation_id: 'postWhatsappChannelTest', summary: 'Send test message through configured TenantWhatsappChannel', tags: ['Integrations'], scope: 'ORG_WIDE', permission: 'integration.whatsapp.manage', entitlement: 'module.whatsapp' },
  { path: '/notification-templates', method: 'get', operation_id: 'listNotificationTemplates', summary: 'List platform default and organization NotificationTemplates', tags: ['Notifications'], scope: 'ORG_WIDE', permission: 'org.settings.read', entitlement: null },
  { path: '/notification-templates', method: 'post', operation_id: 'postNotificationTemplates', summary: 'Create organization NotificationTemplate (strictly SOAP-free for external channels)', tags: ['Notifications'], scope: 'ORG_WIDE', permission: 'org.settings.update', entitlement: null },
  { path: '/notification-templates/{id}', method: 'patch', operation_id: 'patchNotificationTemplateById', summary: 'Update organization NotificationTemplate', tags: ['Notifications'], scope: 'ORG_WIDE', permission: 'org.settings.update', entitlement: null },
  { path: '/promos/vouchers', method: 'get', operation_id: 'listPromoVouchers', summary: 'List PromoVouchers for organization/branch', tags: ['PromosLoyalty'], scope: 'ORG_WIDE', permission: 'promo.voucher.manage', entitlement: 'module.loyalty' },
  { path: '/promos/vouchers', method: 'post', operation_id: 'postPromoVouchers', summary: 'Create PromoVoucher', tags: ['PromosLoyalty'], scope: 'ORG_WIDE', permission: 'promo.voucher.manage', entitlement: 'module.loyalty' },
  { path: '/promos/vouchers/{id}', method: 'patch', operation_id: 'patchPromoVoucherById', summary: 'Update PromoVoucher limits, validity, or active flag (version-locked)', tags: ['PromosLoyalty'], scope: 'ORG_WIDE', permission: 'promo.voucher.manage', entitlement: 'module.loyalty' },
  { path: '/promos/vouchers/validate', method: 'post', operation_id: 'postPromoVouchersValidate', summary: 'Validate PromoVoucher code and compute authoritative server-side discount preview', tags: ['PromosLoyalty'], scope: 'BRANCH_SCOPED', permission: 'promo.voucher.manage', entitlement: 'module.loyalty' },
  { path: '/loyalty/program', method: 'get', operation_id: 'getLoyaltyProgram', summary: 'Get organization LoyaltyProgram configuration and tier rules', tags: ['PromosLoyalty'], scope: 'ORG_WIDE', permission: 'loyalty.manage', entitlement: 'module.loyalty' },
  { path: '/loyalty/program', method: 'put', operation_id: 'putLoyaltyProgram', summary: 'Upsert organization LoyaltyProgram earn/redeem rules and tiers', tags: ['PromosLoyalty'], scope: 'ORG_WIDE', permission: 'loyalty.manage', entitlement: 'module.loyalty' },
  { path: '/customers/{id}/loyalty', method: 'get', operation_id: 'getCustomerLoyalty', summary: 'Get Customer loyalty points balance, tier, and append-only LoyaltyPointLedger history', tags: ['PromosLoyalty'], scope: 'ORG_WIDE', permission: 'loyalty.manage', entitlement: 'module.loyalty' },
  { path: '/customers/{id}/loyalty/adjust', method: 'post', operation_id: 'postCustomerLoyaltyAdjust', summary: 'Append LoyaltyPointLedger entry and update Customer.loyaltyPointsBalance atomically', tags: ['PromosLoyalty'], scope: 'ORG_WIDE', permission: 'loyalty.manage', entitlement: 'module.loyalty' },
] as const;
