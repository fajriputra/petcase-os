export interface MfaEnrollResult {
  factor_id: string;
  secret: string;
  otpauth_uri: string;
  recovery_codes?: string[];
}

export interface UserPasskeyItem {
  id: string;
  credential_id: string;
  device_name: string;
  transports: string[];
  counter: number;
  last_used_at: string | null;
  created_at: string;
}
