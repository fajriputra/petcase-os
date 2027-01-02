export const LIST_ACTIVE_ORGANIZATION_IDS_SQL = `
  SELECT id FROM organizations WHERE deleted_at IS NULL ORDER BY created_at ASC
`;

export const SELECT_ORG_TIMEZONE_SQL = `
  SELECT COALESCE(ol.timezone, o.timezone, 'Asia/Jakarta') AS timezone
  FROM organizations o
  LEFT JOIN organization_localizations ol ON ol.organization_id = o.id
  WHERE o.id = $1 AND o.deleted_at IS NULL
  LIMIT 1
`;

export const ENQUEUE_OUTBOX_WEBHOOK_DELIVERIES_SQL = `
  INSERT INTO webhook_deliveries (
    id, organization_id, webhook_endpoint_id, outbox_event_id,
    event_type, attempt_number, status, attempted_at
  )
  SELECT
    gen_random_uuid(),
    e.organization_id,
    w.id,
    e.id,
    e.event_type,
    1,
    'PENDING'::"DeliveryStatus",
    NOW()
  FROM outbox_events e
  JOIN webhook_endpoints w
    ON w.organization_id = e.organization_id
   AND w.is_active = true
   AND w.disabled_at IS NULL
   AND (e.event_type = ANY(w.subscribed_events) OR '*' = ANY(w.subscribed_events))
  WHERE e.organization_id = $1
    AND e.created_at >= NOW() - INTERVAL '24 hours'
    AND NOT EXISTS (
      SELECT 1
      FROM webhook_deliveries d
      WHERE d.organization_id = e.organization_id
        AND d.webhook_endpoint_id = w.id
        AND d.outbox_event_id = e.id
    )
  RETURNING id
`;

export const LIST_PENDING_WEBHOOK_DELIVERIES_SQL = `
  WITH claimed AS (
    SELECT d.id
    FROM webhook_deliveries d
    JOIN webhook_endpoints w
      ON w.id = d.webhook_endpoint_id AND w.organization_id = d.organization_id
    WHERE d.organization_id = $1
      AND d.status = 'PENDING'::"DeliveryStatus"
      AND d.attempted_at <= NOW()
      AND w.is_active = true
      AND w.disabled_at IS NULL
    ORDER BY d.attempted_at ASC
    LIMIT $2
    FOR UPDATE OF d SKIP LOCKED
  ),
  leased AS (
    UPDATE webhook_deliveries wd
    SET attempted_at = NOW() + INTERVAL '2 minutes'
    FROM claimed
    WHERE wd.id = claimed.id AND wd.organization_id = $1
    RETURNING wd.id, wd.organization_id, wd.webhook_endpoint_id, wd.outbox_event_id,
              wd.event_type, wd.attempt_number
  )
  SELECT
    l.id AS delivery_id,
    l.organization_id,
    l.webhook_endpoint_id,
    l.outbox_event_id,
    l.event_type,
    l.attempt_number,
    w.url AS endpoint_url,
    w.encrypted_signing_key,
    w.consecutive_failures,
    e.payload AS event_payload
  FROM leased l
  JOIN webhook_endpoints w
    ON w.id = l.webhook_endpoint_id AND w.organization_id = l.organization_id
  LEFT JOIN outbox_events e
    ON e.id = l.outbox_event_id AND e.organization_id = l.organization_id
`;

export const UPDATE_WEBHOOK_DELIVERY_RESULT_SQL = `
  UPDATE webhook_deliveries
  SET status = $3::"DeliveryStatus",
      http_status_code = $4,
      response_excerpt = $5,
      duration_ms = $6,
      attempted_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const RESET_WEBHOOK_ENDPOINT_FAILURES_SQL = `
  UPDATE webhook_endpoints
  SET consecutive_failures = 0,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const RECORD_WEBHOOK_ENDPOINT_FAILURE_SQL = `
  UPDATE webhook_endpoints
  SET consecutive_failures = consecutive_failures + 1,
      is_active = CASE WHEN consecutive_failures + 1 >= $3 THEN false ELSE is_active END,
      disabled_at = CASE WHEN consecutive_failures + 1 >= $3 THEN NOW() ELSE disabled_at END,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
  RETURNING consecutive_failures, is_active
`;

