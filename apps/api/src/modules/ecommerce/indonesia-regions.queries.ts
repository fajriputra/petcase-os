/**
 * Query PostgreSQL terindeks dan terpaginasi penuh untuk tabel referensi `indonesia_regions`
 * (Kepmendagri No 300.2.2-2138 Tahun 2025 + kode pos lengkap 38 provinsi / 514 kab-kota / 7.285 kec / 83.762 kel-desa).
 */

const PROVINCE_MATCH_CLAUSE = (param: string) => `(
  ${param}::text IS NULL
  OR lower(p.name) = lower(${param})
  OR regexp_replace(lower(p.name), '^(dki|di|daerah khusus ibukota|daerah istimewa|provinsi)\\s+', '') =
     regexp_replace(lower(${param}), '^(dki|di|daerah khusus ibukota|daerah istimewa|provinsi)\\s+', '')
)`;

const CITY_MATCH_CLAUSE = (param: string) => `(
  ${param}::text IS NULL
  OR lower(c.name) = lower(${param})
  OR (
    lower(${param}) !~ '^(kota|kabupaten|kab\\.?)\\s+'
    AND regexp_replace(
          regexp_replace(lower(c.name), '^(kota administrasi|kabupaten administrasi|kota|kabupaten|kab\\.?)\\s+', ''),
          '\\s+', '', 'g'
        ) = regexp_replace(lower(${param}), '\\s+', '', 'g')
  )
  OR (
    lower(${param}) ~ '^(kota|kabupaten|kab\\.?)\\s+'
    AND regexp_replace(lower(c.name), '^kab\\.?\\s+', 'kabupaten ') =
        regexp_replace(
          regexp_replace(lower(${param}), '^(kota|kabupaten) administrasi\\s+', '\\1 '),
          '^kab\\.?\\s+', 'kabupaten '
        )
  )
)`;

const DISTRICT_MATCH_CLAUSE = (param: string) => `(
  ${param}::text IS NULL
  OR lower(d.name) = lower(${param})
  OR regexp_replace(lower(d.name), '^(kecamatan|kec\\.?)\\s+', '') =
     regexp_replace(lower(${param}), '^(kecamatan|kec\\.?)\\s+', '')
)`;

export const CHECK_INDONESIA_REGIONS_EXISTS_SQL = `
  SELECT EXISTS (SELECT 1 FROM indonesia_regions LIMIT 1) AS populated
`;

export const COUNT_INDONESIA_PROVINCES_SQL = `
  SELECT COUNT(*)::int AS total
  FROM indonesia_regions
  WHERE level = 1
    AND ($1::text IS NULL OR lower(name) LIKE $1 ESCAPE '\\')
`;

export const LIST_INDONESIA_PROVINCES_SQL = `
  SELECT name
  FROM indonesia_regions
  WHERE level = 1
    AND ($1::text IS NULL OR lower(name) LIKE $1 ESCAPE '\\')
  ORDER BY name ASC
  LIMIT $2 OFFSET $3
`;

export const COUNT_INDONESIA_CITIES_SQL = `
  SELECT COUNT(*)::int AS total
  FROM indonesia_regions c
  LEFT JOIN indonesia_regions p ON p.code = c.parent_code AND p.level = 1
  WHERE c.level = 2
    AND ${PROVINCE_MATCH_CLAUSE('$1')}
    AND ($2::text IS NULL OR lower(c.name) LIKE $2 ESCAPE '\\')
`;

export const LIST_INDONESIA_CITIES_SQL = `
  SELECT c.name
  FROM indonesia_regions c
  LEFT JOIN indonesia_regions p ON p.code = c.parent_code AND p.level = 1
  WHERE c.level = 2
    AND ${PROVINCE_MATCH_CLAUSE('$1')}
    AND ($2::text IS NULL OR lower(c.name) LIKE $2 ESCAPE '\\')
  ORDER BY c.name ASC
  LIMIT $3 OFFSET $4
`;

export const COUNT_INDONESIA_DISTRICTS_SQL = `
  SELECT COUNT(DISTINCT d.name)::int AS total
  FROM indonesia_regions d
  JOIN indonesia_regions c ON c.code = d.parent_code AND c.level = 2
  JOIN indonesia_regions p ON p.code = c.parent_code AND p.level = 1
  WHERE d.level = 3
    AND ${PROVINCE_MATCH_CLAUSE('$1')}
    AND ${CITY_MATCH_CLAUSE('$2')}
    AND ($3::text IS NULL OR lower(d.name) LIKE $3 ESCAPE '\\')
`;

