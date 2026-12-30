-- =============================================================================
-- M25: Izinkan penautan invoice_id (+ updated_at) pada LabOrder berstatus
-- VERIFIED untuk Penagihan Terpadu Satu Pintu (Quick-Bill), sambil tetap
-- menjaga immutability 100% seluruh kolom klinis & identitas LabOrder.
-- =============================================================================

CREATE OR REPLACE FUNCTION petcare_guard_lab_order_immutability()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'VERIFIED' THEN
      RAISE EXCEPTION 'LabOrder yang sudah VERIFIED bersifat immutable dan tidak dapat dihapus'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'VERIFIED' THEN
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
      OR NEW.branch_id IS DISTINCT FROM OLD.branch_id
      OR NEW.order_number IS DISTINCT FROM OLD.order_number
      OR NEW.pet_id IS DISTINCT FROM OLD.pet_id
      OR NEW.encounter_id IS DISTINCT FROM OLD.encounter_id
      OR NEW.ordered_by_user_id IS DISTINCT FROM OLD.ordered_by_user_id
      OR NEW.panel_name IS DISTINCT FROM OLD.panel_name
      OR NEW.priority IS DISTINCT FROM OLD.priority
      OR NEW.status IS DISTINCT FROM OLD.status
      OR NEW.clinical_notes IS DISTINCT FROM OLD.clinical_notes
      OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
      OR NEW.verified_by_user_id IS DISTINCT FROM OLD.verified_by_user_id THEN
      RAISE EXCEPTION 'LabOrder yang sudah VERIFIED bersifat immutable dan tidak dapat diubah'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
