-- =============================================================================
-- M04: Exclusion Constraints Anti-Tumpang-Tindih Jadwal (ADR-0012)
-- Bergantung pada M00 (ekstensi btree_gist) & M01
-- =============================================================================

ALTER TABLE "appointment_resources"
  ADD CONSTRAINT "excl_appointment_resources_no_overlap"
  EXCLUDE USING gist (
    "organization_id" WITH =,
    "resource_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  )
  WHERE ("is_active" = true);
