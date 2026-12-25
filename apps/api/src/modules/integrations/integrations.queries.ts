export const LIST_CREDENTIALS_SELECT_INTEGRATION_CREDENTIALS_SQL = `
  SELECT id, organization_id, provider, label, key_version,
         is_active, rotated_at, created_at, updated_at
  FROM integration_credentials
  WHERE organization_id = $1
  ORDER BY created_at DESC
`;

export const CREATE_CREDENTIAL_INSERT_INTEGRATION_CREDENTIALS_SQL = `
  INSERT INTO integration_credentials (
    id, organization_id, provider, label, encrypted_config,
    key_version, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, 'v1', true, NOW(), NOW())
  RETURNING id, organization_id, provider, label, key_version,
            is_active, rotated_at, created_at, updated_at
`;

export const UPDATE_CREDENTIAL_UPDATE_INTEGRATION_CREDENTIALS_SQL = `
  UPDATE integration_credentials
  SET label = COALESCE($1, label),
      encrypted_config = COALESCE($2, encrypted_config),
      rotated_at = CASE WHEN $2 IS NOT NULL THEN NOW() ELSE rotated_at END,
      is_active = COALESCE($3, is_active),
      updated_at = NOW()
  WHERE id = $4 AND organization_id = $5
  RETURNING id, organization_id, provider, label, key_version,
            is_active, rotated_at, created_at, updated_at
`;

export const DELETE_CREDENTIAL_DELETE_INTEGRATION_CREDENTIALS_SQL = `DELETE FROM integration_credentials WHERE id = $1 AND organization_id = $2 RETURNING id`;

export const LIST_WHATSAPP_CHANNELS_SELECT_TENANT_WHATSAPP_CHANNELS_SQL = `
  SELECT id, organization_id, branch_id, adapter_type::text AS adapter_type,
         phone_number_display, sender_identifier, credential_id,
         connection_status::text AS connection_status, last_connected_at,
         last_error, opt_in_policy_accepted_at, is_active, created_at, updated_at
  FROM tenant_whatsapp_channels
  WHERE organization_id = $1
  ORDER BY created_at DESC
`;

export const CREATE_WHATSAPP_CHANNEL_INSERT_TENANT_WHATSAPP_CHANNELS_SQL = `
  INSERT INTO tenant_whatsapp_channels (
    id, organization_id, branch_id, adapter_type, phone_number_display,
    sender_identifier, credential_id, connection_status, last_connected_at,
    opt_in_policy_accepted_at, is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3::"WhatsappAdapterType", $4,
    $5, $6, $7::"ChannelConnectionStatus",
    CASE WHEN $7 = 'CONNECTED' THEN NOW() ELSE NULL END,
    CASE WHEN $8 THEN NOW() ELSE NULL END,
    true, NOW(), NOW()
  )
  RETURNING id, organization_id, branch_id, adapter_type::text AS adapter_type,
            phone_number_display, sender_identifier, credential_id,
            connection_status::text AS connection_status, last_connected_at,
            last_error, opt_in_policy_accepted_at, is_active, created_at, updated_at
`;

export const UPDATE_WHATSAPP_CHANNEL_UPDATE_TENANT_WHATSAPP_CHANNELS_SQL = `
  UPDATE tenant_whatsapp_channels
  SET phone_number_display = COALESCE($1, phone_number_display),
      connection_status = COALESCE($2::"ChannelConnectionStatus", connection_status),
      last_connected_at = CASE WHEN $2 = 'CONNECTED' THEN NOW() ELSE last_connected_at END,
      is_active = COALESCE($3, is_active),
      opt_in_policy_accepted_at = CASE WHEN $4 = true THEN COALESCE(opt_in_policy_accepted_at, NOW()) ELSE opt_in_policy_accepted_at END,
      updated_at = NOW()
  WHERE id = $5 AND organization_id = $6
  RETURNING id, organization_id, branch_id, adapter_type::text AS adapter_type,
            phone_number_display, sender_identifier, credential_id,
            connection_status::text AS connection_status, last_connected_at,
            last_error, opt_in_policy_accepted_at, is_active, created_at, updated_at
`;

