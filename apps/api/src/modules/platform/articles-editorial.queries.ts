export const ARTICLE_FULL_COLUMNS = `
  id, slug, title, summary, category, reading_minutes, cover_image_url,
  target_discover_href, target_discover_label, recommended_business_type,
  keywords_json, sections_json, faqs_json,
  content_json, content_html,
  author_type, author_user_id, author_organization_id, author_branch_id,
  author_name, author_role, author_org_slug, author_org_name, author_org_logo_url,
  author_branch_code, author_branch_name, author_branch_city,
  author_avatar_url, author_pet_name, species_tag,
  moderation_status, moderation_note, reviewed_by_user_id, reviewed_at,
  views_count, likes_count, bookmarks_count,
  is_published, published_at, created_at, updated_at
`;

export const ARTICLE_FULL_COLUMNS_A = `
  a.id, a.slug, a.title, a.summary, a.category, a.reading_minutes, a.cover_image_url,
  a.target_discover_href, a.target_discover_label, a.recommended_business_type,
  a.keywords_json, a.sections_json, a.faqs_json,
  a.content_json, a.content_html,
  a.author_type, a.author_user_id, a.author_organization_id, a.author_branch_id,
  a.author_name, a.author_role, a.author_org_slug, a.author_org_name, a.author_org_logo_url,
  a.author_branch_code, a.author_branch_name, a.author_branch_city,
  a.author_avatar_url, a.author_pet_name, a.species_tag,
  a.moderation_status, a.moderation_note, a.reviewed_by_user_id, a.reviewed_at,
  a.views_count, a.likes_count, a.bookmarks_count,
  a.is_published, a.published_at, a.created_at, a.updated_at
`;

export const FIND_ACTIVE_SESSION_FOR_OPTIONAL_AUTH_SQL = `
  SELECT s.revoked_at, s.expires_at, u.is_active
  FROM user_sessions s
  JOIN users u ON u.id = s.user_id
  WHERE s.id = $1 AND s.user_id = $2
  LIMIT 1
`;

export const COUNT_PUBLIC_ARTICLES_ENRICHED_SQL = `
  SELECT COUNT(*)::int AS total
  FROM platform_cms_articles
  WHERE is_published = true
    AND moderation_status = 'PUBLISHED'
    AND ($1::text IS NULL OR lower(category) = lower($1::text))
    AND ($2::text IS NULL OR author_type = $2::text)
    AND ($3::text IS NULL OR species_tag = $3::text)
    AND ($4::text IS NULL OR lower(COALESCE(author_org_slug, '')) = lower($4::text))
    AND (
      $5::text IS NULL
      OR title ILIKE '%' || $5::text || '%'
      OR summary ILIKE '%' || $5::text || '%'
      OR category ILIKE '%' || $5::text || '%'
      OR COALESCE(author_name, '') ILIKE '%' || $5::text || '%'
      OR COALESCE(author_org_name, '') ILIKE '%' || $5::text || '%'
      OR COALESCE(author_branch_name, '') ILIKE '%' || $5::text || '%'
    )
`;

export const LIST_PUBLIC_ARTICLES_ENRICHED_SQL = `
  SELECT ${ARTICLE_FULL_COLUMNS}
  FROM platform_cms_articles
  WHERE is_published = true
    AND moderation_status = 'PUBLISHED'
    AND ($1::text IS NULL OR lower(category) = lower($1::text))
    AND ($2::text IS NULL OR author_type = $2::text)
    AND ($3::text IS NULL OR species_tag = $3::text)
    AND ($4::text IS NULL OR lower(COALESCE(author_org_slug, '')) = lower($4::text))
    AND (
      $5::text IS NULL
      OR title ILIKE '%' || $5::text || '%'
      OR summary ILIKE '%' || $5::text || '%'
      OR category ILIKE '%' || $5::text || '%'
      OR COALESCE(author_name, '') ILIKE '%' || $5::text || '%'
      OR COALESCE(author_org_name, '') ILIKE '%' || $5::text || '%'
      OR COALESCE(author_branch_name, '') ILIKE '%' || $5::text || '%'
    )
  ORDER BY
    CASE WHEN $6::text = 'popular' THEN (likes_count * 3 + views_count) ELSE 0 END DESC,
    published_at DESC,
    created_at DESC
  LIMIT $7 OFFSET $8
`;

export const FIND_PUBLIC_ARTICLE_BY_SLUG_ENRICHED_SQL = `
  SELECT ${ARTICLE_FULL_COLUMNS}
  FROM platform_cms_articles
  WHERE slug = $1
    AND is_published = true
    AND moderation_status = 'PUBLISHED'
  LIMIT 1
`;

