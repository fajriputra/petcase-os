export const COUNT_CMS_ARTICLES_SQL = `
  SELECT COUNT(*)::int AS total
  FROM platform_cms_articles
  WHERE ($1::boolean IS NULL OR is_published = $1::boolean)
    AND ($2::text IS NULL OR lower(category) = lower($2::text))
    AND (
      $3::text IS NULL
      OR title ILIKE '%' || $3::text || '%'
      OR summary ILIKE '%' || $3::text || '%'
      OR category ILIKE '%' || $3::text || '%'
      OR slug ILIKE '%' || $3::text || '%'
      OR COALESCE(author_name, '') ILIKE '%' || $3::text || '%'
    )
`;

export const LIST_CMS_ARTICLES_PAGED_SQL = `
  SELECT id, slug, title, summary, category, reading_minutes, cover_image_url,
         target_discover_href, target_discover_label, recommended_business_type,
         keywords_json, sections_json, faqs_json,
         author_name, author_role, author_org_slug, author_branch_code,
         is_published, published_at, created_at, updated_at
  FROM platform_cms_articles
  WHERE ($1::boolean IS NULL OR is_published = $1::boolean)
    AND ($2::text IS NULL OR lower(category) = lower($2::text))
    AND (
      $3::text IS NULL
      OR title ILIKE '%' || $3::text || '%'
      OR summary ILIKE '%' || $3::text || '%'
      OR category ILIKE '%' || $3::text || '%'
      OR slug ILIKE '%' || $3::text || '%'
      OR COALESCE(author_name, '') ILIKE '%' || $3::text || '%'
    )
  ORDER BY published_at DESC, created_at DESC
  LIMIT $4 OFFSET $5
`;

export const FIND_CMS_ARTICLE_BY_SLUG_SQL = `
  SELECT id, slug, title, summary, category, reading_minutes, cover_image_url,
         target_discover_href, target_discover_label, recommended_business_type,
         keywords_json, sections_json, faqs_json,
         author_name, author_role, author_org_slug, author_branch_code,
         is_published, published_at, created_at, updated_at
  FROM platform_cms_articles
  WHERE slug = $1 AND ($2::boolean = false OR is_published = true)
  LIMIT 1
`;

export const FIND_CMS_ARTICLE_BY_ID_SQL = `
  SELECT id, slug, title, summary, category, reading_minutes, cover_image_url,
         target_discover_href, target_discover_label, recommended_business_type,
         keywords_json, sections_json, faqs_json,
         author_name, author_role, author_org_slug, author_branch_code,
         is_published, published_at, created_at, updated_at
  FROM platform_cms_articles
  WHERE id = $1::uuid
  LIMIT 1
`;

export const INSERT_CMS_ARTICLE_SQL = `
  INSERT INTO platform_cms_articles (
    id, slug, title, summary, category, reading_minutes, cover_image_url,
    target_discover_href, target_discover_label, recommended_business_type,
    keywords_json, sections_json, faqs_json,
    author_name, author_role, author_org_slug, author_branch_code,
    is_published, published_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5, $6,
    $7, $8, $9,
    $10::jsonb, $11::jsonb, $12::jsonb,
    $13, $14, $15, $16,
    $17, NOW(), NOW(), NOW()
  )
  RETURNING id, slug, title, summary, category, reading_minutes, cover_image_url,
            target_discover_href, target_discover_label, recommended_business_type,
            keywords_json, sections_json, faqs_json,
            author_name, author_role, author_org_slug, author_branch_code,
            is_published, published_at, created_at, updated_at
`;

export const UPDATE_CMS_ARTICLE_SQL = `
  UPDATE platform_cms_articles
  SET slug = COALESCE($2, slug),
      title = COALESCE($3, title),
      summary = COALESCE($4, summary),
      category = COALESCE($5, category),
      reading_minutes = COALESCE($6, reading_minutes),
      cover_image_url = $7,
      target_discover_href = COALESCE($8, target_discover_href),
      target_discover_label = COALESCE($9, target_discover_label),
      recommended_business_type = COALESCE($10, recommended_business_type),
      keywords_json = COALESCE($11::jsonb, keywords_json),
      sections_json = COALESCE($12::jsonb, sections_json),
      faqs_json = COALESCE($13::jsonb, faqs_json),
      author_name = $14,
      author_role = $15,
      author_org_slug = $16,
      author_branch_code = $17,
      is_published = COALESCE($18, is_published),
      published_at = CASE
        WHEN is_published = false AND COALESCE($18, is_published) = true THEN NOW()
        ELSE published_at
      END,
      updated_at = NOW()
  WHERE id = $1::uuid
  RETURNING id, slug, title, summary, category, reading_minutes, cover_image_url,
            target_discover_href, target_discover_label, recommended_business_type,
            keywords_json, sections_json, faqs_json,
            author_name, author_role, author_org_slug, author_branch_code,
            is_published, published_at, created_at, updated_at
`;

