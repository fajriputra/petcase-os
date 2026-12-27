-- =============================================================================
-- M18: Sinkronisasi otomatis visibilitas Direktori Publik saat cabang nonaktif
-- =============================================================================

-- 1) Bersihkan data lama: setiap cabang yang nonaktif (is_active = false), terhapus
--    (deleted_at IS NOT NULL), atau milik organisasi non-ACTIVE wajib tidak tampil publik.
DO $$
DECLARE
  org_rec RECORD;
BEGIN
  FOR org_rec IN SELECT id, status::text AS status FROM organizations LOOP
    PERFORM set_config('app.current_organization_id', org_rec.id::text, true);

    IF org_rec.status <> 'ACTIVE' THEN
      UPDATE branch_public_profiles
      SET is_listed = false, updated_at = NOW()
      WHERE organization_id = org_rec.id
        AND is_listed = true;

      UPDATE branches
      SET is_public_listed = false, updated_at = NOW()
      WHERE organization_id = org_rec.id
        AND is_public_listed = true;
    ELSE
      UPDATE branch_public_profiles bpp
      SET is_listed = false, updated_at = NOW()
      FROM branches b
      WHERE bpp.organization_id = org_rec.id
        AND b.organization_id = org_rec.id
        AND bpp.branch_id = b.id
        AND bpp.is_listed = true
        AND (b.is_active = false OR b.deleted_at IS NOT NULL);

      UPDATE branches
      SET is_public_listed = false, updated_at = NOW()
      WHERE organization_id = org_rec.id
        AND is_public_listed = true
        AND (is_active = false OR deleted_at IS NOT NULL);
    END IF;
  END LOOP;
END $$;

-- 2) Defense-in-depth BEFORE trigger pada branches:
--    cabang nonaktif / soft-deleted tidak boleh tetap bertanda is_public_listed = true.
CREATE OR REPLACE FUNCTION fn_branches_enforce_inactive_unlist_before()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.is_active = false OR NEW.deleted_at IS NOT NULL THEN
    NEW.is_public_listed := false;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_branches_enforce_inactive_unlist_before ON branches;
CREATE TRIGGER trg_branches_enforce_inactive_unlist_before
  BEFORE INSERT OR UPDATE OF is_active, deleted_at, is_public_listed
  ON branches
  FOR EACH ROW
  EXECUTE FUNCTION fn_branches_enforce_inactive_unlist_before();

-- 3) Defense-in-depth AFTER trigger pada branches:
--    begitu cabang dinonaktifkan atau di-soft-delete, langsung sembunyikan di branch_public_profiles.
CREATE OR REPLACE FUNCTION fn_branches_sync_inactive_unlist_after()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.is_active = false OR NEW.deleted_at IS NOT NULL THEN
    UPDATE branch_public_profiles
    SET is_listed = false, updated_at = NOW()
    WHERE organization_id = NEW.organization_id
      AND branch_id = NEW.id
      AND is_listed = true;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_branches_sync_inactive_unlist_after ON branches;
CREATE TRIGGER trg_branches_sync_inactive_unlist_after
  AFTER UPDATE OF is_active, deleted_at
  ON branches
  FOR EACH ROW
  WHEN (NEW.is_active = false OR NEW.deleted_at IS NOT NULL)
  EXECUTE FUNCTION fn_branches_sync_inactive_unlist_after();
