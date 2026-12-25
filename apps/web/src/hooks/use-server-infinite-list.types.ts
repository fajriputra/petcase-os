import type { ResponseMeta } from '@petcare/types';

export interface InfinitePageResult<TItem> {
  items: TItem[];
  meta?: ResponseMeta;
}

export interface UseServerInfiniteListOptions<TItem> {
  queryKey: readonly unknown[];
  pageSize?: number;
  enabled?: boolean;
  fetchPage: (page: number, pageSize: number) => Promise<InfinitePageResult<TItem>>;
}

export interface UseServerInfiniteListResult<TItem> {
  items: TItem[];
  totalItems: number;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  refetch: () => void;
}
