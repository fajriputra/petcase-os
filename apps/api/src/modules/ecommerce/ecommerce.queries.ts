export const SELECT_PUBLIC_BRANCHES_SQL = `
  SELECT *
  FROM branch_public_profiles
  WHERE is_listed = true
  ORDER BY is_emergency_ready DESC, is_24_hours DESC, average_rating DESC, branch_name ASC
`;

/**
 * Query spasial berbasis indeks B-Tree (latitude, longitude) untuk pencarian area peta (viewport bounds)
 * maupun filter radius GPS cepat dengan perhitungan Haversine langsung di PostgreSQL.
 */
export const SELECT_PUBLIC_BRANCHES_GEO_BOUNDED_SQL = `
  SELECT
    p.*,
    CASE
      WHEN $5::double precision IS NOT NULL AND $6::double precision IS NOT NULL THEN
        ROUND(
          (
            6371.0 * 2.0 * ASIN(
              SQRT(
                GREATEST(
                  0.0,
                  LEAST(
                    1.0,
                    POWER(SIN(RADIANS((p.latitude::double precision - $5::double precision) / 2.0)), 2) +
                    COS(RADIANS($5::double precision)) *
                    COS(RADIANS(p.latitude::double precision)) *
                    POWER(SIN(RADIANS((p.longitude::double precision - $6::double precision) / 2.0)), 2)
                  )
                )
              )
            )
          )::numeric,
          2
        )::double precision
      ELSE NULL
    END AS distance_km
  FROM branch_public_profiles p
  WHERE p.is_listed = true
    AND p.latitude IS NOT NULL
    AND p.longitude IS NOT NULL
    AND p.latitude BETWEEN $1::numeric AND $2::numeric
    AND p.longitude BETWEEN $3::numeric AND $4::numeric
  ORDER BY distance_km ASC NULLS LAST, p.average_rating DESC, p.branch_name ASC
`;

export const SELECT_PUBLIC_BRANCH_BY_SLUG_CODE_SQL = `
  SELECT *
  FROM branch_public_profiles
  WHERE org_slug = $1 AND branch_code = $2 AND is_listed = true
  LIMIT 1
`;

export const SELECT_BRANCH_PROFILE_BY_BRANCH_SQL = `
  SELECT *
  FROM branch_public_profiles
  WHERE organization_id = $1 AND branch_id = $2
  LIMIT 1
`;

export const SELECT_BRANCH_SNAPSHOT_FOR_PROFILE_SQL = `
  SELECT
    o.slug AS org_slug,
    o.name AS org_name,
    o.business_type::text AS business_type,
    b.id AS branch_id,
    b.code AS branch_code,
    b.name AS branch_name,
    b.address,
    b.city_code AS city,
    b.province_code AS province,
    b.district_code AS district,
    b.village_code AS subdistrict,
    b.postal_code,
    b.biteship_area_id,
    COALESCE(b.emergency_phone, b.phone) AS phone,
    b.latitude,
    b.longitude,
    b.is_24_hours,
    b.is_emergency_ready,
    b.is_active
  FROM branches b
  JOIN organizations o ON o.id = b.organization_id
  WHERE b.organization_id = $1 AND b.id = $2 AND b.deleted_at IS NULL
  LIMIT 1
`;

export const SYNC_BRANCH_PUBLIC_LISTED_SQL = `
  UPDATE branches
  SET is_public_listed = $3, updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
`;

export const SELECT_BRANCH_HOURS_SQL = `
  SELECT day_of_week, is_closed, open_time, close_time
  FROM branch_operating_hours
  WHERE organization_id = $1 AND branch_id = $2
  ORDER BY day_of_week ASC
`;

export const UPSERT_BRANCH_PUBLIC_PROFILE_SQL = `
  INSERT INTO branch_public_profiles (
    id, organization_id, branch_id, org_slug, org_name, business_type,
    branch_code, branch_name, address, city, province, district, subdistrict,
    postal_code, biteship_area_id, phone,
    latitude, longitude, is_24_hours, is_emergency_ready, operating_hours_json,
    is_listed, headline, description, accepts_online_booking, accepts_ecommerce,
    require_booking_deposit, booking_deposit_type, booking_deposit_value,
    delivery_radius_km, supported_couriers_json, base_shipping_fee,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, $7, $8, $9, $10, $25, $26,
    $27, $28, $11,
    $12, $13, $14, $15, $16::jsonb,
    $17, $18, $19, $20, $21,
    $29, $30, $31::numeric(20,4),
    $22, $23::jsonb, $24,
    NOW(), NOW()
  )
  ON CONFLICT (branch_id) DO UPDATE SET
    org_slug = EXCLUDED.org_slug,
    org_name = EXCLUDED.org_name,
    business_type = EXCLUDED.business_type,
    branch_code = EXCLUDED.branch_code,
    branch_name = EXCLUDED.branch_name,
    address = EXCLUDED.address,
    city = EXCLUDED.city,
    province = EXCLUDED.province,
    district = EXCLUDED.district,
    subdistrict = EXCLUDED.subdistrict,
    postal_code = EXCLUDED.postal_code,
    biteship_area_id = EXCLUDED.biteship_area_id,
    phone = EXCLUDED.phone,
    latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude,
    is_24_hours = EXCLUDED.is_24_hours,
    is_emergency_ready = EXCLUDED.is_emergency_ready,
    operating_hours_json = EXCLUDED.operating_hours_json,
    is_listed = EXCLUDED.is_listed,
    headline = EXCLUDED.headline,
    description = EXCLUDED.description,
    accepts_online_booking = EXCLUDED.accepts_online_booking,
    accepts_ecommerce = EXCLUDED.accepts_ecommerce,
    require_booking_deposit = EXCLUDED.require_booking_deposit,
    booking_deposit_type = EXCLUDED.booking_deposit_type,
    booking_deposit_value = EXCLUDED.booking_deposit_value,
    delivery_radius_km = EXCLUDED.delivery_radius_km,
    supported_couriers_json = EXCLUDED.supported_couriers_json,
    base_shipping_fee = EXCLUDED.base_shipping_fee,
    updated_at = NOW()
  RETURNING *
`;

export const SELECT_PUBLIC_SERVICES_SQL = `
  SELECT id, code, name, category::text AS category, duration_minutes, default_price::text AS base_price
  FROM services
  WHERE organization_id = $1 AND is_active = true AND deleted_at IS NULL
  ORDER BY name ASC
  LIMIT 50
`;

