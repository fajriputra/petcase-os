export const REQUEST_EMAIL_OTP_SELECT_USERS_SQL = `SELECT id, email, full_name, principal_type::text AS principal_type, is_active, email_verified_at FROM users WHERE lower(email) = $1 LIMIT 1`;

export const REQUEST_EMAIL_OTP_INSERT_EMAIL_OTP_CHALLENGES_SQL = `INSERT INTO email_otp_challenges (id, user_id, email, code_hash, attempts, expires_at, created_at)
       VALUES (gen_random_uuid(), $1, $2, $3, 0, NOW() + ($4 || ' minutes')::interval, NOW())`;

export const VERIFY_EMAIL_OTP_SELECT_EMAIL_OTP_CHALLENGES_SQL = `SELECT id, user_id, code_hash, attempts, expires_at, consumed_at
       FROM email_otp_challenges
       WHERE email = $1 AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`;

export const VERIFY_EMAIL_OTP_UPDATE_EMAIL_OTP_CHALLENGES_SQL = `UPDATE email_otp_challenges SET attempts = attempts + 1 WHERE id = $1`;

export const VERIFY_EMAIL_OTP_UPDATE_EMAIL_OTP_CHALLENGES_2_SQL = `UPDATE email_otp_challenges SET consumed_at = NOW() WHERE id = $1 AND consumed_at IS NULL RETURNING id`;

export const VERIFY_EMAIL_OTP_SELECT_USERS_SQL = `SELECT id, email, full_name, phone, principal_type::text AS principal_type, is_active
       FROM users WHERE id = $1 LIMIT 1`;

export const GET_ACCOUNT_DELETION_STATUS_SELECT_ACCOUNT_DELETION_REQUESTS_SQL = `SELECT id, user_id, reason, status::text AS status, scheduled_purge_at, completed_at, created_at
       FROM account_deletion_requests
       WHERE user_id = $1 AND status IN ('REQUESTED', 'SCHEDULED')
       ORDER BY created_at DESC
       LIMIT 1`;

export const REQUEST_ACCOUNT_DELETION_INSERT_ACCOUNT_DELETION_REQUESTS_SQL = `INSERT INTO account_deletion_requests (
         id, user_id, reason, status, scheduled_purge_at, created_at, updated_at
       )
       VALUES (
         gen_random_uuid(), $1, $2, 'SCHEDULED',
         NOW() + ($3 || ' days')::interval, NOW(), NOW()
       )
       RETURNING id, user_id, reason, status::text AS status, scheduled_purge_at, completed_at, created_at`;

export const CANCEL_ACCOUNT_DELETION_UPDATE_ACCOUNT_DELETION_REQUESTS_SQL = `UPDATE account_deletion_requests
       SET status = 'CANCELLED', updated_at = NOW()
       WHERE user_id = $1 AND status IN ('REQUESTED', 'SCHEDULED')
       RETURNING id`;