export const INCREMENT_ARTICLE_VIEWS_SQL = `
  UPDATE platform_cms_articles
  SET views_count = views_count + 1
  WHERE id = $1::uuid
`;

export const CHECK_LISTED_BRANCHES_BY_IDS_SQL = `
  SELECT b.id AS branch_id
  FROM branches b
  JOIN branch_public_profiles bpp
    ON bpp.branch_id = b.id AND bpp.organization_id = b.organization_id
  WHERE b.id = ANY($1::uuid[])
    AND b.is_active = true
    AND b.deleted_at IS NULL
    AND bpp.is_listed = true
`;

export const CHECK_VIEWER_ARTICLE_INTERACTION_SQL = `
  SELECT
    EXISTS(SELECT 1 FROM platform_cms_article_likes WHERE article_id = $1::uuid AND user_id = $2::uuid) AS liked,
    EXISTS(SELECT 1 FROM platform_cms_article_bookmarks WHERE article_id = $1::uuid AND user_id = $2::uuid) AS bookmarked
`;

export const TOGGLE_ARTICLE_LIKE_CHECK_SQL = `
  SELECT 1 FROM platform_cms_article_likes WHERE article_id = $1::uuid AND user_id = $2::uuid LIMIT 1
`;

export const INSERT_ARTICLE_LIKE_SQL = `
  INSERT INTO platform_cms_article_likes (article_id, user_id, created_at)
  VALUES ($1::uuid, $2::uuid, NOW())
  ON CONFLICT DO NOTHING
`;

export const DELETE_ARTICLE_LIKE_SQL = `
  DELETE FROM platform_cms_article_likes WHERE article_id = $1::uuid AND user_id = $2::uuid
`;

export const SYNC_ARTICLE_LIKES_COUNT_SQL = `
  UPDATE platform_cms_articles
  SET likes_count = (SELECT COUNT(*)::int FROM platform_cms_article_likes WHERE article_id = $1::uuid)
  WHERE id = $1::uuid
  RETURNING likes_count
`;

export const TOGGLE_ARTICLE_BOOKMARK_CHECK_SQL = `
  SELECT 1 FROM platform_cms_article_bookmarks WHERE article_id = $1::uuid AND user_id = $2::uuid LIMIT 1
`;

export const INSERT_ARTICLE_BOOKMARK_SQL = `
  INSERT INTO platform_cms_article_bookmarks (article_id, user_id, created_at)
  VALUES ($1::uuid, $2::uuid, NOW())
  ON CONFLICT DO NOTHING
`;

export const DELETE_ARTICLE_BOOKMARK_SQL = `
  DELETE FROM platform_cms_article_bookmarks WHERE article_id = $1::uuid AND user_id = $2::uuid
`;

export const SYNC_ARTICLE_BOOKMARKS_COUNT_SQL = `
  UPDATE platform_cms_articles
  SET bookmarks_count = (SELECT COUNT(*)::int FROM platform_cms_article_bookmarks WHERE article_id = $1::uuid)
  WHERE id = $1::uuid
  RETURNING bookmarks_count
`;

export const COUNT_USER_BOOKMARKED_ARTICLES_SQL = `
  SELECT COUNT(*)::int AS total
  FROM platform_cms_article_bookmarks b
  JOIN platform_cms_articles a ON a.id = b.article_id
  WHERE b.user_id = $1::uuid
    AND a.is_published = true
    AND a.moderation_status = 'PUBLISHED'
`;

export const LIST_USER_BOOKMARKED_ARTICLES_SQL = `
  SELECT ${ARTICLE_FULL_COLUMNS_A}
  FROM platform_cms_article_bookmarks b
  JOIN platform_cms_articles a ON a.id = b.article_id
  WHERE b.user_id = $1::uuid
    AND a.is_published = true
    AND a.moderation_status = 'PUBLISHED'
  ORDER BY b.created_at DESC
  LIMIT $2 OFFSET $3
`;

export const FIND_USER_LIKED_ARTICLE_IDS_SQL = `
  SELECT article_id
  FROM platform_cms_article_likes
  WHERE user_id = $1::uuid
    AND article_id = ANY($2::uuid[])
`;

export const INSERT_ARTICLE_REPORT_SQL = `
  INSERT INTO platform_cms_article_reports (
    id, article_id, reporter_user_id, reason, details, status, created_at
  )
  VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3, $4, 'OPEN', NOW())
  RETURNING id, article_id, reason, details, status, created_at
`;