export const SELECT_PUBLIC_PRODUCTS_SQL = `
  WITH fulfillment_wh AS (
    SELECT id
    FROM warehouses
    WHERE organization_id = $1
      AND branch_id = $2
      AND is_active = true
      AND deleted_at IS NULL
    ORDER BY created_at ASC
    LIMIT 1
  ),
  catalog AS (
    SELECT
      pv.id AS variant_id,
      p.id AS product_id,
      pv.sku,
      p.name AS product_name,
      pv.name AS variant_name,
      p.kind::text AS kind,
      p.image_url,
      pv.base_unit,
      pv.sell_price::text AS sell_price,
      GREATEST(
        0::numeric(20,4),
        COALESCE((
          SELECT SUM(sb.quantity_on_hand)
          FROM stock_balances sb
          JOIN warehouses w
            ON w.id = sb.warehouse_id
           AND w.organization_id = sb.organization_id
          LEFT JOIN product_batches pb
            ON pb.id = sb.batch_id
           AND pb.organization_id = sb.organization_id
           AND pb.warehouse_id = sb.warehouse_id
           AND pb.product_variant_id = sb.product_variant_id
          WHERE sb.organization_id = pv.organization_id
            AND sb.product_variant_id = pv.id
            AND sb.warehouse_id = (SELECT id FROM fulfillment_wh)
            AND w.branch_id = $2
            AND w.is_active = true
            AND w.deleted_at IS NULL
            AND sb.quantity_on_hand > 0
            AND (
              sb.batch_id IS NULL
              OR (
                pb.id IS NOT NULL
                AND pb.is_recalled = false
                AND (pb.expires_at IS NULL OR pb.expires_at >= CURRENT_DATE)
              )
            )
        ), 0) - COALESCE((
          SELECT SUM(sr.quantity)
          FROM stock_reservations sr
          WHERE sr.organization_id = pv.organization_id
            AND sr.branch_id = $2
            AND sr.warehouse_id = (SELECT id FROM fulfillment_wh)
            AND sr.product_variant_id = pv.id
            AND sr.status = 'ACTIVE'::"StockReservationStatus"
            AND (sr.expires_at IS NULL OR sr.expires_at > NOW())
        ), 0)
      ) AS available_stock_num
    FROM product_variants pv
    JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
    WHERE pv.organization_id = $1
      AND pv.is_active = true
      AND pv.deleted_at IS NULL
      AND p.is_active = true
      AND p.deleted_at IS NULL
      AND p.kind = 'RETAIL'
  )
  SELECT
    variant_id,
    product_id,
    sku,
    product_name,
    variant_name,
    kind,
    image_url,
    base_unit,
    sell_price,
    available_stock_num::text AS available_stock
  FROM catalog
  ORDER BY (available_stock_num > 0) DESC, product_name ASC, variant_name ASC
  LIMIT 200
`;

export const COUNT_PUBLIC_BRANCH_PRODUCTS_SQL = `
  WITH fulfillment_wh AS (
    SELECT id
    FROM warehouses
    WHERE organization_id = $1
      AND branch_id = $2
      AND is_active = true
      AND deleted_at IS NULL
    ORDER BY created_at ASC
    LIMIT 1
  )
  SELECT COUNT(*)::int AS total
  FROM product_variants pv
  JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
  WHERE pv.organization_id = $1
    AND pv.is_active = true
    AND pv.deleted_at IS NULL
    AND p.is_active = true
    AND p.deleted_at IS NULL
    AND p.kind = 'RETAIL'
    AND (
      $3::text IS NULL
      OR p.name ILIKE '%' || $3::text || '%'
      OR pv.name ILIKE '%' || $3::text || '%'
      OR pv.sku ILIKE '%' || $3::text || '%'
    )
    AND (
      $4::boolean = false
      OR (
        COALESCE((
          SELECT SUM(sb.quantity_on_hand)
          FROM stock_balances sb
          JOIN warehouses w
            ON w.id = sb.warehouse_id
           AND w.organization_id = sb.organization_id
          LEFT JOIN product_batches pb
            ON pb.id = sb.batch_id
           AND pb.organization_id = sb.organization_id
           AND pb.warehouse_id = sb.warehouse_id
           AND pb.product_variant_id = sb.product_variant_id
          WHERE sb.organization_id = pv.organization_id
            AND sb.product_variant_id = pv.id
            AND sb.warehouse_id = (SELECT id FROM fulfillment_wh)
            AND w.branch_id = $2
            AND w.is_active = true
            AND w.deleted_at IS NULL
            AND sb.quantity_on_hand > 0
            AND (
              sb.batch_id IS NULL
              OR (
                pb.id IS NOT NULL
                AND pb.is_recalled = false
                AND (pb.expires_at IS NULL OR pb.expires_at >= CURRENT_DATE)
              )
            )
        ), 0) - COALESCE((
          SELECT SUM(sr.quantity)
          FROM stock_reservations sr
          WHERE sr.organization_id = pv.organization_id
            AND sr.branch_id = $2
            AND sr.warehouse_id = (SELECT id FROM fulfillment_wh)
            AND sr.product_variant_id = pv.id
            AND sr.status = 'ACTIVE'::"StockReservationStatus"
            AND (sr.expires_at IS NULL OR sr.expires_at > NOW())
        ), 0)
      ) > 0
    )
`;

export const SELECT_PUBLIC_BRANCH_PRODUCTS_PAGED_SQL = `
  WITH fulfillment_wh AS (
    SELECT id
    FROM warehouses
    WHERE organization_id = $1
      AND branch_id = $2
      AND is_active = true
      AND deleted_at IS NULL
    ORDER BY created_at ASC
    LIMIT 1
  ),
  catalog AS (
    SELECT
      pv.id AS variant_id,
      p.id AS product_id,
      pv.sku,
      p.name AS product_name,
      pv.name AS variant_name,
      p.kind::text AS kind,
      p.image_url,
      pv.base_unit,
      pv.sell_price::text AS sell_price,
      GREATEST(
        0::numeric(20,4),
        COALESCE((
          SELECT SUM(sb.quantity_on_hand)
          FROM stock_balances sb
          JOIN warehouses w
            ON w.id = sb.warehouse_id
           AND w.organization_id = sb.organization_id
          LEFT JOIN product_batches pb
            ON pb.id = sb.batch_id
           AND pb.organization_id = sb.organization_id
           AND pb.warehouse_id = sb.warehouse_id
           AND pb.product_variant_id = sb.product_variant_id
          WHERE sb.organization_id = pv.organization_id
            AND sb.product_variant_id = pv.id
            AND sb.warehouse_id = (SELECT id FROM fulfillment_wh)
            AND w.branch_id = $2
            AND w.is_active = true
            AND w.deleted_at IS NULL
            AND sb.quantity_on_hand > 0
            AND (
              sb.batch_id IS NULL
              OR (
                pb.id IS NOT NULL
                AND pb.is_recalled = false
                AND (pb.expires_at IS NULL OR pb.expires_at >= CURRENT_DATE)
              )
            )
        ), 0) - COALESCE((
          SELECT SUM(sr.quantity)
          FROM stock_reservations sr
          WHERE sr.organization_id = pv.organization_id
            AND sr.branch_id = $2
            AND sr.warehouse_id = (SELECT id FROM fulfillment_wh)
            AND sr.product_variant_id = pv.id
            AND sr.status = 'ACTIVE'::"StockReservationStatus"
            AND (sr.expires_at IS NULL OR sr.expires_at > NOW())
        ), 0)
      ) AS available_stock_num
    FROM product_variants pv
    JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
    WHERE pv.organization_id = $1
      AND pv.is_active = true
      AND pv.deleted_at IS NULL
      AND p.is_active = true
      AND p.deleted_at IS NULL
      AND p.kind = 'RETAIL'
      AND (
        $3::text IS NULL
        OR p.name ILIKE '%' || $3::text || '%'
        OR pv.name ILIKE '%' || $3::text || '%'
        OR pv.sku ILIKE '%' || $3::text || '%'
      )
  )
  SELECT
    variant_id,
    product_id,
    sku,
    product_name,
    variant_name,
    kind,
    image_url,
    base_unit,
    sell_price,
    available_stock_num::text AS available_stock
  FROM catalog
  WHERE ($4::boolean = false OR available_stock_num > 0)
  ORDER BY (available_stock_num > 0) DESC, product_name ASC, variant_name ASC
  LIMIT $5 OFFSET $6
`;

