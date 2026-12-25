export interface InfiniteScrollSentinelProps {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  totalLoaded: number;
  totalItems?: number;
  endLabel?: string;
}
