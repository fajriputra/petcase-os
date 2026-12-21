export const ISSUE_PASSWORD_TOKEN_INSERT_PASSWORD_RESET_TOKENS_SQL = `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at)
       VALUES (gen_random_uuid(), $1, $2, NOW() + ($3 || ' hours')::interval, NOW())`;