export const SELECT_ORG_BRANCHES_QRIS_AVAILABILITY_SQL = `
  SELECT
    b.id AS branch_id,
    (
      EXISTS (
        SELECT 1
        FROM integration_credentials ic
        WHERE ic.organization_id = $1
          AND ic.provider = 'COOLPAY'
          AND ic.is_active = true
      )
      OR (
        b.static_qris_file_asset_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM file_assets fa
          WHERE fa.id = b.static_qris_file_asset_id
            AND fa.organization_id = b.organization_id
            AND fa.deleted_at IS NULL
        )
      )
    ) AS has_qris
  FROM branches b
  WHERE b.organization_id = $1
    AND b.id = ANY($2::uuid[])
    AND b.deleted_at IS NULL
`;

export const SELECT_BRANCH_REVIEWS_SQL = `
  SELECT id, branch_id, customer_name, rating, comment, verified_source_type,
         is_published, reply_text, replied_at, created_at
  FROM branch_reviews
  WHERE organization_id = $1 AND branch_id = $2
    AND ($3::boolean = false OR is_published = true)
  ORDER BY created_at DESC
  LIMIT 50
`;

export const COUNT_BRANCH_REVIEWS_SQL = `
  SELECT COUNT(*)::int AS total
  FROM branch_reviews
  WHERE organization_id = $1 AND branch_id = $2
    AND ($3::boolean = false OR is_published = true)
    AND (
      $4::text IS NULL
      OR customer_name ILIKE '%' || $4::text || '%'
      OR COALESCE(comment, '') ILIKE '%' || $4::text || '%'
    )
`;

export const SELECT_BRANCH_REVIEWS_PAGED_SQL = `
  SELECT id, branch_id, customer_name, rating, comment, verified_source_type,
         is_published, reply_text, replied_at, created_at
  FROM branch_reviews
  WHERE organization_id = $1 AND branch_id = $2
    AND ($3::boolean = false OR is_published = true)
    AND (
      $4::text IS NULL
      OR customer_name ILIKE '%' || $4::text || '%'
      OR COALESCE(comment, '') ILIKE '%' || $4::text || '%'
    )
  ORDER BY created_at DESC
  LIMIT $5 OFFSET $6
`;

export const INSERT_BRANCH_REVIEW_SQL = `
  INSERT INTO branch_reviews (
    id, organization_id, branch_id, customer_name, rating, comment,
    verified_source_type, is_published, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, true, NOW(), NOW())
  RETURNING id, branch_id, customer_name, rating, comment, verified_source_type,
            is_published, reply_text, replied_at, created_at
`;

export const REFRESH_BRANCH_RATING_SQL = `
  UPDATE branch_public_profiles
  SET
    average_rating = COALESCE((
      SELECT ROUND(AVG(rating)::numeric, 2)
      FROM branch_reviews
      WHERE organization_id = $1 AND branch_id = $2 AND is_published = true
    ), 0),
    review_count = (
      SELECT COUNT(*)::int
      FROM branch_reviews
      WHERE organization_id = $1 AND branch_id = $2 AND is_published = true
    ),
    updated_at = NOW()
  WHERE organization_id = $1 AND branch_id = $2
`;

export const REPLY_BRANCH_REVIEW_SQL = `
  UPDATE branch_reviews
  SET reply_text = $3, replied_at = NOW(), updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
  RETURNING id, branch_id, customer_name, rating, comment, verified_source_type,
            is_published, reply_text, replied_at, created_at
`;

export const INSERT_PUBLIC_BOOKING_SQL = `
  INSERT INTO public_booking_requests (
    id, organization_id, branch_id, booking_code, service_id, service_name_snapshot,
    service_price_snapshot, discount_amount, deposit_required_amount, deposit_paid_amount, deposit_status,
    customer_name, customer_phone, customer_email, pet_name, species_label, user_pet_id,
    requested_start_at, notes, voucher_code, status, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $14::numeric(20,4), $15::numeric(20,4), $16::numeric(20,4), 0, $17,
    $6, $7, $8, $9, $10, $18::uuid,
    $11, $12, $13, 'PENDING', NOW(), NOW()
  )
  RETURNING *
`;

export const VERIFY_ACTIVE_USER_PET_SQL = `
  SELECT id, owner_user_id
  FROM user_pets
  WHERE id = $1::uuid AND deleted_at IS NULL
  LIMIT 1
`;

export const ECOMMERCE_FIND_VERIFIED_PORTAL_USERS_SQL = `
  SELECT id
  FROM users
  WHERE is_active = true
    AND (
      ($1::text IS NOT NULL AND email_verified_at IS NOT NULL AND LOWER(email) = LOWER($1::text))
      OR ($2::text IS NOT NULL AND phone_verified_at IS NOT NULL AND phone_normalized = $2::text)
    )
  LIMIT 2
`;

export const UPDATE_PUBLIC_BOOKING_DEPOSIT_PROOF_SQL = `
  UPDATE public_booking_requests
  SET deposit_payment_proof_url = $3,
      deposit_sender_note = $4,
      updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
  RETURNING *
`;

export const VERIFY_ONLINE_BOOKING_DEPOSIT_SQL = `
  UPDATE public_booking_requests
  SET deposit_status = 'PAID',
      deposit_paid_amount = deposit_required_amount,
      deposit_verified_at = NOW(),
      status = CASE
        WHEN status = 'PENDING'::"PublicBookingStatus" THEN 'CONFIRMED'::"PublicBookingStatus"
        ELSE status
      END,
      updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
  RETURNING *
`;

export const SELECT_PUBLIC_BOOKING_BY_CODE_SQL = `
  SELECT *
  FROM public_booking_requests
  WHERE booking_code = $1
  LIMIT 1
`;

export const LIST_BRANCH_ONLINE_BOOKINGS_SQL = `
  SELECT *
  FROM public_booking_requests
  WHERE organization_id = $1 AND branch_id = $2
  ORDER BY created_at DESC
  LIMIT 100
`;

export const COUNT_BRANCH_ONLINE_BOOKINGS_SQL = `
  SELECT COUNT(*)::int AS total
  FROM public_booking_requests
  WHERE organization_id = $1 AND branch_id = $2
    AND ($3::text IS NULL OR status::text = $3::text)
    AND (
      $4::text IS NULL
      OR booking_code ILIKE '%' || $4::text || '%'
      OR customer_name ILIKE '%' || $4::text || '%'
      OR pet_name ILIKE '%' || $4::text || '%'
      OR service_name_snapshot ILIKE '%' || $4::text || '%'
    )
`;

export const LIST_BRANCH_ONLINE_BOOKINGS_PAGED_SQL = `
  SELECT *
  FROM public_booking_requests
  WHERE organization_id = $1 AND branch_id = $2
    AND ($3::text IS NULL OR status::text = $3::text)
    AND (
      $4::text IS NULL
      OR booking_code ILIKE '%' || $4::text || '%'
      OR customer_name ILIKE '%' || $4::text || '%'
      OR pet_name ILIKE '%' || $4::text || '%'
      OR service_name_snapshot ILIKE '%' || $4::text || '%'
    )
  ORDER BY created_at DESC
  LIMIT $5 OFFSET $6
`;

export const COUNT_STOREFRONT_ORDERS_SQL = `
  SELECT COUNT(*)::int AS total
  FROM storefront_orders
  WHERE organization_id = $1 AND branch_id = $2
    AND ($3::text IS NULL OR status::text = ANY(string_to_array($3::text, ',')))
    AND (
      $4::text IS NULL
      OR order_number ILIKE '%' || $4::text || '%'
      OR customer_name ILIKE '%' || $4::text || '%'
      OR customer_phone ILIKE '%' || $4::text || '%'
      OR COALESCE(tracking_number, '') ILIKE '%' || $4::text || '%'
    )
`;

