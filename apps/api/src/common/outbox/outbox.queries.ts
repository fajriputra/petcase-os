export const PUBLISH_IN_TX_INSERT_OUTBOX_EVENTS_SQL = `INSERT INTO outbox_events (
         id, organization_id, branch_id, aggregate_type, aggregate_id,
         event_type, schema_version, payload, correlation_id,
         status, attempts, next_attempt_at, created_at
       )
       VALUES (
         gen_random_uuid(), $1, $2, $3, $4,
         $5, $6, $7::jsonb, $8,
         'PENDING', 0, NOW(), NOW()
       )
       RETURNING id`;

export const RELAY_PENDING_BATCH_SELECT_ORGANIZATIONS_SQL = `SELECT id FROM organizations WHERE deleted_at IS NULL ORDER BY created_at ASC`;

export const RELAY_PENDING_BATCH_SELECT_SKIP_SQL = `
  WITH claimed AS (
    SELECT id
    FROM outbox_events
    WHERE organization_id = $1 AND status = 'PENDING' AND next_attempt_at <= NOW()
    ORDER BY created_at ASC
    FOR UPDATE SKIP LOCKED
    LIMIT $2
  )
  UPDATE outbox_events o
  SET next_attempt_at = NOW() + INTERVAL '60 seconds'
  FROM claimed
  WHERE o.id = claimed.id AND o.organization_id = $1
  RETURNING o.id, o.organization_id, o.branch_id, o.aggregate_type, o.aggregate_id,
            o.event_type, o.schema_version, o.payload, o.correlation_id, o.attempts
`;

export const RELAY_PENDING_BATCH_UPDATE_OUTBOX_EVENTS_SQL = `UPDATE outbox_events
                 SET status = 'PUBLISHED', published_at = NOW(), last_error = NULL
                 WHERE id = $1 AND organization_id = $2`;

export const RELAY_PENDING_BATCH_UPDATE_OUTBOX_EVENTS_2_SQL = `UPDATE outbox_events
                 SET attempts = $2,
                     status = CASE WHEN $3::boolean THEN 'FAILED'::"OutboxStatus" ELSE 'PENDING'::"OutboxStatus" END,
                     next_attempt_at = NOW() + ($4 || ' seconds')::interval,
                     last_error = $5
                 WHERE id = $1 AND organization_id = $6`;

export const CLEANUP_ORPHAN_FILES_AND_EXPIRED_SESSIONS_SELECT_ORGANIZATIONS_SQL = `SELECT id FROM organizations WHERE deleted_at IS NULL`;

export const CLEANUP_ORPHAN_FILES_AND_EXPIRED_SESSIONS_UPDATE_FILE_ASSETS_SQL = `UPDATE file_assets
           SET upload_status = 'DELETED', deleted_at = NOW(), updated_at = NOW()
           WHERE organization_id = $1 AND upload_status = 'PENDING' AND created_at < NOW() - INTERVAL '24 hours'
           RETURNING id`;

export const CLEANUP_ORPHAN_FILES_AND_EXPIRED_SESSIONS_DELETE_USER_SESSIONS_SQL = `DELETE FROM user_sessions
       WHERE expires_at < NOW() - INTERVAL '7 days'
       RETURNING id`;