export const COUNT_ALL_PENDING_WHATSAPP_SQL = `
  SELECT count(*)::int AS count
  FROM notification_deliveries
  WHERE organization_id = $1
    AND channel = 'WHATSAPP'::"NotificationChannel"
    AND status = 'PENDING'::"DeliveryStatus"
`;

export const COUNT_SENT_TODAY_WHATSAPP_SQL = `
  SELECT count(*)::int AS count
  FROM notification_deliveries
  WHERE organization_id = $1
    AND channel = 'WHATSAPP'::"NotificationChannel"
    AND status IN ('SENT'::"DeliveryStatus", 'DELIVERED'::"DeliveryStatus")
    AND (sent_at AT TIME ZONE $3)::date = ($2::timestamptz AT TIME ZONE $3)::date
`;

/**
 * Antrean non-transaksional (pengingat jadwal, vaksin, re-engagement, pengingat langganan, kampanye)
 * yang ditunda pada jam tenang 21:00–08:00 WIB.
 */
export const COUNT_DEFERRED_QUIET_WHATSAPP_SQL = `
  SELECT count(*)::int AS count
  FROM notification_deliveries
  WHERE organization_id = $1
    AND channel = 'WHATSAPP'::"NotificationChannel"
    AND status = 'PENDING'::"DeliveryStatus"
    AND (
      idempotency_key LIKE 'auto:appt-reminder:%'
      OR idempotency_key LIKE 'auto:vac-reminder:%'
      OR idempotency_key LIKE 'auto:reengage:%'
      OR idempotency_key LIKE 'reengage:%'
      OR idempotency_key LIKE 'sub-rem-wa:%'
      OR idempotency_key LIKE 'camp:%'
    )
`;

export const LIST_PENDING_URGENT_WHATSAPP_DELIVERIES_SQL = `
  WITH claimed AS (
    SELECT id
    FROM notification_deliveries
    WHERE organization_id = $1
      AND channel = 'WHATSAPP'::"NotificationChannel"
      AND status = 'PENDING'::"DeliveryStatus"
      AND updated_at <= NOW()
      AND EXISTS (
        SELECT 1
        FROM tenant_whatsapp_channels c
        WHERE c.organization_id = $1
          AND c.is_active = true
          AND c.connection_status = 'CONNECTED'::"ChannelConnectionStatus"
      )
      AND (
        idempotency_key IS NULL
        OR (
          idempotency_key NOT LIKE 'auto:appt-reminder:%'
          AND idempotency_key NOT LIKE 'auto:vac-reminder:%'
          AND idempotency_key NOT LIKE 'auto:reengage:%'
          AND idempotency_key NOT LIKE 'reengage:%'
          AND idempotency_key NOT LIKE 'sub-rem-wa:%'
          AND idempotency_key NOT LIKE 'camp:%'
        )
      )
    ORDER BY created_at ASC
    LIMIT $2
    FOR UPDATE SKIP LOCKED
  )
  UPDATE notification_deliveries nd
  SET updated_at = NOW() + INTERVAL '6 minutes'
  FROM claimed
  WHERE nd.id = claimed.id AND nd.organization_id = $1
  RETURNING nd.id, nd.organization_id, nd.destination, nd.subject, nd.rendered_body
`;

export const FIND_ACTIVE_WHATSAPP_CHANNEL_SQL = `
  SELECT
    c.id,
    c.adapter_type::text AS adapter_type,
    c.sender_identifier,
    c.connection_status::text AS connection_status,
    ic.encrypted_config,
    COALESCE(b.timezone, ol.timezone, o.timezone, 'Asia/Jakarta') AS timezone
  FROM tenant_whatsapp_channels c
  JOIN organizations o ON o.id = c.organization_id
  LEFT JOIN organization_localizations ol ON ol.organization_id = o.id
  LEFT JOIN branches b
    ON b.id = c.branch_id
   AND b.organization_id = c.organization_id
   AND b.deleted_at IS NULL
  LEFT JOIN integration_credentials ic
    ON ic.id = c.credential_id
   AND ic.organization_id = c.organization_id
   AND ic.is_active = true
  WHERE c.organization_id = $1
    AND c.is_active = true
  ORDER BY
    CASE WHEN c.connection_status = 'CONNECTED' THEN 0 ELSE 1 END ASC,
    c.created_at ASC
  LIMIT 1
`;

