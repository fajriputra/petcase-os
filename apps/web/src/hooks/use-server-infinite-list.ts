import { useInfiniteQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import type {
  UseServerInfiniteListOptions,
  UseServerInfiniteListResult,
} from './use-server-infinite-list.types';

/**
 * Hook standar Pawsnora untuk daftar berpola Infinite Scroll berbasis server (`page` & `page_size`).
 * Memanfaatkan `meta.page` dan `meta.total_pages` dari format envelope flat backend.
 */
export function useServerInfiniteList<TItem>({
  queryKey,
  pageSize = 10,
  enabled = true,
  fetchPage,
}: UseServerInfiniteListOptions<TItem>): UseServerInfiniteListResult<TItem> {
  const query = useInfiniteQuery({
    queryKey: [...queryKey, pageSize],
    enabled,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchPage(Number(pageParam), pageSize),
    getNextPageParam: (lastPage, allPages) => {
      const meta = lastPage.meta;
      if (typeof meta?.page === 'number' && typeof meta?.total_pages === 'number') {
        return meta.page < meta.total_pages ? meta.page + 1 : undefined;
      }
      if (lastPage.items.length >= pageSize) {
        return allPages.length + 1;
      }
      return undefined;
    },
  });

  const items = useMemo(
    () => (query.data?.pages ?? []).flatMap((p) => p.items),
    [query.data?.pages],
  );

  const totalItems = useMemo(() => {
    const firstMeta = query.data?.pages[0]?.meta;
    if (typeof firstMeta?.total === 'number') return firstMeta.total;
    return items.length;
  }, [query.data?.pages, items.length]);

  const fetchNext = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      void query.fetchNextPage();
    }
  }, [query]);

  const refetch = useCallback(() => {
    void query.refetch();
  }, [query]);

  return {
    items,
    totalItems,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    hasNextPage: Boolean(query.hasNextPage),
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: fetchNext,
    refetch,
  };
}
