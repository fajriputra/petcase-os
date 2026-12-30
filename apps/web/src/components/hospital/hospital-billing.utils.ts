'use client';

import { useQuery } from '@tanstack/react-query';
import type { MyOrganizationSummary } from '@/components/workspace-shell.types';
import { apiRequest } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';

export interface HospitalBillingPermissions {
  canIssueInvoice: boolean;
  canRecordPayment: boolean;
  canReadInvoice: boolean;
}

export function useHospitalBillingPermissions(
  orgId: string,
  branchId: string | undefined,
  overrides?: Partial<HospitalBillingPermissions>,
): HospitalBillingPermissions {
  const needsLookup =
    overrides?.canIssueInvoice === undefined ||
    overrides?.canRecordPayment === undefined ||
    overrides?.canReadInvoice === undefined;

  const orgsQuery = useQuery({
    queryKey: ['me', 'organizations'],
    enabled: needsLookup,
    staleTime: 60_000,
    queryFn: async () => (await apiRequest<MyOrganizationSummary[]>('/me/organizations')).data,
  });

  const activeOrg = orgsQuery.data?.find((o) => o.organization_id === orgId);
  const effectivePermissions =
    branchId && activeOrg?.permissions_by_branch?.[branchId]
      ? activeOrg.permissions_by_branch[branchId]
      : (activeOrg?.org_wide_permissions ?? activeOrg?.permissions ?? []);

  const canIssueInvoice =
    overrides?.canIssueInvoice ?? effectivePermissions.includes('finance.invoice.manage');
  const canRecordPayment =
    overrides?.canRecordPayment ?? effectivePermissions.includes('finance.payment.record');
  const canReadInvoice =
    overrides?.canReadInvoice ??
    (canIssueInvoice || effectivePermissions.includes('finance.invoice.read'));

  return {
    canIssueInvoice,
    canRecordPayment,
    canReadInvoice,
  };
}

export function getHospitalInvoiceBadgeMeta(status?: string | null): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'PAID':
      return {
        label: 'Lunas',
        className: 'border-emerald-600/30 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
      };
    case 'PARTIALLY_PAID':
      return {
        label: 'Dibayar Sebagian',
        className: 'border-amber-500/35 bg-amber-50 text-amber-800 hover:bg-amber-100',
      };
    case 'ISSUED':
      return {
        label: 'Terbit',
        className: 'border-amber-500/35 bg-amber-50 text-amber-800 hover:bg-amber-100',
      };
    case 'DRAFT':
      return {
        label: 'Draf',
        className: 'border-line-strong bg-paper-deep text-ink-soft hover:bg-paper',
      };
    default:
      return {
        label: status ? formatEnumLabel(status) : 'Terbit',
        className: 'border-forest-200 bg-forest-50 text-forest-800 hover:bg-forest-100',
      };
  }
}