export const LIST_PENDING_WHATSAPP_DELIVERIES_SQL = `
  WITH claimed AS (
    SELECT id
    FROM notification_deliveries
    WHERE organization_id = $1
      AND channel = 'WHATSAPP'::"NotificationChannel"
      AND status = 'PENDING'::"DeliveryStatus"
      AND updated_at <= NOW()
      AND EXISTS (
        SELECT 1
        FROM tenant_whatsapp_channels c
        WHERE c.organization_id = $1
          AND c.is_active = true
          AND c.connection_status = 'CONNECTED'::"ChannelConnectionStatus"
      )
    ORDER BY created_at ASC
    LIMIT $2
    FOR UPDATE SKIP LOCKED
  )
  UPDATE notification_deliveries nd
  SET updated_at = NOW() + INTERVAL '6 minutes'
  FROM claimed
  WHERE nd.id = claimed.id AND nd.organization_id = $1
  RETURNING nd.id, nd.organization_id, nd.destination, nd.subject, nd.rendered_body
`;

export const FIND_WHATSAPP_ANTI_BLOCK_CONFIG_SQL = `
  SELECT metadata
  FROM external_references
  WHERE organization_id = $1
    AND provider = 'INTERNAL_INTEGRATIONS'
    AND entity_type = 'WHATSAPP_ANTI_BLOCK_CONFIG'
    AND external_id = $2
  LIMIT 1
`;

export const UPDATE_REENGAGEMENT_SCHEDULE_LAST_RUN_SQL = `
  UPDATE external_references
  SET metadata = jsonb_set(COALESCE(metadata, '{}'::jsonb), '{last_run_at}', to_jsonb(NOW()::text), true),
      updated_at = NOW()
  WHERE organization_id = $1
    AND provider = 'INTERNAL_INTEGRATIONS'
    AND entity_type = 'REENGAGEMENT_AUTO_SCHEDULE'
    AND external_id = $2
`;

export const MARK_WHATSAPP_DELIVERY_SENT_SQL = `
  UPDATE notification_deliveries
  SET status = 'SENT'::"DeliveryStatus",
      provider_message_id = $3,
      error_detail = NULL,
      sent_at = NOW(),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const MARK_WHATSAPP_DELIVERY_FAILED_SQL = `
  UPDATE notification_deliveries
  SET status = 'FAILED'::"DeliveryStatus",
      error_detail = $3,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const EXPIRE_ORPHAN_PENDING_FILES_SQL = `
  UPDATE file_assets
  SET upload_status = 'DELETED'::"FileUploadStatus",
      deleted_at = NOW(),
      updated_at = NOW()
  WHERE organization_id = $1
    AND upload_status = 'PENDING'::"FileUploadStatus"
    AND created_at < NOW() - INTERVAL '24 hours'
  RETURNING id
`;

export const LIST_QUARANTINED_FILES_SQL = `
  WITH claimed AS (
    SELECT id
    FROM file_assets
    WHERE organization_id = $1
      AND deleted_at IS NULL
      AND updated_at <= NOW()
      AND (
        upload_status = 'QUARANTINED'::"FileUploadStatus"
        OR (upload_status = 'READY'::"FileUploadStatus" AND verified_mime_type IS NULL)
      )
    ORDER BY created_at ASC
    LIMIT $2
    FOR UPDATE SKIP LOCKED
  )
  UPDATE file_assets fa
  SET updated_at = NOW() + INTERVAL '5 minutes'
  FROM claimed
  WHERE fa.id = claimed.id AND fa.organization_id = $1
  RETURNING fa.id, fa.object_key, fa.declared_mime_type, fa.verified_mime_type
`;