export const VERIFY_INTEGRATION_BRANCH_SQL = `
  SELECT id
  FROM branches
  WHERE organization_id = $1 AND id = $2 AND deleted_at IS NULL AND is_active = true
  LIMIT 1
`;

export const TEST_WHATSAPP_CHANNEL_SELECT_TENANT_WHATSAPP_CHANNELS_SQL = `
  SELECT c.id, c.adapter_type::text AS adapter_type, c.sender_identifier,
         c.connection_status::text AS connection_status, c.is_active,
         ic.encrypted_config
  FROM tenant_whatsapp_channels c
  LEFT JOIN integration_credentials ic
    ON ic.id = c.credential_id AND ic.organization_id = c.organization_id AND ic.is_active = true
  WHERE c.id = $1 AND c.organization_id = $2
`;

export const TEST_WHATSAPP_CHANNEL_INSERT_NOTIFICATION_DELIVERIES_SQL = `
  INSERT INTO notification_deliveries (
    id, organization_id, channel, destination, rendered_body,
    status, provider_message_id, sent_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, 'WHATSAPP'::"NotificationChannel", $2, $3,
    'SENT'::"DeliveryStatus", $4, NOW(), NOW(), NOW()
  )
  RETURNING id
`;

export const LIST_NOTIFICATION_TEMPLATES_SELECT_NOTIFICATION_TEMPLATES_SQL = `
  SELECT id, organization_id, code, channel::text AS channel, locale,
         subject, body_template, is_active, created_at, updated_at
  FROM notification_templates
  WHERE organization_id = $1 OR organization_id IS NULL
  ORDER BY created_at DESC
`;

export const CREATE_NOTIFICATION_TEMPLATE_INSERT_NOTIFICATION_TEMPLATES_SQL = `
  INSERT INTO notification_templates (
    id, organization_id, code, channel, locale, subject,
    body_template, is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3::"NotificationChannel", $4, $5,
    $6, true, NOW(), NOW()
  )
  RETURNING id, organization_id, code, channel::text AS channel, locale,
            subject, body_template, is_active, created_at, updated_at
`;

export const UPDATE_NOTIFICATION_TEMPLATE_SELECT_NOTIFICATION_TEMPLATES_SQL = `SELECT channel::text AS channel FROM notification_templates WHERE id = $1 AND organization_id = $2`;

export const UPDATE_NOTIFICATION_TEMPLATE_UPDATE_NOTIFICATION_TEMPLATES_SQL = `
  UPDATE notification_templates
  SET subject = COALESCE($1, subject),
      body_template = COALESCE($2, body_template),
      is_active = COALESCE($3, is_active),
      updated_at = NOW()
  WHERE id = $4 AND organization_id = $5
  RETURNING id, organization_id, code, channel::text AS channel, locale,
            subject, body_template, is_active, created_at, updated_at
`;

export const LIST_WEBHOOK_ENDPOINTS_SELECT_WEBHOOK_ENDPOINTS_SQL = `
  SELECT id, organization_id, url, subscribed_events, is_active,
         consecutive_failures, disabled_at, created_at, updated_at
  FROM webhook_endpoints
  WHERE organization_id = $1
  ORDER BY created_at DESC
`;

export const CREATE_WEBHOOK_ENDPOINT_INSERT_WEBHOOK_ENDPOINTS_SQL = `
  INSERT INTO webhook_endpoints (
    id, organization_id, url, subscribed_events, encrypted_signing_key,
    is_active, consecutive_failures, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3::text[], $4, true, 0, NOW(), NOW())
  RETURNING id, organization_id, url, subscribed_events, is_active,
            consecutive_failures, disabled_at, created_at, updated_at
`;

