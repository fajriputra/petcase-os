import { QueryClient } from '@tanstack/react-query';

/**
 * Helper pembatas queryKey TanStack Query wajib per [organizationId, branchId]
 * untuk mencegah kebocoran cache lintas tenant/cabang (AR-36 & COMPONENT-SPECIFICATION.md §0).
 */
export function tenantQueryKey(
  organizationId: string,
  branchId: string | null,
  resource: string,
  params?: Record<string, unknown>,
): readonly unknown[] {
  const base = branchId
    ? (['org', organizationId, 'branch', branchId, resource] as const)
    : (['org', organizationId, resource] as const);

  return params ? [...base, params] : base;
}

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: 0,
      },
    },
  });
}