export const MARK_FILE_SCAN_CLEAN_SQL = `
  UPDATE file_assets
  SET upload_status = 'READY'::"FileUploadStatus",
      verified_mime_type = COALESCE(verified_mime_type, $3),
      size_bytes = COALESCE($4::bigint, size_bytes),
      confirmed_at = COALESCE(confirmed_at, NOW()),
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const MARK_FILE_SCAN_REJECTED_SQL = `
  UPDATE file_assets
  SET upload_status = 'REJECTED'::"FileUploadStatus",
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const DELETE_EXPIRED_SESSIONS_SQL = `
  DELETE FROM user_sessions
  WHERE expires_at < NOW() - INTERVAL '7 days'
  RETURNING id
`;

export const FIND_SUBSCRIPTION_EXPIRY_REMINDER_CANDIDATE_SQL = `
  SELECT s.id AS subscription_id,
         s.status::text AS status,
         s.trial_ends_at,
         s.current_period_end,
         p.name AS plan_name,
         u.id AS owner_user_id,
         u.email AS owner_email,
         u.phone AS owner_phone,
         u.full_name AS owner_name,
         o.name AS organization_name,
         o.slug AS organization_slug,
         COALESCE(ol.timezone, o.timezone, 'Asia/Jakarta') AS timezone
  FROM subscriptions s
  JOIN plans p ON p.id = s.plan_id
  JOIN organizations o ON o.id = s.organization_id
  LEFT JOIN organization_localizations ol ON ol.organization_id = o.id
  JOIN LATERAL (
    SELECT m.user_id
    FROM memberships m
    LEFT JOIN membership_roles mr
      ON mr.membership_id = m.id AND mr.organization_id = m.organization_id
    LEFT JOIN roles r
      ON r.id = mr.role_id AND r.organization_id = m.organization_id
    WHERE m.organization_id = s.organization_id
      AND m.status = 'ACTIVE'::"MembershipStatus"
    ORDER BY CASE WHEN r.code IN ('ORG_OWNER', 'OWNER') THEN 0 ELSE 1 END ASC, m.created_at ASC
    LIMIT 1
  ) owner_mem ON true
  JOIN users u ON u.id = owner_mem.user_id
  WHERE s.organization_id = $1::uuid
    AND s.status IN ('TRIALING'::"SubscriptionStatus", 'ACTIVE'::"SubscriptionStatus")
  ORDER BY s.created_at DESC
  LIMIT 1
`;

export const CLAIM_SUBSCRIPTION_REMINDER_MARKER_SQL = `
  INSERT INTO external_references (
    id, organization_id, provider, entity_type, entity_id,
    external_id, metadata, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, 'PAWSNORA', 'SUBSCRIPTION_REMINDER', $2::uuid,
    $3::text, $4::jsonb, NOW(), NOW()
  )
  ON CONFLICT (organization_id, provider, entity_type, external_id) DO NOTHING
  RETURNING id
`;

export const EXPIRE_TRIAL_OR_ACTIVE_SUBSCRIPTIONS_SQL = `
  UPDATE subscriptions
  SET status = 'PAST_DUE'::"SubscriptionStatus",
      grace_ends_at = COALESCE(grace_ends_at, NOW() + INTERVAL '7 days'),
      updated_at = NOW()
  WHERE organization_id = $1
    AND (
      (status = 'TRIALING'::"SubscriptionStatus" AND trial_ends_at IS NOT NULL AND trial_ends_at < NOW())
      OR (status = 'ACTIVE'::"SubscriptionStatus" AND current_period_end < NOW())
    )
  RETURNING id
`;

export const SUSPEND_OVERDUE_SUBSCRIPTIONS_SQL = `
  UPDATE subscriptions
  SET status = 'SUSPENDED'::"SubscriptionStatus",
      updated_at = NOW()
  WHERE organization_id = $1
    AND status = 'PAST_DUE'::"SubscriptionStatus"
    AND grace_ends_at IS NOT NULL
    AND grace_ends_at < NOW()
  RETURNING id
`;

