export interface VerifyEmailApiResponse {
  verified: boolean;
  principal_type: 'TENANT_STAFF' | 'PORTAL_CUSTOMER' | 'PLATFORM_ADMIN';
  email: string;
  auto_logged_in: boolean;
  redirect_to: '/onboarding' | '/select-org' | '/auth/login';
}

export interface VerifyEmailSuccessProps {
  principalType: 'TENANT_STAFF' | 'PORTAL_CUSTOMER' | 'PLATFORM_ADMIN';
  targetHref: string;
  autoLoggedIn: boolean;
}