export const DELETE_CMS_ARTICLE_SQL = `
  DELETE FROM platform_cms_articles WHERE id = $1::uuid RETURNING id
`;

export const LIST_PLATFORM_SITE_SETTINGS_SQL = `
  SELECT key, value_json, updated_at
  FROM platform_site_settings
  ORDER BY key ASC
`;

export const UPSERT_PLATFORM_SITE_SETTING_SQL = `
  INSERT INTO platform_site_settings (key, value_json, updated_by_user_id, updated_at)
  VALUES ($1, $2::jsonb, $3::uuid, NOW())
  ON CONFLICT (key) DO UPDATE SET
    value_json = EXCLUDED.value_json,
    updated_by_user_id = EXCLUDED.updated_by_user_id,
    updated_at = NOW()
  RETURNING key, value_json, updated_at
`;

export const PLATFORM_OVERVIEW_COUNTS_SQL = `
  SELECT
    (SELECT count(*)::text FROM organizations WHERE deleted_at IS NULL) AS total_organizations,
    (SELECT count(*)::text FROM organizations WHERE deleted_at IS NULL AND status = 'ACTIVE') AS active_organizations,
    (SELECT count(*)::text FROM users WHERE is_active = true) AS total_users,
    (SELECT count(*)::text FROM platform_cms_articles WHERE is_published = true) AS published_articles,
    (SELECT count(*)::text FROM platform_cms_articles WHERE is_published = false) AS draft_articles
`;

export const LIST_PLATFORM_ORGANIZATION_OPTIONS_SQL = `
  SELECT id, name, slug, status::text AS status
  FROM organizations
  WHERE deleted_at IS NULL
    AND (
      $1::text IS NULL
      OR name ILIKE '%' || $1::text || '%'
      OR slug ILIKE '%' || $1::text || '%'
    )
  ORDER BY name ASC
  LIMIT 200
`;

export const LIST_PLATFORM_TENANT_SUMMARIES_SQL = `
  SELECT
    o.id,
    o.slug,
    o.name,
    o.business_type,
    o.status::text AS status,
    o.created_at
  FROM organizations o
  WHERE o.deleted_at IS NULL
  ORDER BY o.created_at DESC
  LIMIT 200
`;

export const LIST_ALL_ACTIVE_ORG_IDS_SQL = `
  SELECT id
  FROM organizations
  WHERE deleted_at IS NULL
  ORDER BY created_at DESC
`;

export const FIND_ACTIVE_BRANCH_FOR_ORG_SQL = `
  SELECT id, is_active
  FROM branches
  WHERE id = $1::uuid AND organization_id = $2::uuid AND deleted_at IS NULL
  LIMIT 1
`;

export const FIND_TENANT_ORG_STATS_SQL = `
  SELECT
    (SELECT count(*)::text FROM branches WHERE organization_id = $1::uuid AND deleted_at IS NULL AND is_active = true) AS active_branches,
    (SELECT count(*)::text FROM memberships WHERE organization_id = $1::uuid AND status = 'ACTIVE') AS active_staff,
    (SELECT count(*)::text FROM outbox_events WHERE organization_id = $1::uuid AND status = 'PENDING') AS pending_outbox,
    (SELECT count(*)::text FROM outbox_events WHERE organization_id = $1::uuid AND status = 'FAILED') AS failed_outbox
`;

export const FIND_TENANT_LATEST_SUBSCRIPTION_WITH_PRICE_SQL = `
  SELECT s.status::text AS status, p.code AS plan_code, p.name AS plan_name, p.price_amount::text AS price_amount
  FROM subscriptions s
  JOIN plans p ON p.id = s.plan_id
  WHERE s.organization_id = $1::uuid
  ORDER BY s.created_at DESC
  LIMIT 1
`;

export const LIST_TENANT_BRANCHES_WITH_SHOWCASE_SQL = `
  SELECT
    b.id,
    b.organization_id,
    b.code,
    b.name,
    COALESCE(bpp.city, b.city_code) AS city,
    COALESCE(bpp.province, b.province_code) AS province,
    b.is_active,
    bpp.is_listed,
    er.metadata AS showcase_metadata
  FROM branches b
  LEFT JOIN branch_public_profiles bpp
    ON bpp.branch_id = b.id AND bpp.organization_id = b.organization_id
  LEFT JOIN external_references er
    ON er.organization_id = b.organization_id
   AND er.provider = 'PAWSNORA_SHOWCASE'
   AND er.entity_type = 'BRANCH_SHOWCASE'
   AND er.entity_id = b.id
  WHERE b.organization_id = $1::uuid AND b.deleted_at IS NULL
  ORDER BY b.created_at ASC
`;