export const CHECK_ORG_WHATSAPP_ENTITLEMENT_ACTIVE_SQL = `
  SELECT (
    EXISTS (
      SELECT 1
      FROM organization_entitlements oe
      WHERE oe.organization_id = $1
        AND oe.feature_code = 'module.whatsapp'
        AND oe.is_enabled = true
        AND (oe.effective_until IS NULL OR oe.effective_until > NOW())
    )
    AND COALESCE(
      (
        SELECT s.status::text
        FROM subscriptions s
        WHERE s.organization_id = $1
        ORDER BY s.created_at DESC
        LIMIT 1
      ),
      'ACTIVE'
    ) NOT IN ('SUSPENDED', 'CANCELLED')
  ) AS allowed
`;

export const CHECK_ACTIVE_WHATSAPP_CHANNEL_FOR_SCOPE_SQL = `
  SELECT id
  FROM tenant_whatsapp_channels
  WHERE organization_id = $1
    AND is_active = true
    AND ($2::uuid IS NULL OR branch_id IS NULL OR branch_id = $2::uuid)
  ORDER BY CASE WHEN connection_status = 'CONNECTED' THEN 0 ELSE 1 END ASC
  LIMIT 1
`;

export const LIST_ENABLED_REENGAGEMENT_SCHEDULES_SQL = `
  SELECT external_id AS scope_key, metadata
  FROM external_references
  WHERE organization_id = $1
    AND provider = 'INTERNAL_INTEGRATIONS'
    AND entity_type = 'REENGAGEMENT_AUTO_SCHEDULE'
    AND (metadata->>'enabled')::boolean = true
`;

export const LIST_INACTIVE_CUSTOMERS_FOR_AUTO_REENGAGEMENT_SQL = `
  SELECT c.id AS customer_id, c.full_name, c.phone
  FROM customers c
  WHERE c.organization_id = $1
    AND c.is_active = true
    AND c.is_pseudonymized = false
    AND c.deleted_at IS NULL
    AND c.phone IS NOT NULL
    AND LENGTH(REGEXP_REPLACE(c.phone, '[^0-9]', '', 'g')) >= 9
    AND (
      $3::uuid IS NULL
      OR EXISTS (
        SELECT 1 FROM pet_owners po2
        JOIN appointments a2 ON a2.pet_id = po2.pet_id AND a2.organization_id = po2.organization_id
        WHERE po2.organization_id = c.organization_id AND po2.customer_id = c.id AND po2.valid_until IS NULL AND a2.branch_id = $3::uuid
      )
      OR EXISTS (
        SELECT 1 FROM sales s2
        WHERE s2.organization_id = c.organization_id AND s2.customer_id = c.id AND s2.branch_id = $3::uuid
      )
      OR (
        NOT EXISTS (
          SELECT 1 FROM pet_owners po3
          JOIN appointments a3 ON a3.pet_id = po3.pet_id AND a3.organization_id = po3.organization_id
          WHERE po3.organization_id = c.organization_id AND po3.customer_id = c.id AND po3.valid_until IS NULL
        )
        AND NOT EXISTS (
          SELECT 1 FROM sales s3
          WHERE s3.organization_id = c.organization_id AND s3.customer_id = c.id
        )
      )
    )
    AND COALESCE(
      GREATEST(
        (
          SELECT MAX(a.starts_at)
          FROM pet_owners po
          JOIN appointments a ON a.pet_id = po.pet_id AND a.organization_id = po.organization_id
          WHERE po.organization_id = c.organization_id
            AND po.customer_id = c.id
            AND po.valid_until IS NULL
            AND a.status <> 'CANCELLED'
            AND ($3::uuid IS NULL OR a.branch_id = $3::uuid)
        ),
        (
          SELECT MAX(s.created_at)
          FROM sales s
          WHERE s.organization_id = c.organization_id
            AND s.customer_id = c.id
            AND s.status = 'COMPLETED'
            AND ($3::uuid IS NULL OR s.branch_id = $3::uuid)
        )
      ),
      c.created_at
    ) < NOW() - ($2::int * INTERVAL '1 day')
  LIMIT 50
`;

