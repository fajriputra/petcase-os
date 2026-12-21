-- =============================================================================
-- M05: Domain CHECK Constraints (ADR-0012 & 02-PRISMA-SCHEMA.md §3.5)
-- =============================================================================

-- 1. Interval waktu valid
ALTER TABLE "appointments"
  ADD CONSTRAINT "chk_appointments_valid_range"
  CHECK ("ends_at" > "starts_at");

ALTER TABLE "appointment_resources"
  ADD CONSTRAINT "chk_appointment_resources_valid_range"
  CHECK ("ends_at" > "starts_at");

ALTER TABLE "bed_assignments"
  ADD CONSTRAINT "chk_bed_assignments_valid_range"
  CHECK ("released_at" IS NULL OR "released_at" >= "assigned_at");

ALTER TABLE "pet_owners"
  ADD CONSTRAINT "chk_pet_owners_valid_range"
  CHECK ("valid_until" IS NULL OR "valid_until" >= "valid_from");

ALTER TABLE "boarding_reservations"
  ADD CONSTRAINT "chk_boarding_reservations_valid_range"
  CHECK ("planned_check_out" > "planned_check_in");

ALTER TABLE "grooming_bookings"
  ADD CONSTRAINT "chk_grooming_bookings_valid_range"
  CHECK ("scheduled_ends_at" > "scheduled_starts_at");

ALTER TABLE "branch_operating_hours"
  ADD CONSTRAINT "chk_branch_operating_hours_day_of_week"
  CHECK ("day_of_week" BETWEEN 0 AND 6);

ALTER TABLE "promo_vouchers"
  ADD CONSTRAINT "chk_promo_vouchers_valid_window_and_value"
  CHECK ("ends_at" > "starts_at" AND "discount_value" > 0 AND "usage_count" >= 0);

-- 2. Kuantitas positif & invarian stok/farmasi
ALTER TABLE "prescription_items"
  ADD CONSTRAINT "chk_prescription_items_quantities"
  CHECK (
    "quantity_prescribed" > 0
    AND "quantity_dispensed" >= 0
    AND "quantity_dispensed" <= "quantity_prescribed"
  );

ALTER TABLE "dispensing_items"
  ADD CONSTRAINT "chk_dispensing_items_quantity_positive"
  CHECK ("quantity" > 0);

ALTER TABLE "stock_movements"
  ADD CONSTRAINT "chk_stock_movements_delta_nonzero"
  CHECK ("quantity_delta" <> 0);

ALTER TABLE "stock_balances"
  ADD CONSTRAINT "chk_stock_balances_reserved_bounds"
  CHECK ("quantity_reserved" >= 0 AND "quantity_reserved" <= "quantity_on_hand");

ALTER TABLE "purchase_order_lines"
  ADD CONSTRAINT "chk_purchase_order_lines_quantities"
  CHECK ("quantity_ordered" > 0 AND "quantity_received" >= 0 AND "unit_cost" >= 0);

-- 3. Invarian moneter & keuangan
ALTER TABLE "invoices"
  ADD CONSTRAINT "chk_invoices_non_negative_totals"
  CHECK (
    "subtotal" >= 0
    AND "tax_total" >= 0
    AND "discount_total" >= 0
    AND "grand_total" >= 0
    AND "amount_paid" >= 0
    AND "amount_credited" >= 0
  );

ALTER TABLE "invoice_lines"
  ADD CONSTRAINT "chk_invoice_lines_positive_qty_non_negative_price"
  CHECK ("quantity" > 0 AND "unit_price" >= 0);

ALTER TABLE "payments"
  ADD CONSTRAINT "chk_payments_amount_positive"
  CHECK ("amount" > 0);

ALTER TABLE "payment_allocations"
  ADD CONSTRAINT "chk_payment_allocations_amount_positive"
  CHECK ("amount" > 0);

ALTER TABLE "refunds"
  ADD CONSTRAINT "chk_refunds_amount_positive"
  CHECK ("amount" > 0);

ALTER TABLE "credit_notes"
  ADD CONSTRAINT "chk_credit_notes_grand_total_non_negative"
  CHECK ("grand_total" >= 0);

ALTER TABLE "loyalty_point_ledgers"
  ADD CONSTRAINT "chk_loyalty_point_ledgers_delta_nonzero"
  CHECK ("points_delta" <> 0);

-- 4. Integritas relasi domain
ALTER TABLE "stock_transfers"
  ADD CONSTRAINT "chk_stock_transfers_distinct_warehouses"
  CHECK ("source_warehouse_id" <> "destination_warehouse_id");

ALTER TABLE "drug_interaction_rules"
  ADD CONSTRAINT "chk_drug_interaction_rules_distinct_drugs"
  CHECK ("drug_profile_a_id" <> "drug_profile_b_id");
