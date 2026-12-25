-- =============================================================================
-- M14: Indeks Geospasial untuk Pencarian Cabang Terdekat (Fase C)
-- =============================================================================
-- 1) Partial composite B-Tree index pada (latitude, longitude) agar query bounding-box
--    (latitude BETWEEN minLat AND maxLat AND longitude BETWEEN minLng AND maxLng)
--    memakai index scan cepat pada seluruh lingkungan PostgreSQL 16.
CREATE INDEX IF NOT EXISTS idx_branch_public_profiles_geo_listed
  ON branch_public_profiles (latitude, longitude)
  WHERE is_listed = true AND latitude IS NOT NULL AND longitude IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_branches_geo_active
  ON branches (latitude, longitude)
  WHERE is_active = true AND deleted_at IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL;

-- 2) Best-effort ekstensi cube + earthdistance + indeks GIST spasial
--    (otomatis aktif jika role DB memiliki hak CREATE EXTENSION).
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS cube;
  CREATE EXTENSION IF NOT EXISTS earthdistance;
  EXECUTE '
    CREATE INDEX IF NOT EXISTS idx_branch_public_profiles_earth_gist
      ON branch_public_profiles
      USING gist (ll_to_earth(latitude::float8, longitude::float8))
      WHERE is_listed = true AND latitude IS NOT NULL AND longitude IS NOT NULL
  ';
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Lewati earthdistance GIST index (tetap memakai composite geo B-Tree index): %', SQLERRM;
END $$;