export const LIST_UPCOMING_APPOINTMENT_REMINDERS_TZ_SQL = `
  SELECT a.id AS ref_id,
         c.id AS customer_id,
         c.full_name AS customer_name,
         c.phone AS customer_phone,
         COALESCE(p.name, 'Anabul') AS pet_name,
         b.name AS branch_name,
         COALESCE(a.reason, 'Janji Temu Klinik') AS label,
         COALESCE(b.timezone, ol.timezone, o.timezone, 'Asia/Jakarta') AS timezone,
         a.starts_at AS starts_at,
         TO_CHAR(
           a.starts_at AT TIME ZONE COALESCE(b.timezone, ol.timezone, o.timezone, 'Asia/Jakarta'),
           'DD Mon YYYY HH12:MI AM'
         ) AS target_date
  FROM appointments a
  JOIN pets p ON p.id = a.pet_id AND p.organization_id = a.organization_id
    AND p.deleted_at IS NULL AND p.deceased_at IS NULL
  JOIN pet_owners po ON po.pet_id = p.id AND po.organization_id = a.organization_id
    AND po.is_primary = true AND po.valid_until IS NULL
  JOIN customers c ON c.id = po.customer_id AND c.organization_id = a.organization_id
    AND c.deleted_at IS NULL
  JOIN organizations o ON o.id = a.organization_id
  LEFT JOIN organization_localizations ol ON ol.organization_id = o.id
  JOIN branches b ON b.id = a.branch_id AND b.organization_id = a.organization_id
  WHERE a.organization_id = $1
    AND a.status IN ('PENDING'::"AppointmentStatus", 'CONFIRMED'::"AppointmentStatus")
    AND c.phone IS NOT NULL AND length(trim(c.phone)) >= 8
    AND a.starts_at BETWEEN NOW() + INTERVAL '1 hour' AND NOW() + INTERVAL '26 hours'
  LIMIT 50
`;

export const RESOLVE_REENGAGEMENT_SCHEDULE_CONTEXT_SQL = `
  SELECT
    (
      SELECT b.id
      FROM branches b
      WHERE b.organization_id = $1
        AND b.deleted_at IS NULL
        AND b.is_active = true
        AND b.id::text = $2
      LIMIT 1
    ) AS matched_branch_id,
    (
      SELECT COALESCE(b.timezone, ol.timezone, o.timezone, 'Asia/Jakarta')
      FROM organizations o
      LEFT JOIN organization_localizations ol ON ol.organization_id = o.id
      LEFT JOIN branches b
        ON b.organization_id = o.id
       AND b.deleted_at IS NULL
       AND b.is_active = true
       AND b.id::text = $2
      WHERE o.id = $1
      LIMIT 1
    ) AS timezone,
    (
      SELECT b.id
      FROM branches b
      WHERE b.organization_id = $1
        AND b.deleted_at IS NULL
        AND b.is_active = true
      ORDER BY b.created_at ASC
      LIMIT 1
    ) AS fallback_branch_id,
    (
      SELECT m.user_id
      FROM memberships m
      LEFT JOIN membership_roles mr
        ON mr.membership_id = m.id AND mr.organization_id = m.organization_id
      LEFT JOIN roles r
        ON r.id = mr.role_id AND r.organization_id = m.organization_id
      WHERE m.organization_id = $1
        AND m.status = 'ACTIVE'::"MembershipStatus"
      ORDER BY CASE WHEN r.code IN ('ORG_OWNER', 'OWNER') THEN 0 ELSE 1 END ASC, m.created_at ASC
      LIMIT 1
    ) AS actor_user_id
`;

export const INSERT_AUTO_REENGAGEMENT_CAMPAIGN_SQL = `
  INSERT INTO reengagement_campaigns (
    id, organization_id, branch_id, segment_type, inactive_days_threshold,
    message_template, target_count, sent_count, created_by_user_id, executed_at
  )
  VALUES (gen_random_uuid(), $1, $2, 'INACTIVE', $3, $4, $5, $6, $7, NOW())
`;

