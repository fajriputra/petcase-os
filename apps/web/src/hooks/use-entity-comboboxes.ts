'use client';

import { useCallback, useMemo } from 'react';
import type { CustomerItem } from '@/components/customers/customers.types';
import type { PetSummaryItem } from '@/components/patients/patients.types';
import type { SelectOption } from '@/components/ui/select.types';
import { useAsyncCombobox } from './use-async-combobox';

/**
 * Combobox async pasien hewan: infinite scroll 10 item per halaman + pencarian server ber-debounce.
 */
export function usePetCombobox(
  orgId: string,
  opts?: { customerId?: string; enabled?: boolean; pageSize?: number },
) {
  const mapPet = useCallback(
    (p: PetSummaryItem): SelectOption => ({
      value: p.id,
      label: `${p.name} — ${p.primary_owner?.customer_name ?? p.species_name ?? 'Hewan'}`,
    }),
    [],
  );

  const extraParams = useMemo(
    () => (opts?.customerId ? { customer_id: opts.customerId } : undefined),
    [opts?.customerId],
  );

  const combo = useAsyncCombobox<PetSummaryItem>({
    queryKeyBase: ['combobox', 'pets', orgId],
    endpoint: '/pets',
    organizationId: orgId,
    enabled: opts?.enabled ?? true,
    pageSize: opts?.pageSize ?? 10,
    extraParams,
    mapItem: mapPet,
  });

  return {
    ...combo,
    selectProps: {
      options: combo.options,
      pageSize: combo.pageSize,
      loading: combo.loading,
      hasMore: combo.hasMore,
      onSearchChange: combo.onSearchChange,
      onLoadMore: combo.onLoadMore,
      searchPlaceholder: 'Ketik nama hewan untuk mencari…',
    },
  };
}

/**
 * Combobox async pelanggan: infinite scroll 10 item per halaman + pencarian server ber-debounce.
 */
export function useCustomerCombobox(
  orgId: string,
  opts?: { enabled?: boolean; pageSize?: number; activeOnly?: boolean; hasPetsOnly?: boolean },
) {
  const mapCustomer = useCallback(
    (c: CustomerItem): SelectOption => ({
      value: c.id,
      label: c.phone ? `${c.full_name} (${c.phone})` : `${c.full_name} (${c.code})`,
    }),
    [],
  );

  const extraParams = useMemo(() => {
    const params: Record<string, string> = {};
    if (opts?.activeOnly) params.is_active = 'true';
    if (opts?.hasPetsOnly) params.has_pets = 'true';
    return Object.keys(params).length > 0 ? params : undefined;
  }, [opts?.activeOnly, opts?.hasPetsOnly]);

  const combo = useAsyncCombobox<CustomerItem>({
    queryKeyBase: ['combobox', 'customers', orgId],
    endpoint: '/customers',
    organizationId: orgId,
    enabled: opts?.enabled ?? true,
    pageSize: opts?.pageSize ?? 10,
    extraParams,
    mapItem: mapCustomer,
  });

  return {
    ...combo,
    selectProps: {
      options: combo.options,
      pageSize: combo.pageSize,
      loading: combo.loading,
      hasMore: combo.hasMore,
      onSearchChange: combo.onSearchChange,
      onLoadMore: combo.onLoadMore,
      searchPlaceholder: 'Ketik nama atau nomor HP pelanggan…',
    },
  };
}
