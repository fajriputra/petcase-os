export const IS_EMAIL_VERIFIED_SELECT_USERS_SQL = `SELECT email_verified_at FROM users WHERE id = $1 LIMIT 1`;

export const USER_CAN_CREATE_ORGANIZATION_SELECT_MEMBERSHIPS_SQL = `SELECT id, organization_id FROM memberships WHERE user_id = $1`;

export const USER_CAN_CREATE_ORGANIZATION_SELECT_MEMBERSHIP_ROLES_SQL = `SELECT 1 AS one
         FROM membership_roles mr
         JOIN roles r ON r.id = mr.role_id AND r.organization_id = mr.organization_id
         WHERE mr.organization_id = $1 AND mr.membership_id = $2 AND r.code = 'ORG_OWNER'
         LIMIT 1`;
