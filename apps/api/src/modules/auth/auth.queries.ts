export const REGISTER_SELECT_USERS_SQL = `SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1`;

export const REGISTER_INSERT_USERS_SQL = `
  INSERT INTO users (
    id, email, password_hash, full_name, phone, principal_type, is_active, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::"PrincipalType", true, NOW(), NOW())
  RETURNING id, email, principal_type
`;

export const VERIFY_EMAIL_UPDATE_USERS_SQL = `
  UPDATE users
  SET email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW()
  WHERE id = $1
  RETURNING id, email, full_name, phone, phone_verified_at, principal_type::text AS principal_type, is_active
`;

export const RESEND_VERIFICATION_SELECT_USERS_SQL = `SELECT email, full_name, principal_type::text AS principal_type, email_verified_at FROM users WHERE id = $1 LIMIT 1`;

export const RESEND_VERIFICATION_PUBLIC_SELECT_USERS_SQL = `
  SELECT id, email, full_name, principal_type::text AS principal_type, is_active, email_verified_at
  FROM users
  WHERE LOWER(email) = $1
  LIMIT 1
`;

export const LOGIN_SELECT_USERS_SQL = `
  SELECT id, email, password_hash, full_name, phone, principal_type, is_active,
         email_verified_at, failed_login_attempts, locked_until
  FROM users
  WHERE LOWER(email) = $1
  LIMIT 1
`;

export const LOGIN_UPDATE_USERS_SQL = `
  UPDATE users
  SET failed_login_attempts = failed_login_attempts + 1,
      locked_until = CASE
        WHEN failed_login_attempts + 1 >= $2::int THEN NOW() + ($3 || ' minutes')::interval
        ELSE locked_until
      END,
      updated_at = NOW()
  WHERE id = $1
  RETURNING failed_login_attempts
`;

export const LOGIN_UPDATE_USERS_2_SQL = `UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW(), updated_at = NOW() WHERE id = $1`;

export const LOGIN_SELECT_MFA_FACTORS_SQL = `SELECT id FROM mfa_factors WHERE user_id = $1 AND is_verified = true LIMIT 1`;

export const VERIFY_MFA_LOGIN_SELECT_MFA_FACTORS_SQL = `
  SELECT id, encrypted_secret, recovery_code_hashes
  FROM mfa_factors
  WHERE user_id = $1 AND is_verified = true
  ORDER BY verified_at DESC NULLS LAST, created_at DESC
  LIMIT 1
`;

export const VERIFY_MFA_LOGIN_UPDATE_MFA_FACTORS_SQL = `UPDATE mfa_factors SET recovery_code_hashes = $2::jsonb, last_used_at = NOW(), updated_at = NOW() WHERE id = $1`;

export const VERIFY_MFA_LOGIN_UPDATE_MFA_FACTORS_2_SQL = `UPDATE mfa_factors SET last_used_at = NOW(), updated_at = NOW() WHERE id = $1`;

export const VERIFY_MFA_LOGIN_SELECT_USERS_SQL = `SELECT id, email, full_name, phone, principal_type FROM users WHERE id = $1 AND is_active = true LIMIT 1`;

export const REFRESH_SELECT_USER_SESSIONS_SQL = `
  SELECT s.id, s.user_id, s.token_family_id, s.mfa_verified, s.revoked_at, s.expires_at,
         u.email, u.full_name, u.phone, u.principal_type, u.is_active
  FROM user_sessions s
  JOIN users u ON u.id = s.user_id
  WHERE s.refresh_token_hash = $1
  LIMIT 1
`;

export const REFRESH_UPDATE_USER_SESSIONS_SQL = `
  UPDATE user_sessions
  SET revoked_at = COALESCE(revoked_at, NOW()),
      revoked_reason = 'REFRESH_TOKEN_REUSE_DETECTED',
      updated_at = NOW()
  WHERE token_family_id = $1
  RETURNING id
`;

export const REFRESH_UPDATE_USER_SESSIONS_2_SQL = `
  UPDATE user_sessions
  SET revoked_at = NOW(), revoked_reason = 'ROTATED', last_used_at = NOW(), updated_at = NOW()
  WHERE id = $1 AND revoked_at IS NULL
  RETURNING id
`;