export const LIST_STOREFRONT_ORDERS_PAGED_SQL = `
  SELECT *
  FROM storefront_orders
  WHERE organization_id = $1 AND branch_id = $2
    AND ($3::text IS NULL OR status::text = ANY(string_to_array($3::text, ',')))
    AND (
      $4::text IS NULL
      OR order_number ILIKE '%' || $4::text || '%'
      OR customer_name ILIKE '%' || $4::text || '%'
      OR customer_phone ILIKE '%' || $4::text || '%'
      OR COALESCE(tracking_number, '') ILIKE '%' || $4::text || '%'
    )
  ORDER BY created_at DESC
  LIMIT $5 OFFSET $6
`;

export const SELECT_ONLINE_BOOKING_BY_ID_BRANCH_FOR_UPDATE_SQL = `
  SELECT *
  FROM public_booking_requests
  WHERE organization_id = $1 AND branch_id = $2 AND id = $3
  FOR UPDATE
`;

export const UPDATE_ONLINE_BOOKING_STATUS_SQL = `
  UPDATE public_booking_requests
  SET status = $4::"PublicBookingStatus",
      rejection_reason = $5,
      updated_at = NOW()
  WHERE organization_id = $1 AND branch_id = $2 AND id = $3
  RETURNING *
`;

export const SELECT_BRANCH_DEFAULT_WAREHOUSE_SQL = `
  SELECT id FROM warehouses
  WHERE organization_id = $1 AND branch_id = $2 AND is_active = true AND deleted_at IS NULL
  ORDER BY created_at ASC
  LIMIT 1
`;

export const INSERT_STOREFRONT_ORDER_SQL = `
  INSERT INTO storefront_orders (
    id, organization_id, branch_id, order_number,
    customer_name, customer_phone, customer_email,
    status, delivery_method, courier_provider,
    shipping_address, destination_province, destination_city,
    destination_district, destination_subdistrict,
    destination_postal_code, destination_biteship_area_id,
    destination_latitude, destination_longitude,
    shipping_fee, subtotal_amount, voucher_id, voucher_code, discount_amount, total_amount,
    notes, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3,
    $4, $5, $6,
    'PENDING_PAYMENT', $7::"DeliveryMethod", $8,
    $9, $14, $15,
    $16, $17,
    $18, $19,
    $23::numeric(10,7), $24::numeric(10,7),
    $10::numeric, $11::numeric, $20::uuid, $21, $22::numeric, $12::numeric,
    $13, NOW(), NOW()
  )
  RETURNING *
`;

export const LIST_PUBLIC_SPECIES_SQL = `
  SELECT s.id, s.code, s.name,
         COALESCE(
           json_agg(b.name ORDER BY b.name ASC) FILTER (WHERE b.id IS NOT NULL AND b.is_active = true),
           '[]'::json
         ) AS breeds
  FROM species s
  LEFT JOIN breeds b ON b.species_id = s.id AND b.is_active = true
  WHERE s.is_active = true
  GROUP BY s.id, s.code, s.name
  ORDER BY s.name ASC
`;

export const INSERT_STOREFRONT_ORDER_ITEM_SQL = `
  INSERT INTO storefront_order_items (
    id, organization_id, order_id, product_variant_id,
    product_name, sku, quantity, unit_price, line_total, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::numeric, $7::numeric, $8::numeric, NOW())
  RETURNING *
`;

export const INSERT_SHIPMENT_TRACKING_SQL = `
  INSERT INTO shipment_tracking_events (
    id, organization_id, order_id, status, location_note, description, occurred_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3::"StorefrontOrderStatus", $4, $5, NOW())
  RETURNING *
`;

export const INSERT_STOCK_RESERVATION_SQL = `
  INSERT INTO stock_reservations (
    id, organization_id, branch_id, warehouse_id, product_variant_id,
    source_type, source_id, quantity, status, notes, expires_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4,
    $5::"StockReservationSource", $6, $7::numeric, 'ACTIVE', $8, NOW() + INTERVAL '24 hours', NOW(), NOW()
  )
  RETURNING *
`;

export const SELECT_STOREFRONT_ORDER_BY_NUMBER_SQL = `
  SELECT * FROM storefront_orders WHERE order_number = $1 LIMIT 1
`;

export const SELECT_BRANCH_STATIC_QRIS_KEY_SQL = `
  SELECT fa.object_key, b.static_qris_merchant_name AS merchant_name, b.name AS branch_name
  FROM branches b
  LEFT JOIN file_assets fa
    ON fa.id = b.static_qris_file_asset_id AND fa.organization_id = b.organization_id AND fa.deleted_at IS NULL
  WHERE b.organization_id = $1 AND b.id = $2
  LIMIT 1
`;

export const SELECT_ORG_PAYMENT_CREDENTIALS_SQL = `
  SELECT id, provider, encrypted_config
  FROM integration_credentials
  WHERE organization_id = $1
    AND provider = 'COOLPAY'
    AND is_active = true
  ORDER BY updated_at DESC
  LIMIT 5
`;

export const UPSERT_STOREFRONT_ORDER_PAYMENT_REF_SQL = `
  INSERT INTO external_references (
    id, organization_id, provider, entity_type, entity_id,
    external_id, metadata, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'STOREFRONT_ORDER_PAYMENT', $3,
    $4, $5::jsonb, NOW(), NOW()
  )
  ON CONFLICT (organization_id, provider, entity_type, external_id) DO UPDATE SET
    metadata = EXCLUDED.metadata,
    updated_at = NOW()
`;

export const FIND_STOREFRONT_ORDER_PAYMENT_REF_SQL = `
  SELECT external_id, provider, metadata
  FROM external_references
  WHERE organization_id = $1
    AND entity_type = 'STOREFRONT_ORDER_PAYMENT'
    AND entity_id = $2
  ORDER BY created_at DESC
  LIMIT 1
`;

export const SELECT_STOREFRONT_ORDER_BY_ID_SQL = `
  SELECT * FROM storefront_orders WHERE organization_id = $1 AND id = $2 LIMIT 1
`;

export const SELECT_STOREFRONT_ORDER_BY_ID_FOR_UPDATE_SQL = `
  SELECT * FROM storefront_orders WHERE organization_id = $1 AND id = $2 FOR UPDATE
`;

export const VERIFY_PUBLIC_BOOKING_SERVICE_SQL = `
  SELECT id, name, category::text AS category, default_price::numeric(20,4)::text AS default_price
  FROM services
  WHERE organization_id = $1
    AND id = $2
    AND is_active = true
    AND deleted_at IS NULL
  LIMIT 1
`;

export const LOCK_PRODUCT_VARIANTS_FOR_UPDATE_SQL = `
  SELECT id
  FROM product_variants
  WHERE organization_id = $1
    AND id = ANY($2::uuid[])
  ORDER BY id ASC
  FOR UPDATE
`;

