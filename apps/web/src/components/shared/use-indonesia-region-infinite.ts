'use client';

import { type InfiniteData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiSuccessEnvelope } from '@petcare/types';
import { useCallback, useMemo, useState } from 'react';
import { apiRequest } from '@/lib/api-client';
import {
  INDONESIA_REGION_PAGE_SIZE,
  INDONESIA_REGION_STALE_MS,
} from './indonesia-region-fields.constants';
import type {
  IndonesiaRegionPageData,
  UseIndonesiaRegionInfiniteParams,
} from './indonesia-region-fields.types';

/**
 * Hook infinite scroll + pencarian server-side untuk endpoint `/public/regions/indonesia`.
 * - Lazy-loading (hanya memuat halaman 1 ketika `enabled` aktif).
 * - Mengikuti meta pagination standar Pawsnora (`page`, `page_size`, `total`, `total_pages`).
 * - Mengubah kata kunci pencarian saat berada di halaman 2/3+ selalu mereset kembali ke halaman 1.
 */
export function useIndonesiaRegionInfinite<TItem>({
  level,
  province,
  city,
  district,
  subdistrict,
  enabled,
  pageSize = INDONESIA_REGION_PAGE_SIZE,
}: UseIndonesiaRegionInfiniteParams) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');

  const buildQueryKey = useCallback(
    (qValue: string) =>
      [
        'public',
        'regions',
        'indonesia',
        level,
        province ?? '',
        city ?? '',
        district ?? '',
        subdistrict ?? '',
        qValue,
        pageSize,
      ] as const,
    [level, province, city, district, subdistrict, pageSize],
  );

  const queryKey = useMemo(() => buildQueryKey(search), [buildQueryKey, search]);

  const handleSearchChange = useCallback(
    (rawQuery: string) => {
      const nextQuery = rawQuery.trim();
      const targetKey = buildQueryKey(nextQuery);
      // Pastikan kembali ke halaman 1 meskipun query tujuan sebelumnya sudah digulir ke halaman 2/3+
      queryClient.setQueryData<InfiniteData<ApiSuccessEnvelope<IndonesiaRegionPageData<TItem>>, number>>(
        targetKey,
        (cached) => {
          if (!cached || cached.pages.length <= 1) return cached;
          return {
            pages: cached.pages.slice(0, 1),
            pageParams: cached.pageParams.slice(0, 1),
          };
        },
      );
      setSearch(nextQuery);
    },
    [buildQueryKey, queryClient],
  );

  const query = useInfiniteQuery({
    queryKey,
    enabled,
    initialPageParam: 1,
    staleTime: INDONESIA_REGION_STALE_MS,
    queryFn: async ({ pageParam }) => {
      const qs = new URLSearchParams({
        level,
        page: String(pageParam),
        page_size: String(pageSize),
      });
      if (province) qs.set('province', province);
      if (city) qs.set('city', city);
      if (district) qs.set('district', district);
      if (subdistrict) qs.set('subdistrict', subdistrict);
      if (search) qs.set('q', search);
      return apiRequest<IndonesiaRegionPageData<TItem>>(
        `/public/regions/indonesia?${qs.toString()}`,
      );
    },
    getNextPageParam: (lastPage) => {
      const currentPage = lastPage.meta.page ?? 1;
      const totalPages = lastPage.meta.total_pages ?? 1;
      return currentPage < totalPages ? currentPage + 1 : undefined;
    },
  });

  const items = useMemo<TItem[]>(() => {
    if (!query.data) return [];
    return query.data.pages.flatMap((page) => page.data.items);
  }, [query.data]);

  const loadMore = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  }, [query]);

  return {
    search,
    items,
    loading: query.isLoading || query.isFetchingNextPage,
    hasMore: Boolean(query.hasNextPage),
    loadMore,
    handleSearchChange,
  };
}