export const UPDATE_WEBHOOK_ENDPOINT_UPDATE_WEBHOOK_ENDPOINTS_SQL = `
  UPDATE webhook_endpoints
  SET url = COALESCE($1, url),
      subscribed_events = COALESCE($2::text[], subscribed_events),
      is_active = COALESCE($3, is_active),
      disabled_at = CASE WHEN $3 = false THEN COALESCE(disabled_at, NOW()) WHEN $3 = true THEN NULL ELSE disabled_at END,
      updated_at = NOW()
  WHERE id = $4 AND organization_id = $5
  RETURNING id, organization_id, url, subscribed_events, is_active,
            consecutive_failures, disabled_at, created_at, updated_at
`;

export const UPSERT_INTEGRATION_EXT_REF_SQL = `
  INSERT INTO external_references (
    id, organization_id, provider, entity_type, entity_id,
    external_id, metadata, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, 'INTERNAL_INTEGRATIONS', $2, $3,
    $4, $5::jsonb, NOW(), NOW()
  )
  ON CONFLICT (organization_id, provider, entity_type, external_id) DO UPDATE SET
    metadata = EXCLUDED.metadata,
    updated_at = NOW()
`;

export const FIND_INTEGRATION_EXT_REF_SQL = `
  SELECT entity_id, metadata
  FROM external_references
  WHERE organization_id = $1
    AND provider = 'INTERNAL_INTEGRATIONS'
    AND entity_type = $2
    AND external_id = $3
  LIMIT 1
`;

export const FIND_WHATSAPP_CHANNEL_BY_ID_SQL = `
  SELECT id, branch_id, adapter_type::text AS adapter_type,
         phone_number_display, sender_identifier, connection_status::text AS connection_status
  FROM tenant_whatsapp_channels
  WHERE organization_id = $1 AND id = $2
  LIMIT 1
`;

export const MARK_WHATSAPP_CHANNEL_CONNECTED_SQL = `
  UPDATE tenant_whatsapp_channels
  SET connection_status = 'CONNECTED'::"ChannelConnectionStatus",
      last_connected_at = NOW(),
      last_error = NULL,
      updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
`;

export const LIST_WEBHOOK_DELIVERIES_SELECT_WEBHOOK_ENDPOINTS_SQL = `SELECT id FROM webhook_endpoints WHERE id = $1 AND organization_id = $2`;

export const LIST_WEBHOOK_DELIVERIES_SELECT_WEBHOOK_DELIVERIES_SQL = `
  SELECT id, webhook_endpoint_id, outbox_event_id, event_type, attempt_number,
         status::text AS status, http_status_code, response_excerpt, duration_ms, attempted_at
  FROM webhook_deliveries
  WHERE organization_id = $1 AND webhook_endpoint_id = $2
  ORDER BY attempted_at DESC
  LIMIT 100
`;

