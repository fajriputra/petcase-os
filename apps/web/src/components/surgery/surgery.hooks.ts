'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { apiRequest } from '@/lib/api-client';

export function useSurgeryBillingPermissions(
  orgId: string,
  branchId: string | undefined,
  overrides?: {
    canIssueInvoice?: boolean;
    canRecordPayment?: boolean;
    canReadInvoice?: boolean;
  },
) {
  const needLookup =
    overrides?.canIssueInvoice === undefined ||
    overrides?.canRecordPayment === undefined ||
    overrides?.canReadInvoice === undefined;

  const orgsQuery = useQuery({
    queryKey: ['me', 'organizations'],
    enabled: needLookup && Boolean(orgId),
    staleTime: 60_000,
    queryFn: async () => (await apiRequest<MyOrganizationSummary[]>('/me/organizations')).data,
  });

  const permissionSet = useMemo(() => {
    const activeOrg = orgsQuery.data?.find((o) => o.organization_id === orgId);
    if (!activeOrg) return new Set<string>();
    const effective =
      branchId && activeOrg.permissions_by_branch?.[branchId]
        ? activeOrg.permissions_by_branch[branchId]
        : (activeOrg.org_wide_permissions ?? activeOrg.permissions ?? []);
    return new Set(effective);
  }, [orgsQuery.data, orgId, branchId]);

  return {
    canIssueInvoice: overrides?.canIssueInvoice ?? permissionSet.has('finance.invoice.manage'),
    canRecordPayment: overrides?.canRecordPayment ?? permissionSet.has('finance.payment.record'),
    canReadInvoice: overrides?.canReadInvoice ?? permissionSet.has('finance.invoice.read'),
  };
}

export function getSurgeryInvoiceBadgeTone(
  status: string | null | undefined,
): 'forest' | 'ochre' | 'neutral' {
  if (status === 'PAID') return 'forest';
  if (status === 'ISSUED' || status === 'PARTIALLY_PAID') return 'ochre';
  return 'neutral';
}