export const LOGOUT_UPDATE_USER_SESSIONS_SQL = `
  UPDATE user_sessions
  SET revoked_at = NOW(), revoked_reason = 'USER_LOGOUT', updated_at = NOW()
  WHERE id = $1
`;

export const FORGOT_PASSWORD_SELECT_USERS_SQL = `SELECT id, email, is_active FROM users WHERE LOWER(email) = $1 LIMIT 1`;

export const RESET_PASSWORD_SELECT_PASSWORD_RESET_TOKENS_SQL = `SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = $1 LIMIT 1`;

export const RESET_PASSWORD_UPDATE_USERS_SQL = `UPDATE users SET password_hash = $2, email_verified_at = COALESCE(email_verified_at, NOW()), failed_login_attempts = 0, locked_until = NULL, updated_at = NOW() WHERE id = $1`;

export const RESET_PASSWORD_UPDATE_PASSWORD_RESET_TOKENS_SQL = `
  UPDATE password_reset_tokens
  SET used_at = NOW()
  WHERE id = $1 AND used_at IS NULL
  RETURNING id
`;

export const RESET_PASSWORD_UPDATE_USER_SESSIONS_SQL = `
  UPDATE user_sessions
  SET revoked_at = NOW(), revoked_reason = 'PASSWORD_RESET', updated_at = NOW()
  WHERE user_id = $1 AND revoked_at IS NULL
  RETURNING id
`;

export const ENROLL_MFA_DELETE_MFA_FACTORS_SQL = `DELETE FROM mfa_factors WHERE user_id = $1 AND is_verified = false`;

export const ENROLL_MFA_INSERT_MFA_FACTORS_SQL = `
  INSERT INTO mfa_factors (
    id, user_id, factor_type, encrypted_secret, recovery_code_hashes, is_verified, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, 'TOTP', $2, $3::jsonb, false, NOW(), NOW())
`;

export const CONFIRM_MFA_SELECT_MFA_FACTORS_SQL = `SELECT id, encrypted_secret FROM mfa_factors WHERE user_id = $1 AND is_verified = false ORDER BY created_at DESC LIMIT 1`;

export const CONFIRM_MFA_DELETE_OTHER_MFA_FACTORS_SQL = `DELETE FROM mfa_factors WHERE user_id = $1 AND id <> $2`;

export const CONFIRM_MFA_UPDATE_MFA_FACTORS_SQL = `UPDATE mfa_factors SET is_verified = true, verified_at = NOW(), updated_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING id`;

export const GET_ME_SELECT_USERS_SQL = `
  SELECT id, email, full_name, phone, principal_type, is_active, email_verified_at, last_login_at
  FROM users WHERE id = $1 LIMIT 1
`;

export const GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIPS_SQL = `
  SELECT m.id AS membership_id, m.organization_id, m.status AS membership_status,
         m.branch_scope_mode,
         o.name AS org_name, o.slug AS org_slug, o.status AS org_status,
         o.business_type, o.currency_code, o.timezone
  FROM memberships m
  JOIN organizations o ON o.id = m.organization_id
  WHERE m.user_id = $1 AND m.status = 'ACTIVE' AND o.deleted_at IS NULL
  ORDER BY o.created_at ASC
`;

export const GET_MY_ORGANIZATIONS_SELECT_BRANCHES_SQL = `
  WITH resolved_primary AS (
    SELECT COALESCE(
      (
        SELECT b.id
        FROM external_references er
        JOIN branches b
          ON b.id = er.entity_id
         AND b.organization_id = er.organization_id
         AND b.deleted_at IS NULL
        WHERE er.organization_id = $1::uuid
          AND er.provider = 'PAWSNORA'
          AND er.entity_type = 'PRIMARY_BRANCH'
          AND er.external_id = 'PRIMARY'
        LIMIT 1
      ),
      (
        SELECT b.id
        FROM branches b
        WHERE b.organization_id = $1::uuid
          AND b.deleted_at IS NULL
        ORDER BY CASE WHEN b.code = 'MAIN' THEN 0 ELSE 1 END ASC, b.created_at ASC
        LIMIT 1
      )
    ) AS primary_id
  )
  SELECT b.id, b.code, b.name, b.is_active, (b.id = rp.primary_id) AS is_primary
  FROM branches b
  CROSS JOIN resolved_primary rp
  WHERE b.organization_id = $1::uuid AND b.deleted_at IS NULL AND b.is_active = true
  ORDER BY (b.id = rp.primary_id) DESC, b.created_at ASC
`;

