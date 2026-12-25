import type { ReactNode } from 'react';

export interface LoginResponse {
  mfa_required: boolean;
  mfa_challenge_token?: string;
}

export interface AuthGuestGuardProps {
  children: ReactNode;
}

export interface LoginDemoAccountsPanelProps {
  onSelectEmail: (email: string) => void;
}