export const SELECT_REENGAGEMENT_CANDIDATES_SQL = `
  WITH customer_activity AS (
    SELECT
      c.id AS customer_id,
      c.code AS customer_code,
      c.full_name,
      c.phone,
      c.email,
      c.created_at AS customer_created_at,
      (
        SELECT MAX(a.starts_at)
        FROM pet_owners po
        JOIN appointments a
          ON a.pet_id = po.pet_id AND a.organization_id = po.organization_id
        WHERE po.organization_id = c.organization_id
          AND po.customer_id = c.id
          AND po.valid_until IS NULL
          AND a.status <> 'CANCELLED'
      ) AS last_appointment_at,
      (
        SELECT MAX(s.created_at)
        FROM sales s
        WHERE s.organization_id = c.organization_id
          AND s.customer_id = c.id
          AND s.status <> 'CANCELLED'
      ) AS last_sale_at,
      v.pet_name AS upcoming_vaccine_pet_name,
      v.vaccine_name AS upcoming_vaccine_name,
      v.next_due_date AS upcoming_vaccine_due_date
    FROM customers c
    LEFT JOIN LATERAL (
      SELECT p.name AS pet_name, vr.vaccine_name, vr.next_due_date
      FROM pet_owners po
      JOIN pets p
        ON p.id = po.pet_id AND p.organization_id = po.organization_id
      JOIN vaccination_records vr
        ON vr.pet_id = p.id AND vr.organization_id = p.organization_id
      WHERE po.organization_id = c.organization_id
        AND po.customer_id = c.id
        AND po.valid_until IS NULL
        AND p.deleted_at IS NULL
        AND p.deceased_at IS NULL
        AND vr.next_due_date IS NOT NULL
        AND vr.next_due_date <= (CURRENT_DATE + INTERVAL '7 days')::date
      ORDER BY vr.next_due_date ASC
      LIMIT 1
    ) v ON true
    WHERE c.organization_id = $1
      AND c.is_active = true
      AND c.is_pseudonymized = false
      AND c.deleted_at IS NULL
  ),
  evaluated AS (
    SELECT
      customer_id,
      customer_code,
      full_name,
      phone,
      email,
      last_appointment_at,
      last_sale_at,
      CASE
        WHEN last_appointment_at IS NULL AND last_sale_at IS NULL THEN NULL
        WHEN last_appointment_at IS NULL THEN last_sale_at
        WHEN last_sale_at IS NULL THEN last_appointment_at
        ELSE GREATEST(last_appointment_at, last_sale_at)
      END AS last_activity_at,
      (
        COALESCE(
          CASE
            WHEN last_appointment_at IS NULL AND last_sale_at IS NULL THEN NULL
            WHEN last_appointment_at IS NULL THEN last_sale_at
            WHEN last_sale_at IS NULL THEN last_appointment_at
            ELSE GREATEST(last_appointment_at, last_sale_at)
          END,
          customer_created_at
        ) <= NOW() - ($2::int * INTERVAL '1 day')
      ) AS is_inactive,
      (upcoming_vaccine_due_date IS NOT NULL) AS has_vaccine_due,
      upcoming_vaccine_pet_name,
      upcoming_vaccine_name,
      upcoming_vaccine_due_date
    FROM customer_activity
  )
  SELECT *
  FROM evaluated
  WHERE is_inactive = true OR has_vaccine_due = true
  ORDER BY has_vaccine_due DESC, last_activity_at ASC NULLS FIRST
  LIMIT 250
`;

export const LIST_REENGAGEMENT_CAMPAIGNS_SQL = `
  SELECT id, organization_id, branch_id, segment_type, inactive_days_threshold,
         message_template, target_count, sent_count, created_by_user_id, executed_at
  FROM reengagement_campaigns
  WHERE organization_id = $1
  ORDER BY executed_at DESC
  LIMIT 100
`;

export const INSERT_REENGAGEMENT_CAMPAIGN_SQL = `
  INSERT INTO reengagement_campaigns (
    id, organization_id, branch_id, segment_type, inactive_days_threshold,
    message_template, target_count, sent_count, created_by_user_id, executed_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, NOW())
  RETURNING id, organization_id, branch_id, segment_type, inactive_days_threshold,
            message_template, target_count, sent_count, created_by_user_id, executed_at
`;

export const INSERT_REENGAGEMENT_WA_DELIVERY_SQL = `
  INSERT INTO notification_deliveries (
    id, organization_id, recipient_customer_id, channel, destination,
    rendered_body, status, idempotency_key, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'WHATSAPP'::"NotificationChannel", $3,
    $4, 'PENDING'::"DeliveryStatus", $5, NOW(), NOW()
  )
  RETURNING id
`;

export const SEND_REENGAGEMENT_CAMPAIGN_SELECT_BRANCHES_SQL = `SELECT id FROM branches WHERE organization_id = $1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`;