export const GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIP_BRANCHES_SQL = `
  WITH resolved_primary AS (
    SELECT COALESCE(
      (
        SELECT b.id
        FROM external_references er
        JOIN branches b
          ON b.id = er.entity_id
         AND b.organization_id = er.organization_id
         AND b.deleted_at IS NULL
        WHERE er.organization_id = $1::uuid
          AND er.provider = 'PAWSNORA'
          AND er.entity_type = 'PRIMARY_BRANCH'
          AND er.external_id = 'PRIMARY'
        LIMIT 1
      ),
      (
        SELECT b.id
        FROM branches b
        WHERE b.organization_id = $1::uuid
          AND b.deleted_at IS NULL
        ORDER BY CASE WHEN b.code = 'MAIN' THEN 0 ELSE 1 END ASC, b.created_at ASC
        LIMIT 1
      )
    ) AS primary_id
  )
  SELECT b.id, b.code, b.name, b.is_active, (b.id = rp.primary_id) AS is_primary
  FROM membership_branches mb
  JOIN branches b ON b.id = mb.branch_id AND b.organization_id = mb.organization_id
  CROSS JOIN resolved_primary rp
  WHERE mb.organization_id = $1::uuid AND mb.membership_id = $2::uuid
    AND b.deleted_at IS NULL AND b.is_active = true
  ORDER BY (b.id = rp.primary_id) DESC, b.created_at ASC
`;

export const GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIP_ROLES_SQL = `
  SELECT r.code AS role_code, r.name AS role_name, mr.branch_id
  FROM membership_roles mr
  JOIN roles r ON r.id = mr.role_id AND r.organization_id = mr.organization_id
  WHERE mr.organization_id = $1 AND mr.membership_id = $2
`;

export const GET_MY_ORGANIZATIONS_SELECT_ORGANIZATION_ENTITLEMENTS_SQL = `
  SELECT feature_code, entitlement_type, is_enabled, limit_value
  FROM organization_entitlements
  WHERE organization_id = $1
`;

export const GET_MY_ORGANIZATIONS_SELECT_SUBSCRIPTION_SQL = `
  SELECT s.status::text AS status,
         s.current_period_end,
         s.trial_ends_at,
         s.grace_ends_at,
         p.code AS plan_code,
         p.name AS plan_name
  FROM subscriptions s
  JOIN plans p ON p.id = s.plan_id
  WHERE s.organization_id = $1
  ORDER BY s.created_at DESC
  LIMIT 1
`;

export const GET_MY_ORGANIZATIONS_SELECT_MEMBERSHIP_ROLES_2_SQL = `
  SELECT DISTINCT mr.branch_id, p.code
  FROM membership_roles mr
  JOIN role_permissions rp
    ON rp.role_id = mr.role_id AND rp.organization_id = mr.organization_id
  JOIN permissions p ON p.id = rp.permission_id
  WHERE mr.organization_id = $1 AND mr.membership_id = $2
  ORDER BY p.code ASC
`;

export const ISSUE_SESSION_INSERT_USER_SESSIONS_SQL = `
  INSERT INTO user_sessions (
    id, user_id, token_family_id, refresh_token_hash, mfa_verified, user_agent, ip_address,
    expires_at, last_used_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $7, $4, $5,
    NOW() + ($6 || ' days')::interval, NOW(), NOW(), NOW()
  )
  RETURNING id
`;

export const OAUTH_SELECT_USER_BY_IDENTITY_SQL = `
  SELECT u.id, u.email, u.full_name, u.phone, u.phone_verified_at, u.principal_type, u.is_active
  FROM user_identities ui
  JOIN users u ON u.id = ui.user_id
  WHERE ui.provider = $1 AND ui.provider_subject = $2
  LIMIT 1
`;

export const OAUTH_SELECT_USER_BY_EMAIL_SQL = `
  SELECT id, email, full_name, phone, phone_verified_at, principal_type, is_active
  FROM users
  WHERE LOWER(email) = $1
  LIMIT 1
`;

