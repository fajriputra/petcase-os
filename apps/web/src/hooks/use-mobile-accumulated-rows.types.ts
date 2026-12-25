export interface UseMobileAccumulatedRowsOptions<TItem> {
  page: number;
  filterKey: string;
  isMobile: boolean;
  isPlaceholderData?: boolean;
  getKey: (item: TItem) => string;
}

export interface MobileAccumulatedState<TItem> {
  filterKey: string;
  pages: Record<number, TItem[]>;
}