export const LIST_EXPIRED_UNPAID_STOREFRONT_ORDERS_SQL = `
  SELECT so.id, so.order_number, so.customer_name, so.customer_phone, so.customer_email,
         so.voucher_id, COALESCE(b.name, o.name) AS branch_name
  FROM storefront_orders so
  JOIN organizations o ON o.id = so.organization_id
  LEFT JOIN branches b ON b.id = so.branch_id AND b.organization_id = so.organization_id
  LEFT JOIN LATERAL (
    SELECT metadata
    FROM external_references er
    WHERE er.organization_id = so.organization_id
      AND er.entity_type = 'STOREFRONT_ORDER_PAYMENT'
      AND er.entity_id = so.id
    ORDER BY er.created_at DESC
    LIMIT 1
  ) pay_ref ON true
  WHERE so.organization_id = $1
    AND so.status = 'PENDING_PAYMENT'::"StorefrontOrderStatus"
    AND so.created_at < NOW() - ($2::int * INTERVAL '1 minute')
    AND COALESCE(pay_ref.metadata->>'payment_method', 'QRIS_DYNAMIC') <> 'PAY_ON_DELIVERY'
    AND COALESCE(pay_ref.metadata->>'payment_proof_url', '') = ''
  ORDER BY so.created_at ASC
  LIMIT 50
  FOR UPDATE OF so SKIP LOCKED
`;

export const DECREMENT_EXPIRED_ORDER_VOUCHER_USAGE_SQL = `
  UPDATE promo_vouchers
  SET usage_count = GREATEST(0, usage_count - 1), updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
`;

export const SUMMARIZE_ORG_INVENTORY_ALERTS_SQL = `
  WITH low_stock AS (
    SELECT pv.id
    FROM product_variants pv
    LEFT JOIN stock_balances sb
      ON sb.organization_id = pv.organization_id AND sb.product_variant_id = pv.id
    WHERE pv.organization_id = $1
      AND pv.is_active = true
      AND pv.deleted_at IS NULL
      AND pv.reorder_level IS NOT NULL
      AND pv.reorder_level > 0
    GROUP BY pv.id, pv.reorder_level
    HAVING COALESCE(SUM(sb.quantity_on_hand - sb.quantity_reserved), 0) <= pv.reorder_level
  ),
  expiring AS (
    SELECT pb.id
    FROM product_batches pb
    JOIN stock_balances sb
      ON sb.organization_id = pb.organization_id AND sb.batch_id = pb.id
    WHERE pb.organization_id = $1
      AND pb.is_recalled = false
      AND pb.expires_at IS NOT NULL
      AND pb.expires_at <= CURRENT_DATE + INTERVAL '30 days'
    GROUP BY pb.id
    HAVING COALESCE(SUM(sb.quantity_on_hand), 0) > 0
  )
  SELECT
    (SELECT COUNT(*)::int FROM low_stock) AS low_stock_count,
    (SELECT COUNT(*)::int FROM expiring) AS expiring_batch_count
`;

export const CANCEL_EXPIRED_STOREFRONT_ORDER_SQL = `
  UPDATE storefront_orders
  SET status = 'CANCELLED'::"StorefrontOrderStatus",
      updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
    AND status = 'PENDING_PAYMENT'::"StorefrontOrderStatus"
`;

export const RELEASE_EXPIRED_ORDER_RESERVATIONS_SQL = `
  UPDATE stock_reservations
  SET status = 'RELEASED', released_at = NOW(), updated_at = NOW()
  WHERE organization_id = $1
    AND source_type = 'ECOMMERCE_ORDER'
    AND source_id = $2
    AND status = 'ACTIVE'
  RETURNING id
`;

export const INSERT_EXPIRED_ORDER_TRACKING_EVENT_SQL = `
  INSERT INTO shipment_tracking_events (
    id, organization_id, order_id, status, location_note, description, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'CANCELLED'::"StorefrontOrderStatus", 'Sistem Otomatis', $3, NOW()
  )
`;