export const SELECT_STOREFRONT_VARIANT_AVAILABLE_STOCK_SQL = `
  SELECT
    COALESCE((
      SELECT SUM(sb.quantity_on_hand)
      FROM stock_balances sb
      JOIN warehouses w
        ON w.id = sb.warehouse_id
       AND w.organization_id = sb.organization_id
      LEFT JOIN product_batches pb
        ON pb.id = sb.batch_id
       AND pb.organization_id = sb.organization_id
       AND pb.warehouse_id = sb.warehouse_id
       AND pb.product_variant_id = sb.product_variant_id
      WHERE sb.organization_id = $1
        AND sb.product_variant_id = $2
        AND sb.warehouse_id = $4
        AND w.branch_id = $3
        AND w.is_active = true
        AND w.deleted_at IS NULL
        AND sb.quantity_on_hand > 0
        AND (
          sb.batch_id IS NULL
          OR (
            pb.id IS NOT NULL
            AND pb.is_recalled = false
            AND (pb.expires_at IS NULL OR pb.expires_at >= CURRENT_DATE)
          )
        )
    ), 0)::numeric(20,4) AS on_hand,
    COALESCE((
      SELECT SUM(sr.quantity)
      FROM stock_reservations sr
      WHERE sr.organization_id = $1
        AND sr.branch_id = $3
        AND sr.warehouse_id = $4
        AND sr.product_variant_id = $2
        AND sr.status = 'ACTIVE'::"StockReservationStatus"
        AND (sr.expires_at IS NULL OR sr.expires_at > NOW())
    ), 0)::numeric(20,4) AS reserved
`;

export const SELECT_STOREFRONT_FEFO_STOCK_BALANCES_SQL = `
  SELECT
    sb.batch_id,
    sb.quantity_on_hand::numeric(20,6)::text AS quantity_on_hand,
    to_char(pb.expires_at, 'YYYY-MM-DD') AS expires_date,
    pb.created_at AS batch_created_at
  FROM stock_balances sb
  JOIN warehouses w
    ON w.id = sb.warehouse_id
   AND w.organization_id = sb.organization_id
  LEFT JOIN product_batches pb
    ON pb.id = sb.batch_id
   AND pb.organization_id = sb.organization_id
   AND pb.warehouse_id = sb.warehouse_id
   AND pb.product_variant_id = sb.product_variant_id
  WHERE sb.organization_id = $1
    AND sb.warehouse_id = $2
    AND sb.product_variant_id = $3
    AND w.is_active = true
    AND w.deleted_at IS NULL
    AND sb.quantity_on_hand > 0
    AND (
      sb.batch_id IS NULL
      OR (
        pb.id IS NOT NULL
        AND pb.is_recalled = false
        AND (pb.expires_at IS NULL OR pb.expires_at >= CURRENT_DATE)
      )
    )
  ORDER BY sb.batch_id ASC NULLS FIRST
  FOR UPDATE OF sb
`;

export const CLEAR_STOREFRONT_STOCK_RESERVATION_EXPIRY_SQL = `
  UPDATE stock_reservations
  SET expires_at = NULL, updated_at = NOW()
  WHERE organization_id = $1
    AND source_type = 'ECOMMERCE_ORDER'::"StockReservationSource"
    AND source_id = $2
    AND status = 'ACTIVE'::"StockReservationStatus"
`;

export const SELECT_STOREFRONT_DEDUCTED_SALE_MOVEMENTS_SQL = `
  SELECT
    warehouse_id,
    product_variant_id,
    batch_id,
    ABS(quantity_delta)::numeric(20,6)::text AS quantity
  FROM stock_movements
  WHERE organization_id = $1
    AND reference_type = 'STOREFRONT_ORDER'
    AND reference_id = $2
    AND movement_type = 'SALE'::"StockMovementType"
    AND quantity_delta < 0
  ORDER BY occurred_at ASC, id ASC
`;

export const VERIFY_PORTAL_USER_CLINIC_VISIT_SQL = `
  SELECT e.id
  FROM encounters e
  JOIN pet_owners po
    ON po.pet_id = e.pet_id
   AND po.organization_id = e.organization_id
   AND po.valid_until IS NULL
  JOIN customers c
    ON c.id = po.customer_id
   AND c.organization_id = e.organization_id
   AND c.deleted_at IS NULL
  WHERE e.organization_id = $1
    AND e.branch_id = $2
    AND c.portal_user_id = $3
    AND e.status IN ('FINALIZED'::"EncounterStatus", 'AMENDED'::"EncounterStatus")
  LIMIT 1
`;

export const LIST_STOREFRONT_ORDERS_SQL = `
  SELECT * FROM storefront_orders
  WHERE organization_id = $1 AND branch_id = $2
  ORDER BY created_at DESC
  LIMIT 100
`;

export const SELECT_STOREFRONT_ITEMS_SQL = `
  SELECT id, product_variant_id, product_name, sku,
         quantity::text AS quantity, unit_price::text AS unit_price, line_total::text AS line_total
  FROM storefront_order_items
  WHERE organization_id = $1 AND order_id = $2
  ORDER BY created_at ASC
`;

export const SELECT_SHIPMENT_EVENTS_SQL = `
  SELECT id, status::text AS status, location_note, description, occurred_at
  FROM shipment_tracking_events
  WHERE organization_id = $1 AND order_id = $2
  ORDER BY occurred_at ASC
`;

export const CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_PRODUCT_VARIANTS_SQL = `SELECT pv.id, pv.sku, pv.name AS variant_name, p.name AS product_name, pv.sell_price::text AS sell_price
         FROM product_variants pv
         JOIN products p ON p.id = pv.product_id AND p.organization_id = pv.organization_id
         WHERE pv.organization_id = $1
           AND pv.id = ANY($2::uuid[])
           AND pv.is_active = true
           AND pv.deleted_at IS NULL
           AND p.is_active = true
           AND p.deleted_at IS NULL
           AND p.kind = 'RETAIL'::"ProductKind"`;

export const CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_RECORDS_SQL = `SELECT ($1::numeric(20,4) * $2::numeric(20,4))::numeric(20,4)::text AS line_total,
                  ($3::numeric(20,4) + ($1::numeric(20,4) * $2::numeric(20,4)))::numeric(20,4)::text AS running_subtotal`;

export const CREATE_PUBLIC_STOREFRONT_ORDER_SELECT_RECORDS_2_SQL = `SELECT ($1::numeric(20,4) + $2::numeric(20,4))::numeric(20,4)::text AS shipping_fee,
                (GREATEST(0::numeric(20,4), $3::numeric(20,4) - $4::numeric(20,4)) + $1::numeric(20,4) + $2::numeric(20,4))::numeric(20,4)::text AS total_amount`;

export const SELECT_STOREFRONT_VOUCHER_READ_SQL = `
  SELECT
    id, branch_id, code, name, discount_type::text AS discount_type,
    discount_value::text AS discount_value,
    max_discount_amount::text AS max_discount_amount,
    min_order_amount::text AS min_order_amount,
    usage_limit_total, usage_limit_per_customer, usage_count, is_active,
    (NOW() >= starts_at AND NOW() <= ends_at) AS within_window
  FROM promo_vouchers
  WHERE organization_id = $1 AND code = $2
  LIMIT 1
`;

export const SELECT_STOREFRONT_VOUCHER_LOCK_SQL = `
  SELECT
    id, branch_id, code, name, discount_type::text AS discount_type,
    discount_value::text AS discount_value,
    max_discount_amount::text AS max_discount_amount,
    min_order_amount::text AS min_order_amount,
    usage_limit_total, usage_limit_per_customer, usage_count, is_active,
    (NOW() >= starts_at AND NOW() <= ends_at) AS within_window
  FROM promo_vouchers
  WHERE organization_id = $1 AND code = $2
  LIMIT 1
  FOR UPDATE
`;

export const COUNT_STOREFRONT_VOUCHER_USES_BY_PHONE_SQL = `
  SELECT COUNT(*)::int AS cnt
  FROM storefront_orders
  WHERE organization_id = $1
    AND voucher_id = $2
    AND status <> 'CANCELLED'::"StorefrontOrderStatus"
    AND regexp_replace(
          regexp_replace(
            regexp_replace(customer_phone, '[^0-9]', '', 'g'),
            '^(0062|62|0)', '62'
          ),
          '^8', '628'
        ) = regexp_replace(
          regexp_replace(
            regexp_replace($3, '[^0-9]', '', 'g'),
            '^(0062|62|0)', '62'
          ),
          '^8', '628'
        )
`;

