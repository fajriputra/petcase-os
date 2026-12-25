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

export interface SecurityMeProfile {
  id: string;
  email: string;
  full_name: string;
  principal_type?: string;
  mfa_enabled: boolean;
  mfa_verified?: boolean;
}

export interface MfaEnrollPanelProps {
  draft: MfaEnrollResult;
  totpCode: string;
  confirming: boolean;
  onCodeChange: (value: string) => void;
  onConfirm: () => void;
}
