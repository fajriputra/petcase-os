import type { PaginationRangeToken } from './pagination.types';
import type { SelectOption } from './select.types';

/** Menormalisasi opsi ukuran halaman (angka maupun SelectOption) menjadi daftar SelectOption. */
export function normalizePageSizeOptions(
  options: readonly (SelectOption | number)[],
): SelectOption[] {
  return options.map((opt) =>
    typeof opt === 'number' ? { value: String(opt), label: `${opt} / halaman` } : opt,
  );
}

/**
 * Menghasilkan daftar nomor halaman dengan rentang titik (ellipsis / range dots),
 * contoh: [1, 'dots-left', 4, 5, 6, 'dots-right', 12].
 */
export function getPaginationRange(
  currentPage: number,
  totalPages: number,
  siblingCount = 1,
): PaginationRangeToken[] {
  if (totalPages <= 0) return [];
  const totalSlots = siblingCount * 2 + 5;
  if (totalPages <= totalSlots) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const safeCurrent = Math.min(Math.max(currentPage, 1), totalPages);
  const leftSibling = Math.max(safeCurrent - siblingCount, 1);
  const rightSibling = Math.min(safeCurrent + siblingCount, totalPages);

  const showLeftDots = leftSibling > 2;
  const showRightDots = rightSibling < totalPages - 1;

  if (!showLeftDots && showRightDots) {
    const leftCount = 3 + siblingCount * 2;
    const leftRange = Array.from({ length: leftCount }, (_, i) => i + 1);
    return [...leftRange, 'dots-right', totalPages];
  }

  if (showLeftDots && !showRightDots) {
    const rightCount = 3 + siblingCount * 2;
    const start = totalPages - rightCount + 1;
    const rightRange = Array.from({ length: rightCount }, (_, i) => start + i);
    return [1, 'dots-left', ...rightRange];
  }

  const middleRange = Array.from(
    { length: rightSibling - leftSibling + 1 },
    (_, i) => leftSibling + i,
  );
  return [1, 'dots-left', ...middleRange, 'dots-right', totalPages];
}
