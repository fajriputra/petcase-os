import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import type { PrescriptionItemInputDto } from './pharmacy.dto';

/**
 * Memastikan tidak ada obat/varian duplikat dalam satu resep.
 * Jika `product_variant_id` diisi, keunikan dicek per `product_variant_id`;
 * jika tidak diisi, dicek per `product_id` (tanpa varian).
 */
export function assertNoDuplicatePrescriptionItems(items: readonly PrescriptionItemInputDto[]): void {
  const seen = new Set<string>();
  for (const item of items) {
    const key = item.product_variant_id
      ? `variant:${item.product_variant_id}`
      : `product:${item.product_id}`;
    if (seen.has(key)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Obat/varian yang sama tidak boleh ditambahkan lebih dari sekali dalam satu resep.',
      });
    }
    seen.add(key);
  }
}

/**
 * Memvalidasi string tanggal kalender ISO (`YYYY-MM-DD`) secara ketat (menolak 2026-02-31).
 */
export function isValidIsoDateOnly(raw: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}
