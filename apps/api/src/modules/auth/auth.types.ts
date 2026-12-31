import type { AuthTransport, PrincipalType } from '../../common/auth/auth.types';

export type AccountTypeOption = 'business' | 'pet_parent';

export interface SessionTokensResult {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  sessionId: string;
  user: {
    id: string;
    email: string;
    full_name: string;
    phone: string | null;
    principal_type: PrincipalType;
    mfa_enabled: boolean;
  };
}

export interface MfaChallengePayload {
  userId: string;
  transport: AuthTransport;
  attempts?: number;
}

export interface AuthActionMeta {
  ip?: string;
  userAgent?: string;
  correlationId?: string;
}

export interface GoogleOAuthUrlResult {
  configured: boolean;
  authorization_url: string | null;
  state: string;
  account_type: AccountTypeOption;
  redirect_uri: string;
  sandbox_enabled: boolean;
  message?: string;
}

export interface OAuthStatePayload {
  accountType: AccountTypeOption;
  client: 'web' | 'mobile';
  codeChallenge?: string;
  createdAt: number;
}

export interface PasskeyChallengePayload {
  challenge: string;
  userId?: string;
  createdAt: number;
}

export interface UserPasskeyView {
  id: string;
  credential_id: string;
  device_name: string;
  transports: string[];
  counter: number;
  last_used_at: string | null;
  created_at: string;
}

export interface PasskeyRegistrationOptionsResult {
  challenge: string;
  rp: {
    id: string;
    name: string;
  };
  user: {
    id: string;
    name: string;
    display_name: string;
  };
  pub_key_cred_params: Array<{ type: 'public-key'; alg: number }>;
  timeout: number;
  attestation: 'none';
  authenticator_selection: {
    resident_key: 'preferred';
    user_verification: 'preferred';
  };
  exclude_credentials: Array<{
    id: string;
    type: 'public-key';
    transports?: string[];
  }>;
  webauthn_options: Record<string, unknown>;
}

export interface PasskeyLoginOptionsResult {
  challenge: string;
  rp_id: string;
  timeout: number;
  user_verification: 'required' | 'preferred';
  allow_credentials: Array<{
    id: string;
    type: 'public-key';
    transports?: string[];
  }>;
  webauthn_options: Record<string, unknown>;
}

export interface ResetPasswordQueryRow {
  id: string;
}

export interface GetMyOrganizationsQueryRow {
  membership_id: string;
  organization_id: string;
  membership_status: string;
  branch_scope_mode: 'EXPLICIT' | 'ALL_BRANCHES';
  org_name: string;
  org_slug: string;
  org_status: string;
  business_type: string;
  currency_code: string;
  timezone: string;
}

export interface GetMyOrganizationsQueryRow2 {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  is_primary: boolean;
}

export interface GetMyOrganizationsQueryRow3 {
  role_code: string;
  role_name: string;
  branch_id: string | null;
}

export interface GetMyOrganizationsQueryRow4 {
  feature_code: string;
  entitlement_type: string;
  is_enabled: boolean;
  limit_value: number | null;
}

export interface GetMyOrganizationsQueryRow5 {
  branch_id: string | null;
  code: string;
}

export interface GetMyOrganizationsSubscriptionRow {
  status: string;
  current_period_end: Date;
  trial_ends_at: Date | null;
  grace_ends_at: Date | null;
  plan_code: string;
  plan_name: string;
}

export interface HandleGoogleOAuthCallbackQueryRow {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  phone_verified_at: Date | null;
  principal_type: PrincipalType;
  is_active: boolean;
}

export interface RegisterQueryRow {
  id: string;
}

export interface RegisterQueryRow2 {
  id: string;
  email: string;
  principal_type: PrincipalType;
}

export interface VerifyEmailUserRow {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  phone_verified_at: Date | null;
  principal_type: PrincipalType;
  is_active: boolean;
}

export interface ResendVerificationQueryRow {
  email: string;
  full_name: string;
  principal_type: PrincipalType;
  email_verified_at: Date | null;
}

export interface ResendVerificationPublicQueryRow {
  id: string;
  email: string;
  full_name: string;
  principal_type: PrincipalType;
  is_active: boolean;
  email_verified_at: Date | null;
}

export interface LoginQueryRow {
  id: string;
  email: string;
  password_hash: string | null;
  full_name: string;
  phone: string | null;
  principal_type: PrincipalType;
  is_active: boolean;
  email_verified_at: Date | null;
  failed_login_attempts: number;
  locked_until: Date | null;
}

export interface VerifyMfaLoginQueryRow {
  id: string;
  encrypted_secret: string;
  recovery_code_hashes: string[] | null;
}

export interface VerifyMfaLoginQueryRow2 {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  principal_type: PrincipalType;
}

export interface RefreshQueryRow {
  id: string;
  user_id: string;
  token_family_id: string;
  mfa_verified: boolean;
  revoked_at: Date | null;
  expires_at: Date;
  email: string;
  full_name: string;
  phone: string | null;
  principal_type: PrincipalType;
  is_active: boolean;
}

export interface ForgotPasswordQueryRow {
  id: string;
  email: string;
  is_active: boolean;
}

export interface ResetPasswordQueryRow2 {
  id: string;
  user_id: string;
  expires_at: Date;
  used_at: Date | null;
}

export interface ConfirmMfaQueryRow {
  id: string;
  encrypted_secret: string;
}

export interface GetMeQueryRow {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  principal_type: PrincipalType;
  is_active: boolean;
  email_verified_at: Date | null;
  last_login_at: Date | null;
}

export interface GetPasskeyRegisterOptionsQueryRow {
  credential_id: string;
  transports_json: unknown;
}

export interface VerifyPasskeyRegisterQueryRow {
  id: string;
  user_id: string;
}

export interface VerifyPasskeyLoginQueryRow {
  id: string;
  user_id: string;
  credential_id: string;
  public_key: string;
  counter: string;
  device_name: string;
  transports_json?: unknown;
  email: string;
  full_name: string;
  phone: string | null;
  principal_type: PrincipalType;
  is_active: boolean;
}
