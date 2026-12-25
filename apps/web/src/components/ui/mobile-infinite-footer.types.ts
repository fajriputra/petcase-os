export interface MobileInfiniteFooterProps {
  loadedCount: number;
  totalItems: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  isLoadingMore?: boolean;
  /** Jumlah halaman awal yang otomatis dimuat saat scroll sebelum beralih ke tombol "Muat lagi" (anti footer-chasing) */
  maxAutoLoadPages?: number;
  onLoadMore: () => void;
}