export const COUNT_ORG_ARTICLES_SQL = `
  SELECT COUNT(*)::int AS total
  FROM platform_cms_articles
  WHERE author_organization_id = $1::uuid
    AND author_type = 'BUSINESS'
    AND ($2::text IS NULL OR moderation_status = $2::text)
    AND (
      $3::text IS NULL
      OR title ILIKE '%' || $3::text || '%'
      OR summary ILIKE '%' || $3::text || '%'
      OR COALESCE(author_name, '') ILIKE '%' || $3::text || '%'
    )
`;

export const LIST_ORG_ARTICLES_SQL = `
  SELECT ${ARTICLE_FULL_COLUMNS}
  FROM platform_cms_articles
  WHERE author_organization_id = $1::uuid
    AND author_type = 'BUSINESS'
    AND ($2::text IS NULL OR moderation_status = $2::text)
    AND (
      $3::text IS NULL
      OR title ILIKE '%' || $3::text || '%'
      OR summary ILIKE '%' || $3::text || '%'
      OR COALESCE(author_name, '') ILIKE '%' || $3::text || '%'
    )
  ORDER BY updated_at DESC, created_at DESC
  LIMIT $4 OFFSET $5
`;

export const FIND_ARTICLE_FULL_BY_ID_SQL = `
  SELECT ${ARTICLE_FULL_COLUMNS}
  FROM platform_cms_articles
  WHERE id = $1::uuid
  LIMIT 1
`;

export const COUNT_PET_PARENT_ARTICLES_SQL = `
  SELECT COUNT(*)::int AS total
  FROM platform_cms_articles
  WHERE author_user_id = $1::uuid
    AND author_type = 'PET_PARENT'
`;

export const LIST_PET_PARENT_ARTICLES_SQL = `
  SELECT ${ARTICLE_FULL_COLUMNS}
  FROM platform_cms_articles
  WHERE author_user_id = $1::uuid
    AND author_type = 'PET_PARENT'
  ORDER BY updated_at DESC, created_at DESC
  LIMIT $2 OFFSET $3
`;

export const FIND_USER_BASIC_AND_VERIFICATION_SQL = `
  SELECT id, full_name, email, email_verified_at, community_handle, principal_type::text AS principal_type
  FROM users
  WHERE id = $1::uuid
  LIMIT 1
`;

export const FIND_ORG_FOR_ARTICLE_ATTR_SQL = `
  SELECT id, name, slug, business_type::text AS business_type, auto_publish_articles
  FROM organizations
  WHERE id = $1::uuid AND deleted_at IS NULL
  LIMIT 1
`;

export const FIND_USER_ORG_PRIMARY_ROLE_SQL = `
  SELECT r.code, r.name
  FROM memberships m
  JOIN membership_roles mr ON mr.membership_id = m.id AND mr.organization_id = m.organization_id
  JOIN roles r ON r.id = mr.role_id AND r.organization_id = m.organization_id
  WHERE m.organization_id = $1::uuid AND m.user_id = $2::uuid AND m.status = 'ACTIVE'
  ORDER BY
    CASE r.code
      WHEN 'VETERINARIAN' THEN 1
      WHEN 'ORG_OWNER' THEN 2
      WHEN 'BRANCH_MANAGER' THEN 3
      WHEN 'PHARMACIST' THEN 4
      WHEN 'VET_NURSE' THEN 5
      WHEN 'GROOMER' THEN 6
      ELSE 10
    END ASC
  LIMIT 1
`;

export const LIST_ORG_BRANCHES_FOR_ARTICLE_SQL = `
  SELECT b.id, b.code, b.name,
         COALESCE(bpp.city, b.city_code) AS city,
         COALESCE(bpp.is_listed, false) AS is_listed
  FROM branches b
  LEFT JOIN branch_public_profiles bpp
    ON bpp.branch_id = b.id AND bpp.organization_id = b.organization_id
  WHERE b.organization_id = $1::uuid
    AND b.deleted_at IS NULL
    AND b.is_active = true
  ORDER BY b.name ASC
`;