export const LIST_TENANT_AUDIT_LOGS_FOR_PLATFORM_SQL = `
  SELECT
    al.id,
    al.organization_id,
    o.name AS organization_name,
    o.slug AS organization_slug,
    al.branch_id,
    al.actor_user_id,
    u.email AS actor_email,
    u.full_name AS actor_name,
    al.actor_type::text AS actor_type,
    al.action,
    al.resource_type,
    al.resource_id,
    al.outcome::text AS outcome,
    al.ip_address,
    al.correlation_id,
    al.metadata,
    al.created_at
  FROM audit_logs al
  LEFT JOIN organizations o ON o.id = al.organization_id
  LEFT JOIN users u ON u.id = al.actor_user_id
  WHERE al.organization_id = $1::uuid
    AND ($2::text IS NULL OR al.action ILIKE '%' || $2::text || '%')
    AND ($3::text IS NULL OR al.outcome::text = $3::text)
    AND (
      $4::text IS NULL
      OR al.action ILIKE '%' || $4::text || '%'
      OR al.resource_type ILIKE '%' || $4::text || '%'
      OR COALESCE(u.email, '') ILIKE '%' || $4::text || '%'
      OR COALESCE(u.full_name, '') ILIKE '%' || $4::text || '%'
    )
    AND ($5::timestamptz IS NULL OR al.created_at >= $5::timestamptz)
    AND ($6::timestamptz IS NULL OR al.created_at <= $6::timestamptz)
  ORDER BY al.created_at DESC
  LIMIT $7
`;

export const LIST_SYSTEM_AUDIT_LOGS_FOR_PLATFORM_SQL = `
  SELECT
    al.id,
    al.organization_id,
    NULL::text AS organization_name,
    NULL::text AS organization_slug,
    al.branch_id,
    al.actor_user_id,
    u.email AS actor_email,
    u.full_name AS actor_name,
    al.actor_type::text AS actor_type,
    al.action,
    al.resource_type,
    al.resource_id,
    al.outcome::text AS outcome,
    al.ip_address,
    al.correlation_id,
    al.metadata,
    al.created_at
  FROM audit_logs al
  LEFT JOIN users u ON u.id = al.actor_user_id
  WHERE al.organization_id IS NULL
    AND ($1::text IS NULL OR al.action ILIKE '%' || $1::text || '%')
    AND ($2::text IS NULL OR al.outcome::text = $2::text)
    AND (
      $3::text IS NULL
      OR al.action ILIKE '%' || $3::text || '%'
      OR al.resource_type ILIKE '%' || $3::text || '%'
      OR COALESCE(u.email, '') ILIKE '%' || $3::text || '%'
      OR COALESCE(u.full_name, '') ILIKE '%' || $3::text || '%'
    )
    AND ($4::timestamptz IS NULL OR al.created_at >= $4::timestamptz)
    AND ($5::timestamptz IS NULL OR al.created_at <= $5::timestamptz)
  ORDER BY al.created_at DESC
  LIMIT $6
`;

export const UPDATE_PLATFORM_PLAN_SQL = `
  UPDATE plans
  SET name = COALESCE($2, name),
      description = COALESCE($3, description),
      price_amount = COALESCE($4::numeric, price_amount),
      updated_at = NOW()
  WHERE code = $1
  RETURNING id, code, name, description, price_amount::text AS price_amount
`;

export const UPSERT_PLATFORM_PLAN_LIMIT_SQL = `
  INSERT INTO plan_entitlements (
    id, plan_id, feature_code, entitlement_type,
    is_enabled, limit_value, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, $2, 'LIMIT'::"EntitlementType",
    true, $3, NOW(), NOW()
  )
  ON CONFLICT (plan_id, feature_code) DO UPDATE SET
    entitlement_type = 'LIMIT'::"EntitlementType",
    is_enabled = true,
    limit_value = EXCLUDED.limit_value,
    updated_at = NOW()
`;

export const FIND_ORG_LATEST_SUBSCRIPTION_FOR_SYNC_SQL = `
  SELECT plan_id, status::text AS status
  FROM subscriptions
  WHERE organization_id = $1::uuid
  ORDER BY created_at DESC
  LIMIT 1
`;

export const SYNC_ORG_PLAN_ENTITLEMENT_LIMIT_SQL = `
  INSERT INTO organization_entitlements (
    id, organization_id, feature_code, entitlement_type,
    is_enabled, limit_value, source, effective_from, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, $2, 'LIMIT'::"EntitlementType",
    true, $3, 'PLAN', NOW(), NOW(), NOW()
  )
  ON CONFLICT (organization_id, feature_code) DO UPDATE SET
    entitlement_type = EXCLUDED.entitlement_type,
    is_enabled = EXCLUDED.is_enabled,
    limit_value = EXCLUDED.limit_value,
    updated_at = NOW()
  WHERE organization_entitlements.source = 'PLAN'
  RETURNING id
`;