export const LIST_INDONESIA_DISTRICTS_SQL = `
  SELECT DISTINCT d.name
  FROM indonesia_regions d
  JOIN indonesia_regions c ON c.code = d.parent_code AND c.level = 2
  JOIN indonesia_regions p ON p.code = c.parent_code AND p.level = 1
  WHERE d.level = 3
    AND ${PROVINCE_MATCH_CLAUSE('$1')}
    AND ${CITY_MATCH_CLAUSE('$2')}
    AND ($3::text IS NULL OR lower(d.name) LIKE $3 ESCAPE '\\')
  ORDER BY d.name ASC
  LIMIT $4 OFFSET $5
`;

export const COUNT_INDONESIA_SUBDISTRICTS_SQL = `
  SELECT COUNT(*)::int AS total
  FROM (
    SELECT DISTINCT s.name, COALESCE(s.postal_code, '') AS postal_code
    FROM indonesia_regions s
    JOIN indonesia_regions d ON d.code = s.parent_code AND d.level = 3
    JOIN indonesia_regions c ON c.code = d.parent_code AND c.level = 2
    JOIN indonesia_regions p ON p.code = c.parent_code AND p.level = 1
    WHERE s.level = 4
      AND ${PROVINCE_MATCH_CLAUSE('$1')}
      AND ${CITY_MATCH_CLAUSE('$2')}
      AND ${DISTRICT_MATCH_CLAUSE('$3')}
      AND ($4::text IS NULL OR lower(s.name) LIKE $4 ESCAPE '\\')
  ) AS _subdistricts
`;

export const LIST_INDONESIA_SUBDISTRICTS_SQL = `
  SELECT DISTINCT s.name, COALESCE(s.postal_code, '') AS postal_code
  FROM indonesia_regions s
  JOIN indonesia_regions d ON d.code = s.parent_code AND d.level = 3
  JOIN indonesia_regions c ON c.code = d.parent_code AND c.level = 2
  JOIN indonesia_regions p ON p.code = c.parent_code AND p.level = 1
  WHERE s.level = 4
    AND ${PROVINCE_MATCH_CLAUSE('$1')}
    AND ${CITY_MATCH_CLAUSE('$2')}
    AND ${DISTRICT_MATCH_CLAUSE('$3')}
    AND ($4::text IS NULL OR lower(s.name) LIKE $4 ESCAPE '\\')
  ORDER BY s.name ASC
  LIMIT $5 OFFSET $6
`;

export const COUNT_INDONESIA_POSTAL_CODES_SCOPED_SQL = `
  SELECT COUNT(DISTINCT s.postal_code)::int AS total
  FROM indonesia_regions s
  JOIN indonesia_regions d ON d.code = s.parent_code AND d.level = 3
  JOIN indonesia_regions c ON c.code = d.parent_code AND c.level = 2
  JOIN indonesia_regions p ON p.code = c.parent_code AND p.level = 1
  WHERE s.level = 4
    AND s.postal_code IS NOT NULL
    AND s.postal_code <> ''
    AND ${PROVINCE_MATCH_CLAUSE('$1')}
    AND ${CITY_MATCH_CLAUSE('$2')}
    AND ${DISTRICT_MATCH_CLAUSE('$3')}
    AND (
      $4::text IS NULL
      OR s.postal_code LIKE $5 ESCAPE '\\'
      OR lower(s.name) LIKE $4 ESCAPE '\\'
      OR lower(d.name) LIKE $4 ESCAPE '\\'
      OR lower(c.name) LIKE $4 ESCAPE '\\'
    )
`;

export const LIST_INDONESIA_POSTAL_CODES_SCOPED_SQL = `
  WITH scoped AS (
    SELECT
      s.postal_code,
      s.name AS subdistrict,
      d.name AS district,
      c.name AS city,
      p.name AS province,
      CASE
        WHEN $4::text IS NOT NULL AND lower(s.name) = lower($4) THEN 0
        ELSE 1
      END AS subdistrict_rank
    FROM indonesia_regions s
    JOIN indonesia_regions d ON d.code = s.parent_code AND d.level = 3
    JOIN indonesia_regions c ON c.code = d.parent_code AND c.level = 2
    JOIN indonesia_regions p ON p.code = c.parent_code AND p.level = 1
    WHERE s.level = 4
      AND s.postal_code IS NOT NULL
      AND s.postal_code <> ''
      AND ${PROVINCE_MATCH_CLAUSE('$1')}
      AND ${CITY_MATCH_CLAUSE('$2')}
      AND ${DISTRICT_MATCH_CLAUSE('$3')}
      AND (
        $5::text IS NULL
        OR s.postal_code LIKE $6 ESCAPE '\\'
        OR lower(s.name) LIKE $5 ESCAPE '\\'
        OR lower(d.name) LIKE $5 ESCAPE '\\'
        OR lower(c.name) LIKE $5 ESCAPE '\\'
      )
  ),
  grouped AS (
    SELECT DISTINCT ON (postal_code)
      postal_code,
      subdistrict,
      district,
      city,
      province,
      subdistrict_rank,
      COUNT(*) OVER (PARTITION BY postal_code)::int AS subdistrict_count
    FROM scoped
    ORDER BY postal_code ASC, subdistrict_rank ASC, subdistrict ASC
  )
  SELECT postal_code, subdistrict, district, city, province, subdistrict_count
  FROM grouped
  ORDER BY subdistrict_rank ASC, postal_code ASC
  LIMIT $7 OFFSET $8
`;

