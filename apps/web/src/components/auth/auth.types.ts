export interface LoginResponse {
  mfa_required: boolean;
  mfa_challenge_token?: string;
}