export const INSERT_EDITORIAL_ARTICLE_SQL = `
  INSERT INTO platform_cms_articles (
    id, slug, title, summary, category, reading_minutes, cover_image_url,
    target_discover_href, target_discover_label, recommended_business_type,
    keywords_json, sections_json, faqs_json,
    content_json, content_html,
    author_type, author_user_id, author_organization_id, author_branch_id,
    author_name, author_role, author_org_slug, author_org_name, author_org_logo_url,
    author_branch_code, author_branch_name, author_branch_city,
    author_avatar_url, author_pet_name, species_tag,
    moderation_status, moderation_note,
    is_published, published_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5, $6,
    $7, $8, $9,
    $10::jsonb, '[]'::jsonb, $11::jsonb,
    $12::jsonb, $13,
    $14, $15::uuid, $16::uuid, $17::uuid,
    $18, $19, $20, $21, $22,
    $23, $24, $25,
    $26, $27, $28,
    $29, NULL,
    $30, NOW(), NOW(), NOW()
  )
  RETURNING ${ARTICLE_FULL_COLUMNS}
`;

export const UPDATE_EDITORIAL_ARTICLE_SQL = `
  UPDATE platform_cms_articles
  SET slug = COALESCE($2, slug),
      title = COALESCE($3, title),
      summary = COALESCE($4, summary),
      category = COALESCE($5, category),
      reading_minutes = COALESCE($6, reading_minutes),
      cover_image_url = $7,
      target_discover_href = COALESCE($8, target_discover_href),
      target_discover_label = COALESCE($9, target_discover_label),
      keywords_json = COALESCE($10::jsonb, keywords_json),
      faqs_json = COALESCE($11::jsonb, faqs_json),
      content_json = CASE
        WHEN $12::jsonb IS NOT NULL THEN $12::jsonb
        WHEN $13::text IS NOT NULL THEN NULL
        ELSE content_json
      END,
      content_html = COALESCE($13, content_html),
      author_branch_id = $14::uuid,
      author_branch_code = $15,
      author_branch_name = $16,
      author_branch_city = $17,
      author_pet_name = $18,
      species_tag = COALESCE($19, species_tag),
      moderation_status = COALESCE($20, moderation_status),
      moderation_note = CASE
        WHEN $20 = 'PUBLISHED' THEN NULL
        ELSE moderation_note
      END,
      is_published = COALESCE($21, is_published),
      published_at = CASE
        WHEN is_published = false AND COALESCE($21, is_published) = true THEN NOW()
        ELSE published_at
      END,
      updated_at = NOW()
  WHERE id = $1::uuid
  RETURNING ${ARTICLE_FULL_COLUMNS}
`;

export const MODERATE_ARTICLE_SQL = `
  UPDATE platform_cms_articles
  SET moderation_status = $2,
      is_published = $3,
      moderation_note = $4,
      reviewed_by_user_id = $5::uuid,
      reviewed_at = NOW(),
      published_at = CASE
        WHEN is_published = false AND $3 = true THEN NOW()
        ELSE published_at
      END,
      updated_at = NOW()
  WHERE id = $1::uuid
  RETURNING ${ARTICLE_FULL_COLUMNS}
`;

export const COUNT_ARTICLE_REPORTS_SQL = `
  SELECT COUNT(*)::int AS total
  FROM platform_cms_article_reports r
  WHERE ($1::text IS NULL OR r.status = $1::text)
`;

export const LIST_ARTICLE_REPORTS_SQL = `
  SELECT r.id, r.article_id, a.slug AS article_slug, a.title AS article_title,
         a.author_name, a.author_type, a.moderation_status,
         r.reporter_user_id, u.full_name AS reporter_name, u.email AS reporter_email,
         r.reason, r.details, r.status, r.resolution_note, r.resolved_at, r.created_at
  FROM platform_cms_article_reports r
  JOIN platform_cms_articles a ON a.id = r.article_id
  JOIN users u ON u.id = r.reporter_user_id
  WHERE ($1::text IS NULL OR r.status = $1::text)
  ORDER BY
    CASE r.status WHEN 'OPEN' THEN 0 ELSE 1 END ASC,
    r.created_at DESC
  LIMIT $2 OFFSET $3
`;

export const RESOLVE_ARTICLE_REPORT_SQL = `
  UPDATE platform_cms_article_reports
  SET status = $2,
      resolution_note = $3,
      resolved_by_user_id = $4::uuid,
      resolved_at = NOW()
  WHERE id = $1::uuid
  RETURNING id, article_id, status, resolution_note, resolved_at
`;

export const UPDATE_ORG_AUTO_PUBLISH_ARTICLES_SQL = `
  UPDATE organizations
  SET auto_publish_articles = $2,
      updated_at = NOW()
  WHERE id = $1::uuid AND deleted_at IS NULL
  RETURNING id, slug, name, auto_publish_articles
`;