export const OAUTH_INSERT_USER_SQL = `
  INSERT INTO users (
    id, email, password_hash, full_name, phone, principal_type,
    is_active, email_verified_at, last_login_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, NULL, $2, NULL, $3::"PrincipalType",
    true, NOW(), NOW(), NOW(), NOW()
  )
  RETURNING id, email, full_name, phone, phone_verified_at, principal_type, is_active
`;

export const OAUTH_TOUCH_USER_LOGIN_SQL = `
  UPDATE users
  SET email_verified_at = COALESCE(email_verified_at, NOW()),
      last_login_at = NOW(),
      updated_at = NOW()
  WHERE id = $1
`;

export const OAUTH_UPSERT_IDENTITY_SQL = `
  INSERT INTO user_identities (
    id, user_id, provider, provider_subject, email, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW())
  ON CONFLICT (provider, provider_subject) DO UPDATE SET
    email = EXCLUDED.email,
    updated_at = NOW()
`;

export const PASSKEY_LIST_BY_USER_SQL = `
  SELECT id, credential_id, device_name, transports_json, counter::text AS counter,
         last_used_at, created_at
  FROM user_passkeys
  WHERE user_id = $1
  ORDER BY created_at DESC
`;

export const PASSKEY_SELECT_BY_CREDENTIAL_ID_SQL = `
  SELECT pk.id, pk.user_id, pk.credential_id, pk.public_key, pk.counter::text AS counter,
         pk.device_name, pk.transports_json,
         u.email, u.full_name, u.phone, u.principal_type, u.is_active
  FROM user_passkeys pk
  JOIN users u ON u.id = pk.user_id
  WHERE pk.credential_id = $1
  LIMIT 1
`;

export const PASSKEY_LIST_BY_EMAIL_SQL = `
  SELECT pk.credential_id, pk.transports_json
  FROM user_passkeys pk
  JOIN users u ON u.id = pk.user_id
  WHERE LOWER(u.email) = $1 AND u.is_active = true
  ORDER BY pk.created_at DESC
`;

export const PASSKEY_INSERT_SQL = `
  INSERT INTO user_passkeys (
    id, user_id, credential_id, public_key, counter, device_name, transports_json, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, 0, $4, $5::jsonb, NOW())
  RETURNING id, credential_id, device_name, transports_json, counter::text AS counter,
            last_used_at, created_at
`;

export const PASSKEY_DELETE_BY_ID_SQL = `
  DELETE FROM user_passkeys
  WHERE id = $1 AND user_id = $2
  RETURNING id
`;

export const PASSKEY_TOUCH_USED_SQL = `
  UPDATE user_passkeys
  SET counter = CASE
        WHEN $2::bigint IS NOT NULL AND $2::bigint > counter THEN $2::bigint
        ELSE counter
      END,
      last_used_at = NOW()
  WHERE id = $1
`;

export const DEVICE_TOKEN_LIST_BY_USER_SQL = `
  SELECT id, platform, provider, push_token, device_name, app_version,
         is_active, last_seen_at, created_at, updated_at
  FROM user_device_tokens
  WHERE user_id = $1 AND is_active = true
  ORDER BY last_seen_at DESC
  LIMIT 25
`;

export const DEVICE_TOKEN_UPSERT_SQL = `
  INSERT INTO user_device_tokens (
    id, user_id, platform, provider, push_token, device_name, app_version,
    is_active, last_seen_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5, $6,
    true, NOW(), NOW(), NOW()
  )
  ON CONFLICT (user_id, push_token) DO UPDATE SET
    platform = EXCLUDED.platform,
    provider = EXCLUDED.provider,
    device_name = COALESCE(EXCLUDED.device_name, user_device_tokens.device_name),
    app_version = COALESCE(EXCLUDED.app_version, user_device_tokens.app_version),
    is_active = true,
    last_seen_at = NOW(),
    updated_at = NOW()
  RETURNING id, platform, provider, push_token, device_name, app_version,
            is_active, last_seen_at, created_at, updated_at
`;

export const DEVICE_TOKEN_DELETE_BY_ID_SQL = `
  DELETE FROM user_device_tokens
  WHERE id = $1 AND user_id = $2
  RETURNING id
`;
