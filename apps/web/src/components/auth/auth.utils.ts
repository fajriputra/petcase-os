import type { CurrentUser } from '@/components/workspace-shell.types';

export function targetPathForSignedInUser(user: CurrentUser): string {
  if (user.principal_type === 'PORTAL_CUSTOMER') return '/portal';
  if (user.principal_type === 'PLATFORM_ADMIN') return '/platform';
  return '/select-org';
}
