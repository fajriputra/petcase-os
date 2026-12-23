'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import type { SelectOption } from '@/components/ui/select.types';
import { apiRequest } from '@/lib/api-client';

interface CursorPaginatedPayload<T> {
  items: T[];
  next_cursor: string | null;
  has_more?: boolean;
}

export interface UseAsyncComboboxOptionsParams<T> {
  queryKeyBase: readonly unknown[];
  endpoint: string;
  organizationId: string;
  branchId?: string;
  enabled?: boolean;
  pageSize?: number;
  extraParams?: Record<string, string | undefined>;
  mapItem: (item: T) => SelectOption;
}

/**
 * Hook standar untuk Combobox/Select berbasis API dengan:
 * - Infinite scroll cursor pagination (default 10 item per request)
 * - Pencarian server ber-debounce langsung dari input Combobox (`onSearchChange`)
 */
export function useAsyncCombobox<T>({
  queryKeyBase,
  endpoint,
  organizationId,
  branchId,
  enabled = true,
  pageSize = 10,
  extraParams,
  mapItem,
}: UseAsyncComboboxOptionsParams<T>) {
  const [search, setSearch] = useState('');

  const query = useInfiniteQuery({
    queryKey: [...queryKeyBase, { search, extraParams, pageSize }],
    enabled: enabled && Boolean(organizationId),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const qs = new URLSearchParams({ limit: String(pageSize) });
      if (search.trim()) qs.set('search', search.trim());
      if (pageParam) qs.set('cursor', pageParam);
      if (extraParams) {
        for (const [k, v] of Object.entries(extraParams)) {
          if (v && v.trim()) qs.set(k, v.trim());
        }
      }
      return (
        await apiRequest<CursorPaginatedPayload<T>>(`${endpoint}?${qs.toString()}`, {
          organizationId,
          branchId,
        })
      ).data;
    },
    getNextPageParam: (lastPage) =>
      lastPage.has_more === false ? undefined : (lastPage.next_cursor ?? undefined),
  });

  const items = useMemo(() => {
    const pages = query.data?.pages ?? [];
    const seen = new Set<string>();
    const merged: T[] = [];
    for (const page of pages) {
      for (const item of page.items ?? []) {
        const mapped = mapItem(item);
        if (!seen.has(mapped.value)) {
          seen.add(mapped.value);
          merged.push(item);
        }
      }
    }
    return merged;
  }, [query.data, mapItem]);

  const options = useMemo<SelectOption[]>(() => items.map(mapItem), [items, mapItem]);

  const handleLoadMore = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  }, [query]);

  return {
    items,
    options,
    pageSize,
    loading: query.isLoading || query.isFetchingNextPage,
    hasMore: Boolean(query.hasNextPage),
    onSearchChange: setSearch,
    onLoadMore: handleLoadMore,
  };
}