export const COUNT_BOOKING_VOUCHER_USES_BY_PHONE_SQL = `
  SELECT COUNT(*)::int AS cnt
  FROM public_booking_requests
  WHERE organization_id = $1
    AND voucher_code = $2
    AND status <> 'REJECTED'::"PublicBookingStatus"
    AND regexp_replace(
          regexp_replace(
            regexp_replace(customer_phone, '[^0-9]', '', 'g'),
            '^(0062|62|0)', '62'
          ),
          '^8', '628'
        ) = regexp_replace(
          regexp_replace(
            regexp_replace($3, '[^0-9]', '', 'g'),
            '^(0062|62|0)', '62'
          ),
          '^8', '628'
        )
`;

export const CALCULATE_STOREFRONT_VOUCHER_DISCOUNT_SQL = `
  SELECT
    ($2::numeric IS NULL OR $1::numeric >= $2::numeric) AS meets_min,
    GREATEST(0::numeric(20,4), COALESCE($2::numeric, 0::numeric) - $1::numeric)::numeric(20,4)::text AS shortfall,
    CASE
      WHEN $3 IN ('PERCENTAGE', 'PERCENT') THEN
        LEAST(
          $1::numeric,
          LEAST(
            ROUND(($1::numeric * $4::numeric) / 100.0, 0),
            COALESCE($5::numeric, $1::numeric)
          )
        )::numeric(20,4)::text
      ELSE
        LEAST($1::numeric, $4::numeric)::numeric(20,4)::text
    END AS discount
`;

export const MARK_ZERO_TOTAL_STOREFRONT_ORDER_PAID_SQL = `
  UPDATE storefront_orders
  SET status = 'PAID'::"StorefrontOrderStatus", updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
  RETURNING *
`;

export const INCREMENT_PROMO_VOUCHER_USAGE_SQL = `
  UPDATE promo_vouchers
  SET usage_count = usage_count + 1, updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
`;

export const DECREMENT_PROMO_VOUCHER_USAGE_SQL = `
  UPDATE promo_vouchers
  SET usage_count = GREATEST(0, usage_count - 1), updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
`;

export const DECREMENT_PROMO_VOUCHER_USAGE_BY_CODE_SQL = `
  UPDATE promo_vouchers
  SET usage_count = GREATEST(0, usage_count - 1), updated_at = NOW()
  WHERE organization_id = $1 AND code = $2
`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_PUBLIC_BOOKING_REQUESTS_SQL = `SELECT * FROM public_booking_requests WHERE organization_id = $1 AND id = $2 FOR UPDATE`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_CUSTOMERS_SQL = `
  SELECT id, portal_user_id
  FROM customers
  WHERE organization_id = $1
    AND deleted_at IS NULL
    AND (phone = $2 OR ($3::text IS NOT NULL AND phone_normalized = $3::text))
  ORDER BY (portal_user_id IS NOT NULL) DESC, created_at ASC
  LIMIT 1
`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_CUSTOMERS_SQL = `INSERT INTO customers (id, organization_id, portal_user_id, code, full_name, phone, email, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $6::uuid, $2, $3, $4, $5, NOW(), NOW())
           RETURNING id`;

export const CONVERT_ONLINE_BOOKING_LINK_CUSTOMER_PORTAL_USER_SQL = `
  UPDATE customers
  SET portal_user_id = $3::uuid, updated_at = NOW()
  WHERE organization_id = $1 AND id = $2 AND portal_user_id IS NULL
`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SPECIES_SQL = `SELECT id FROM species
         WHERE lower(name) LIKE '%' || lower($1) || '%' OR lower(code) = lower($1)
         ORDER BY is_active DESC LIMIT 1`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SPECIES_2_SQL = `SELECT id FROM species ORDER BY code ASC LIMIT 1`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_PETS_SQL = `SELECT p.id, p.user_pet_id FROM pets p
         JOIN pet_owners po ON po.pet_id = p.id AND po.organization_id = p.organization_id AND po.valid_until IS NULL
         WHERE p.organization_id = $1
           AND po.customer_id = $2
           AND p.deleted_at IS NULL
           AND (
             ($4::uuid IS NOT NULL AND p.user_pet_id = $4::uuid)
             OR lower(p.name) = lower($3)
           )
         ORDER BY ($4::uuid IS NOT NULL AND p.user_pet_id = $4::uuid) DESC, p.created_at ASC
         LIMIT 1`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_PETS_SQL = `INSERT INTO pets (id, organization_id, species_id, name, user_pet_id, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, $3, $4::uuid, NOW(), NOW())
           RETURNING id`;

export const CONVERT_ONLINE_BOOKING_LINK_PET_USER_PET_SQL = `
  UPDATE pets
  SET user_pet_id = $3::uuid, updated_at = NOW()
  WHERE organization_id = $1 AND id = $2 AND user_pet_id IS NULL
`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_PET_OWNERS_SQL = `INSERT INTO pet_owners (id, organization_id, pet_id, customer_id, relationship, is_primary, valid_from, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, $3, 'OWNER', true, NOW(), NOW(), NOW())
           ON CONFLICT DO NOTHING`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_SELECT_SERVICES_SQL = `SELECT category::text AS category, duration_minutes, default_price::text AS base_price FROM services WHERE organization_id = $1 AND id = $2 LIMIT 1`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_APPOINTMENTS_SQL = `INSERT INTO appointments (
           id, organization_id, branch_id, pet_id, status,
           starts_at, ends_at, reason, notes,
           deposit_status, deposit_paid_amount, created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, 'CONFIRMED',
           $4::timestamptz, $5::timestamptz, $6, $7,
           $8::"DepositStatus", $9::numeric(20,4), NOW(), NOW()
         )
         RETURNING id`;

export const CONVERT_ONLINE_BOOKING_INSERT_GROOMING_BOOKING_SQL = `
  INSERT INTO grooming_bookings (
    id, organization_id, branch_id, customer_id, pet_id, service_id,
    station_resource_id, groomer_user_id, status,
    scheduled_starts_at, scheduled_ends_at, intake_condition_note,
    deposit_paid_amount, version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    NULL, NULL, 'BOOKED'::"GroomingStatus",
    $6::timestamptz, $7::timestamptz, $8,
    $9::numeric(20,4), 1, NOW(), NOW()
  )
  RETURNING id
`;

export const CONVERT_ONLINE_BOOKING_UPDATE_GROOMING_SQL = `
  UPDATE public_booking_requests
  SET status = 'CONVERTED', converted_grooming_booking_id = $3, updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
  RETURNING *
`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_INSERT_APPOINTMENT_SERVICES_SQL = `INSERT INTO appointment_services (
             id, organization_id, appointment_id, service_id, duration_minutes, quoted_price, created_at
           )
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::numeric(20,4), NOW())`;

export const CONVERT_ONLINE_BOOKING_TO_APPOINTMENT_UPDATE_PUBLIC_BOOKING_REQUESTS_SQL = `UPDATE public_booking_requests
         SET status = 'CONVERTED', converted_appointment_id = $3, updated_at = NOW()
         WHERE organization_id = $1 AND id = $2
         RETURNING *`;

export const ADVANCE_STOREFRONT_ORDER_UPDATE_STOREFRONT_ORDERS_SQL = `UPDATE storefront_orders
         SET status = $3::"StorefrontOrderStatus",
             tracking_number = COALESCE($4, tracking_number),
             updated_at = NOW()
         WHERE organization_id = $1 AND id = $2
         RETURNING *`;

