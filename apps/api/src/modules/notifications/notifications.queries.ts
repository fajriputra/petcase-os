export const LIST_IN_APP_NOTIFICATIONS_SQL = `
  SELECT id, organization_id, template_id, recipient_user_id, recipient_customer_id,
         channel::text AS channel, destination, subject, rendered_body,
         status::text AS status, idempotency_key, provider_message_id, error_detail,
         sent_at, read_at, created_at, updated_at
  FROM notification_deliveries
  WHERE organization_id = $1
    AND recipient_user_id = $2
    AND channel = 'IN_APP'::"NotificationChannel"
    AND status <> 'SUPPRESSED'::"DeliveryStatus"
    AND ($3::boolean = false OR read_at IS NULL)
  ORDER BY created_at DESC
  LIMIT $4
`;

export const LIST_IN_APP_NOTIFICATIONS_BASE_SQL = `
  SELECT id, organization_id, template_id, recipient_user_id, recipient_customer_id,
         channel::text AS channel, destination, subject, rendered_body,
         status::text AS status, idempotency_key, provider_message_id, error_detail,
         sent_at, read_at, created_at, updated_at
  FROM notification_deliveries
  WHERE organization_id = $1
    AND recipient_user_id = $2
    AND channel = 'IN_APP'::"NotificationChannel"
    AND status <> 'SUPPRESSED'::"DeliveryStatus"
    AND ($3::boolean = false OR read_at IS NULL)
  ORDER BY created_at DESC
`;

export const COUNT_UNREAD_IN_APP_NOTIFICATIONS_SQL = `
  SELECT count(*)::text AS count
  FROM notification_deliveries
  WHERE organization_id = $1
    AND recipient_user_id = $2
    AND channel = 'IN_APP'::"NotificationChannel"
    AND status <> 'SUPPRESSED'::"DeliveryStatus"
    AND read_at IS NULL
`;

export const MARK_NOTIFICATION_READ_SQL = `
  UPDATE notification_deliveries
  SET read_at = COALESCE(read_at, NOW()),
      updated_at = NOW()
  WHERE id = $1
    AND organization_id = $2
    AND recipient_user_id = $3
    AND channel = 'IN_APP'::"NotificationChannel"
  RETURNING id, organization_id, template_id, recipient_user_id, recipient_customer_id,
            channel::text AS channel, destination, subject, rendered_body,
            status::text AS status, idempotency_key, provider_message_id, error_detail,
            sent_at, read_at, created_at, updated_at
`;

export const MARK_ALL_NOTIFICATIONS_READ_SQL = `
  UPDATE notification_deliveries
  SET read_at = NOW(),
      updated_at = NOW()
  WHERE organization_id = $1
    AND recipient_user_id = $2
    AND channel = 'IN_APP'::"NotificationChannel"
    AND status <> 'SUPPRESSED'::"DeliveryStatus"
    AND read_at IS NULL
  RETURNING id
`;

export const CHECK_ACTIVE_ORG_MEMBERSHIP_SQL = `
  SELECT id
  FROM memberships
  WHERE organization_id = $1 AND user_id = $2 AND status = 'ACTIVE'
  LIMIT 1
`;

export const FIND_NOTIFICATION_BY_IDEMPOTENCY_KEY_SQL = `
  SELECT id, organization_id, template_id, recipient_user_id, recipient_customer_id,
         channel::text AS channel, destination, subject, rendered_body,
         status::text AS status, idempotency_key, provider_message_id, error_detail,
         sent_at, read_at, created_at, updated_at
  FROM notification_deliveries
  WHERE organization_id = $1 AND idempotency_key = $2
  LIMIT 1
`;

export const CHECK_USER_CHANNEL_PREFERENCE_SQL = `
  SELECT is_enabled
  FROM notification_preferences
  WHERE organization_id = $1
    AND user_id = $2
    AND channel = $3::"NotificationChannel"
    AND category = $4
  ORDER BY updated_at DESC
  LIMIT 1
`;

export const INSERT_IN_APP_NOTIFICATION_SQL = `
  INSERT INTO notification_deliveries (
    id, organization_id, template_id, recipient_user_id, channel,
    destination, subject, rendered_body, status, idempotency_key,
    sent_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, 'IN_APP'::"NotificationChannel",
    $4, $5, $6, $7::"DeliveryStatus", $8,
    CASE WHEN $7 = 'SUPPRESSED' THEN NULL ELSE NOW() END,
    NOW(), NOW()
  )
  RETURNING id, organization_id, template_id, recipient_user_id, recipient_customer_id,
            channel::text AS channel, destination, subject, rendered_body,
            status::text AS status, idempotency_key, provider_message_id, error_detail,
            sent_at, read_at, created_at, updated_at
`;

export const LIST_USER_NOTIFICATION_PREFERENCES_SQL = `
  SELECT id, organization_id, user_id, customer_id,
         channel::text AS channel, category, is_enabled, created_at, updated_at
  FROM notification_preferences
  WHERE organization_id = $1 AND user_id = $2
  ORDER BY channel ASC, category ASC
`;

export const LOCK_USER_NOTIFICATION_PREFERENCE_SQL = `
  SELECT id
  FROM notification_preferences
  WHERE organization_id = $1
    AND user_id = $2
    AND channel = $3::"NotificationChannel"
    AND category = $4
  LIMIT 1
  FOR UPDATE
`;

export const UPDATE_USER_NOTIFICATION_PREFERENCE_SQL = `
  UPDATE notification_preferences
  SET is_enabled = $2,
      updated_at = NOW()
  WHERE id = $1 AND organization_id = $3
  RETURNING id, organization_id, user_id, customer_id,
            channel::text AS channel, category, is_enabled, created_at, updated_at
`;

export const INSERT_USER_NOTIFICATION_PREFERENCE_SQL = `
  INSERT INTO notification_preferences (
    id, organization_id, user_id, channel, category, is_enabled, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3::"NotificationChannel", $4, $5, NOW(), NOW()
  )
  RETURNING id, organization_id, user_id, customer_id,
            channel::text AS channel, category, is_enabled, created_at, updated_at
`;
