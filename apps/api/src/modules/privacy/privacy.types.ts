import type { PrincipalType } from '../../common/auth/auth.types';

export type AccountDeletionStatus = 'REQUESTED' | 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';

export interface AccountDeletionRequestView {
  id: string;
  user_id: string;
  reason: string | null;
  status: AccountDeletionStatus;
  scheduled_purge_at: string;
  completed_at: string | null;
  created_at: string;
}

export interface RequestEmailOtpQueryRow {
  id: string;
  email: string;
  full_name: string;
  principal_type: PrincipalType;
  is_active: boolean;
  email_verified_at: Date | null;
}

export interface VerifyEmailOtpQueryRow {
  id: string;
  user_id: string;
  code_hash: string;
  attempts: number;
  expires_at: string;
  consumed_at: string | null;
}

export interface VerifyEmailOtpQueryRow2 {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  principal_type: PrincipalType;
  is_active: boolean;
}

export interface CancelAccountDeletionQueryRow {
  id: string;
}
