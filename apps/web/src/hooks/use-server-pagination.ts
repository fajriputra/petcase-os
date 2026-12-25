import { useCallback, useEffect, useRef, useState } from 'react';
import type { PaginationMetaInput, ServerPaginationState } from './use-server-pagination.types';
import {
  resolveEffectiveServerPage,
  resolveServerPaginationMeta,
} from './use-server-pagination.utils';

/**
 * State pagination server-side dengan reset otomatis ke halaman 1 setiap kali `filterKey`
 * (kombinasi pencarian & filter) berubah — memastikan query API langsung memuat ulang dari halaman 1.
 */
export function useServerPagination(
  initialPageSize = 10,
  filterKey?: string,
): ServerPaginationState {
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const prevFilterRef = useRef<string | undefined>(filterKey);

  // Sinkronkan halaman ke 1 secara langsung pada render saat filter berubah agar tidak sempat hit API dengan page lama
  const effectivePage = resolveEffectiveServerPage(page, prevFilterRef.current, filterKey);

  useEffect(() => {
    if (prevFilterRef.current !== filterKey) {
      prevFilterRef.current = filterKey;
      setPageState(1);
    }
  }, [filterKey]);

  const setPage = useCallback((nextPage: number) => {
    setPageState(Math.max(1, nextPage));
  }, []);

  const setPageSize = useCallback((nextSize: number) => {
    setPageSizeState(nextSize);
    setPageState(1);
  }, []);

  const resolveMeta = useCallback(
    (meta: PaginationMetaInput, fallbackCount: number) =>
      resolveServerPaginationMeta(meta, effectivePage, pageSize, fallbackCount),
    [effectivePage, pageSize],
  );

  return {
    page: effectivePage,
    pageSize,
    setPage,
    setPageSize,
    resolveMeta,
  };
}
