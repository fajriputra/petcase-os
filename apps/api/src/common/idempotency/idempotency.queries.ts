export const EXECUTE_IN_TENANT_TX_SELECT_IDEMPOTENCY_RECORDS_SQL = `SELECT id, request_hash, status, response_status_code, response_body_json
       FROM idempotency_records
       WHERE organization_id = $1 AND endpoint_key = $2 AND idempotency_key = $3
       FOR UPDATE`;

export const EXECUTE_IN_TENANT_TX_INSERT_IDEMPOTENCY_RECORDS_SQL = `INSERT INTO idempotency_records (
           id, organization_id, endpoint_key, idempotency_key, request_hash,
           status, locked_until, expires_at, created_at, updated_at
         )
         VALUES (
           gen_random_uuid(), $1, $2, $3, $4,
           'IN_PROGRESS', NOW() + INTERVAL '5 minutes', NOW() + INTERVAL '24 hours', NOW(), NOW()
         )`;

export const EXECUTE_IN_TENANT_TX_UPDATE_IDEMPOTENCY_RECORDS_SQL = `UPDATE idempotency_records
       SET status = 'COMPLETED',
           response_status_code = $4,
           response_body_json = $5::jsonb,
           locked_until = NULL,
           updated_at = NOW()
       WHERE organization_id = $1 AND endpoint_key = $2 AND idempotency_key = $3`;