export const ADVANCE_STOREFRONT_ORDER_UPDATE_STOCK_RESERVATIONS_SQL = `UPDATE stock_reservations
           SET status = 'RELEASED', released_at = NOW(), updated_at = NOW()
           WHERE organization_id = $1 AND source_type = 'ECOMMERCE_ORDER' AND source_id = $2 AND status = 'ACTIVE'`;

export const ADVANCE_STOREFRONT_ORDER_SELECT_STOCK_RESERVATIONS_SQL = `SELECT id, warehouse_id, product_variant_id, quantity::text AS quantity
           FROM stock_reservations
           WHERE organization_id = $1 AND source_type = 'ECOMMERCE_ORDER' AND source_id = $2 AND status = 'ACTIVE'`;

export const ADVANCE_STOREFRONT_ORDER_UPDATE_STOCK_RESERVATIONS_2_SQL = `UPDATE stock_reservations
             SET status = 'CONSUMED', released_at = NOW(), updated_at = NOW()
             WHERE organization_id = $1 AND source_type = 'ECOMMERCE_ORDER' AND source_id = $2 AND status = 'ACTIVE'`;

export const FIND_BRANCH_GOOGLE_PLACE_CONFIG_SQL = `
  SELECT id, external_id, metadata
  FROM external_references
  WHERE organization_id = $1
    AND provider = 'GOOGLE_PLACES'
    AND entity_type = 'BRANCH_GOOGLE_PLACE'
    AND entity_id = $2
  ORDER BY updated_at DESC
  LIMIT 1`;

export const UPSERT_BRANCH_GOOGLE_PLACE_CONFIG_SQL = `
  INSERT INTO external_references (
    id, organization_id, provider, entity_type, entity_id,
    external_id, metadata, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, 'GOOGLE_PLACES', 'BRANCH_GOOGLE_PLACE', $2,
    $3, $4::jsonb, NOW(), NOW()
  )
  ON CONFLICT (organization_id, provider, entity_type, external_id) DO UPDATE SET
    metadata = COALESCE(external_references.metadata, '{}'::jsonb) || EXCLUDED.metadata,
    updated_at = NOW()`;

export const CHECK_GOOGLE_REVIEW_EXISTS_SQL = `
  SELECT id
  FROM branch_reviews
  WHERE organization_id = $1
    AND branch_id = $2
    AND verified_source_type = 'GOOGLE_REVIEWS'
    AND customer_name = $3
    AND COALESCE(comment, '') = $4
  LIMIT 1`;

export const LIST_ALL_ACTIVE_ORGS_FOR_SHIPPING_WEBHOOK_SQL = `
  SELECT id FROM organizations WHERE deleted_at IS NULL`;

export const FIND_STOREFRONT_ORDER_BY_TRACKING_SQL = `
  SELECT so.*, COALESCE(b.name, o.name) AS branch_name
  FROM storefront_orders so
  JOIN organizations o ON o.id = so.organization_id
  LEFT JOIN branches b ON b.id = so.branch_id AND b.organization_id = so.organization_id
  WHERE so.organization_id = $1
    AND (so.tracking_number = ANY($2::text[]) OR so.order_number = ANY($2::text[]))
  LIMIT 1
  FOR UPDATE OF so`;

export const FIND_BRANCH_SHOWCASE_SQL = `
  SELECT entity_id AS branch_id, metadata
  FROM external_references
  WHERE organization_id = $1
    AND provider = 'PAWSNORA_SHOWCASE'
    AND entity_type = 'BRANCH_SHOWCASE'
    AND entity_id = $2
  LIMIT 1`;

export const FIND_BRANCH_SHOWCASE_FOR_UPDATE_SQL = `
  SELECT entity_id AS branch_id, metadata
  FROM external_references
  WHERE organization_id = $1
    AND provider = 'PAWSNORA_SHOWCASE'
    AND entity_type = 'BRANCH_SHOWCASE'
    AND entity_id = $2
  LIMIT 1
  FOR UPDATE`;

export const FIND_ORG_BRANCH_SHOWCASES_SQL = `
  SELECT entity_id AS branch_id, metadata
  FROM external_references
  WHERE organization_id = $1
    AND provider = 'PAWSNORA_SHOWCASE'
    AND entity_type = 'BRANCH_SHOWCASE'`;

export const UPSERT_BRANCH_SHOWCASE_SQL = `
  INSERT INTO external_references (
    id, organization_id, provider, entity_type, entity_id,
    external_id, metadata, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, 'PAWSNORA_SHOWCASE', 'BRANCH_SHOWCASE', $2::uuid,
    $3::text, $4::jsonb, NOW(), NOW()
  )
  ON CONFLICT (organization_id, provider, entity_type, external_id) DO UPDATE SET
    metadata = EXCLUDED.metadata,
    updated_at = NOW()`;

export const SELECT_PUBLIC_ACTIVE_VOUCHERS_SQL = `
  SELECT id, branch_id, code, name, discount_type::text AS discount_type,
         discount_value::text AS discount_value,
         min_order_amount::text AS min_order_amount,
         ends_at
  FROM promo_vouchers
  WHERE organization_id = $1
    AND is_active = true
    AND starts_at <= NOW()
    AND ends_at >= NOW()
    AND (usage_limit_total IS NULL OR usage_count < usage_limit_total)
  ORDER BY created_at DESC
  LIMIT 250`;

export const VERIFY_REVIEW_STOREFRONT_ORDER_SQL = `
  SELECT id FROM storefront_orders
  WHERE organization_id = $1 AND branch_id = $2
    AND upper(order_number) = upper($3)
    AND status IN (
      'PAID'::"StorefrontOrderStatus",
      'PACKING'::"StorefrontOrderStatus",
      'READY_FOR_PICKUP'::"StorefrontOrderStatus",
      'SHIPPED'::"StorefrontOrderStatus",
      'COMPLETED'::"StorefrontOrderStatus"
    )
  LIMIT 1
`;

export const VERIFY_REVIEW_BOOKING_SQL = `
  SELECT id FROM public_booking_requests
  WHERE organization_id = $1 AND branch_id = $2
    AND upper(booking_code) = upper($3)
    AND status IN (
      'CONFIRMED'::"PublicBookingStatus",
      'CONVERTED'::"PublicBookingStatus"
    )
  LIMIT 1
`;

export const VERIFY_REVIEW_INVOICE_SQL = `
  SELECT id FROM invoices
  WHERE organization_id = $1 AND branch_id = $2
    AND upper(invoice_number) = upper($3)
    AND status <> 'VOIDED'::"InvoiceStatus"
  LIMIT 1
`;

export const VERIFY_REVIEW_POS_SALE_SQL = `
  SELECT id FROM sales
  WHERE organization_id = $1 AND branch_id = $2
    AND upper(sale_number) = upper($3)
    AND status = 'COMPLETED'::"SaleStatus"
  LIMIT 1
`;

export const CHECK_DUPLICATE_REVIEW_BY_REF_SQL = `
  SELECT id FROM branch_reviews
  WHERE organization_id = $1 AND branch_id = $2
    AND comment ILIKE $3
  LIMIT 1
`;

export const CHECK_RECENT_VISITOR_REVIEW_SQL = `
  SELECT id FROM branch_reviews
  WHERE organization_id = $1 AND branch_id = $2
    AND lower(customer_name) = lower($3)
    AND created_at >= NOW() - INTERVAL '24 hours'
  LIMIT 1
`;