export const COUNT_INDONESIA_POSTAL_CODES_GLOBAL_SQL = `
  SELECT COUNT(DISTINCT s.postal_code)::int AS total
  FROM indonesia_regions s
  WHERE s.level = 4
    AND s.postal_code IS NOT NULL
    AND s.postal_code <> ''
    AND (
      $1::text IS NULL
      OR s.postal_code LIKE $2 ESCAPE '\\'
      OR lower(s.search_path) LIKE $1 ESCAPE '\\'
    )
`;

export const LIST_INDONESIA_POSTAL_CODES_GLOBAL_SQL = `
  WITH page_codes AS (
    SELECT
      s.postal_code,
      COUNT(*)::int AS subdistrict_count,
      MIN(s.code) AS sample_code
    FROM indonesia_regions s
    WHERE s.level = 4
      AND s.postal_code IS NOT NULL
      AND s.postal_code <> ''
      AND (
        $1::text IS NULL
        OR s.postal_code LIKE $2 ESCAPE '\\'
        OR lower(s.search_path) LIKE $1 ESCAPE '\\'
      )
    GROUP BY s.postal_code
    ORDER BY s.postal_code ASC
    LIMIT $3 OFFSET $4
  )
  SELECT
    pc.postal_code,
    s.name AS subdistrict,
    d.name AS district,
    c.name AS city,
    p.name AS province,
    pc.subdistrict_count
  FROM page_codes pc
  JOIN indonesia_regions s ON s.code = pc.sample_code
  JOIN indonesia_regions d ON d.code = s.parent_code AND d.level = 3
  JOIN indonesia_regions c ON c.code = d.parent_code AND c.level = 2
  JOIN indonesia_regions p ON p.code = c.parent_code AND p.level = 1
  ORDER BY pc.postal_code ASC
`;

export const COUNT_ALL_INDONESIA_AREAS_SQL = `
  SELECT COUNT(*)::int AS total
  FROM indonesia_regions
  WHERE level = 4
`;

export const BROWSE_INDONESIA_AREAS_SQL = `
  WITH page_rows AS (
    SELECT code, name, parent_code, postal_code, search_path
    FROM indonesia_regions
    WHERE level = 4
    ORDER BY code ASC
    LIMIT $1 OFFSET $2
  )
  SELECT
    s.name AS subdistrict,
    d.name AS district,
    c.name AS city,
    p.name AS province,
    s.postal_code,
    s.search_path AS label
  FROM page_rows s
  JOIN indonesia_regions d ON d.code = s.parent_code AND d.level = 3
  JOIN indonesia_regions c ON c.code = d.parent_code AND c.level = 2
  JOIN indonesia_regions p ON p.code = c.parent_code AND p.level = 1
  ORDER BY s.code ASC
`;

export const COUNT_SEARCH_INDONESIA_AREAS_SQL = `
  SELECT COUNT(*)::int AS total
  FROM indonesia_regions s
  WHERE s.level = 4
    AND (
      ($2::boolean = true AND s.postal_code = $1)
      OR ($2::boolean = false AND lower(s.search_path) LIKE $3 ESCAPE '\\')
    )
`;

export const SEARCH_INDONESIA_AREAS_SQL = `
  SELECT
    s.name AS subdistrict,
    d.name AS district,
    c.name AS city,
    p.name AS province,
    s.postal_code,
    s.search_path AS label
  FROM indonesia_regions s
  JOIN indonesia_regions d ON d.code = s.parent_code AND d.level = 3
  JOIN indonesia_regions c ON c.code = d.parent_code AND c.level = 2
  JOIN indonesia_regions p ON p.code = c.parent_code AND p.level = 1
  WHERE s.level = 4
    AND (
      ($2::boolean = true AND s.postal_code = $1)
      OR ($2::boolean = false AND lower(s.search_path) LIKE $3 ESCAPE '\\')
    )
  ORDER BY
    CASE
      WHEN $2::boolean = true THEN 0
      WHEN lower(s.name) LIKE $4 ESCAPE '\\' THEN 0
      WHEN lower(d.name) LIKE $4 ESCAPE '\\' THEN 1
      ELSE 2
    END,
    s.name ASC
  LIMIT $5 OFFSET $6
`;