export const MERGE_STOREFRONT_ORDER_PAYMENT_PROOF_SQL = `
  UPDATE external_references
  SET metadata = COALESCE(metadata, '{}'::jsonb) || $3::jsonb,
      updated_at = NOW()
  WHERE organization_id = $1
    AND entity_type = 'STOREFRONT_ORDER_PAYMENT'
    AND entity_id = $2
  RETURNING id
`;

export const SELECT_STOREFRONT_ORDER_RESERVATION_EXPIRY_SQL = `
  SELECT MIN(expires_at) AS earliest_expires_at
  FROM stock_reservations
  WHERE organization_id = $1
    AND source_type = 'ECOMMERCE_ORDER'
    AND source_id = $2
    AND status = 'ACTIVE'
`;

export const SELECT_CONSUMED_STOREFRONT_STOCK_RESERVATIONS_SQL = `
  SELECT id, warehouse_id, product_variant_id, quantity::text AS quantity
  FROM stock_reservations
  WHERE organization_id = $1
    AND source_type = 'ECOMMERCE_ORDER'
    AND source_id = $2
    AND status = 'CONSUMED'
`;

export const MARK_CONSUMED_STOREFRONT_STOCK_RESERVATIONS_RELEASED_SQL = `
  UPDATE stock_reservations
  SET status = 'RELEASED', released_at = NOW(), updated_at = NOW()
  WHERE organization_id = $1
    AND source_type = 'ECOMMERCE_ORDER'
    AND source_id = $2
    AND status = 'CONSUMED'
`;

export const FIND_STOREFRONT_SALE_MOVEMENT_ACTOR_SQL = `
  SELECT created_by
  FROM stock_movements
  WHERE organization_id = $1
    AND reference_type = 'STOREFRONT_ORDER'
    AND reference_id = $2
  ORDER BY occurred_at DESC
  LIMIT 1
`;

export const FIND_ORG_FALLBACK_ACTOR_USER_SQL = `
  SELECT user_id
  FROM memberships
  WHERE organization_id = $1
    AND status = 'ACTIVE'::"MembershipStatus"
  ORDER BY created_at ASC
  LIMIT 1
`;

export const SELECT_OPEN_CASH_SESSION_FOR_STOREFRONT_SQL = `
  SELECT id
  FROM cash_sessions
  WHERE organization_id = $1
    AND branch_id = $2
    AND status = 'OPEN'
  LIMIT 1
  FOR SHARE
`;

export const SELECT_ORG_CURRENCY_CODE_SQL = `
  SELECT COALESCE(currency_code, 'IDR') AS currency_code
  FROM organizations
  WHERE id = $1 AND deleted_at IS NULL
  LIMIT 1
`;

export const SELECT_NON_VOIDED_INVOICE_BY_ID_SQL = `
  SELECT id, invoice_number, status::text AS status
  FROM invoices
  WHERE organization_id = $1
    AND id = $2
    AND status <> 'VOIDED'::"InvoiceStatus"
  LIMIT 1
`;

export const INSERT_STOREFRONT_INVOICE_SQL = `
  INSERT INTO invoices (
    id, organization_id, branch_id, customer_id, invoice_number, currency_code,
    exchange_rate, subtotal, tax_total, discount_total, grand_total,
    amount_paid, amount_credited, status, issued_at, issued_by_user_id,
    version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    1, $6::numeric(20,4), 0, $7::numeric(20,4), $8::numeric(20,4),
    $8::numeric(20,4), 0, 'PAID', NOW(), $9,
    1, NOW(), NOW()
  )
  RETURNING id, invoice_number
`;

export const INSERT_STOREFRONT_INVOICE_LINE_SQL = `
  INSERT INTO invoice_lines (
    id, organization_id, invoice_id, description, quantity, unit_price,
    discount_amount, tax_amount, line_total, source_type, source_id,
    is_active_claim, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::numeric(20,6), $5::numeric(20,4),
    $6::numeric(20,4), 0, $7::numeric(20,4), $8, $9::uuid, $10, NOW()
  )
`;

export const INSERT_STOREFRONT_PAYMENT_SQL = `
  INSERT INTO payments (
    id, organization_id, branch_id, cash_session_id, payment_method, qris_mode,
    provider, provider_ref, currency_code, exchange_rate, amount, status,
    received_by_user_id, verified_by_user_id, verified_at, succeeded_at,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::"PaymentMethod", $5::"QrisMode",
    $6, $7, $8, 1, $9::numeric(20,4), 'SUCCEEDED',
    $10, $10, NOW(), NOW(),
    NOW(), NOW()
  )
  RETURNING id
`;

export const INSERT_STOREFRONT_PAYMENT_ALLOCATION_SQL = `
  INSERT INTO payment_allocations (
    id, organization_id, payment_id, invoice_id, amount, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4::numeric(20,4), NOW())
`;

export const INSERT_STOREFRONT_CASH_MOVEMENT_SQL = `
  INSERT INTO cash_movements (
    id, organization_id, cash_session_id, movement_type, amount_delta,
    reference_type, reference_id, notes, actor_user_id, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'SALE_PAYMENT', $3::numeric(20,4),
    'STOREFRONT_ORDER', $4, $5, $6, NOW()
  )
`;

export const LINK_STOREFRONT_ORDER_INVOICE_SQL = `
  UPDATE storefront_orders
  SET invoice_id = $3, updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
`;

export const SELECT_INVOICE_NUMBER_BY_ID_SQL = `
  SELECT invoice_number
  FROM invoices
  WHERE organization_id = $1 AND id = $2
  LIMIT 1
`;

export const SELECT_STOREFRONT_LINKED_INVOICE_FOR_UPDATE_SQL = `
  SELECT id, branch_id, customer_id, invoice_number, currency_code,
         grand_total::text AS grand_total,
         amount_paid::text AS amount_paid,
         amount_credited::text AS amount_credited,
         status::text AS status
  FROM invoices
  WHERE organization_id = $1 AND id = $2
  FOR UPDATE
`;

export const VOID_STOREFRONT_INVOICE_SQL = `
  UPDATE invoices
  SET status = 'VOIDED'::"InvoiceStatus",
      voided_at = NOW(),
      voided_by_user_id = $3,
      void_reason = $4,
      version = version + 1,
      updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
`;

export const RELEASE_STOREFRONT_INVOICE_LINE_CLAIMS_SQL = `
  UPDATE invoice_lines
  SET is_active_claim = false
  WHERE organization_id = $1 AND invoice_id = $2
`;

export const INSERT_STOREFRONT_CREDIT_NOTE_SQL = `
  INSERT INTO credit_notes (
    id, organization_id, branch_id, invoice_id, customer_id, credit_note_number,
    currency_code, subtotal, tax_total, grand_total, reason, status,
    issued_by_user_id, issued_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, $7::numeric(20,4), 0, $7::numeric(20,4), $8, 'ISSUED'::"CreditNoteStatus",
    $9, NOW(), NOW(), NOW()
  )
  RETURNING id
`;

export const INSERT_STOREFRONT_CREDIT_NOTE_LINE_SQL = `
  INSERT INTO credit_note_lines (
    id, organization_id, credit_note_id, description, quantity, unit_price,
    tax_amount, line_total, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, 1, $4::numeric(20,4),
    0, $4::numeric(20,4), NOW()
  )
`;

export const INCREMENT_INVOICE_CREDITED_AMOUNT_SQL = `
  UPDATE invoices
  SET amount_credited = amount_credited + $3::numeric(20,4),
      version = version + 1,
      updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
`;
