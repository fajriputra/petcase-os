import { HttpStatus } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  PRODUCT_KIND_SKU_PREFIX,
  WAREHOUSE_TYPE_CODE_PREFIX,
  abbreviateCodeSegment,
  generateUniqueCodeInTx,
  normalizeManualCode,
} from '../../common/utils/code-generator.util';
import { getPgErrorInfo } from '../../common/utils/pg-error.util';
import {
  COMPARE_NUMERIC_EXACT_SQL,
  EXISTS_PRODUCT_SKU_SQL,
  EXISTS_VARIANT_SKU_SQL,
  EXISTS_WAREHOUSE_CODE_SQL,
  EXISTS_WAREHOUSE_LOCATION_CODE_SQL,
  SELECT_AVAILABLE_STOCK_ALL_BATCHES_SQL,
  SELECT_AVAILABLE_STOCK_EXACT_SQL,
} from './inventory-crud.queries';
import type { AvailableStockCheckRow } from './inventory.types';

export function isPgForeignKeyViolation(err: unknown): boolean {
  return getPgErrorInfo(err).code === '23503';
}

export async function resolveWarehouseCodeInTx(
  client: PoolClient,
  orgId: string,
  warehouseType: string,
  _name: string,
  rawCode?: string | null,
  excludeId?: string | null,
): Promise<string> {
  const manual = normalizeManualCode(rawCode);
  if (manual) {
    if (manual.length < 2) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Kode gudang minimal 2 karakter.',
      });
    }
    const dup = await client.query<{ found: number }>(EXISTS_WAREHOUSE_CODE_SQL, [
      orgId,
      manual,
      excludeId ?? null,
    ]);
    if (dup.rows[0]) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: 'Kode gudang sudah digunakan pada organisasi ini.',
      });
    }
    return manual;
  }

  return generateUniqueCodeInTx(client, {
    prefix: 'WH',
    segment: WAREHOUSE_TYPE_CODE_PREFIX[warehouseType] ?? 'RTL',
    padLength: 3,
    alwaysIncludeSequence: true,
    maxCodeLength: 64,
    existsCheck: async (candidate, tx) => {
      const res = await tx.query<{ found: number }>(EXISTS_WAREHOUSE_CODE_SQL, [
        orgId,
        candidate,
        excludeId ?? null,
      ]);
      return Boolean(res.rows[0]);
    },
  });
}

export async function resolveWarehouseLocationCodeInTx(
  client: PoolClient,
  orgId: string,
  warehouseId: string,
  name: string,
  rawCode?: string | null,
  excludeId?: string | null,
): Promise<string> {
  const manual = normalizeManualCode(rawCode);
  if (manual) {
    const dup = await client.query<{ found: number }>(EXISTS_WAREHOUSE_LOCATION_CODE_SQL, [
      orgId,
      warehouseId,
      manual,
      excludeId ?? null,
    ]);
    if (dup.rows[0]) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: 'Kode rak/lokasi sudah digunakan pada gudang ini.',
      });
    }
    return manual;
  }

  return generateUniqueCodeInTx(client, {
    prefix: 'RAK',
    segment: abbreviateCodeSegment(name, 3, 'LOK'),
    padLength: 3,
    alwaysIncludeSequence: true,
    maxCodeLength: 40,
    existsCheck: async (candidate, tx) => {
      const res = await tx.query<{ found: number }>(EXISTS_WAREHOUSE_LOCATION_CODE_SQL, [
        orgId,
        warehouseId,
        candidate,
        excludeId ?? null,
      ]);
      return Boolean(res.rows[0]);
    },
  });
}

export async function resolveProductSkuInTx(
  client: PoolClient,
  orgId: string,
  kind: string,
  name: string,
  rawSku?: string | null,
  excludeId?: string | null,
): Promise<string> {
  const manual = normalizeManualCode(rawSku);
  if (manual) {
    if (manual.length < 2) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'SKU produk minimal 2 karakter.',
      });
    }
    const dup = await client.query<{ found: number }>(EXISTS_PRODUCT_SKU_SQL, [
      orgId,
      manual,
      excludeId ?? null,
    ]);
    if (dup.rows[0]) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: 'SKU produk sudah terdaftar pada organisasi ini.',
      });
    }
    return manual;
  }

  const kindPrefix = PRODUCT_KIND_SKU_PREFIX[kind] ?? 'PRD';
  return generateUniqueCodeInTx(client, {
    prefix: kindPrefix,
    segment: abbreviateCodeSegment(name, 3, 'PRD'),
    padLength: 3,
    alwaysIncludeSequence: true,
    maxCodeLength: 64,
    existsCheck: async (candidate, tx) => {
      const res = await tx.query<{ found: number }>(EXISTS_PRODUCT_SKU_SQL, [
        orgId,
        candidate,
        excludeId ?? null,
      ]);
      return Boolean(res.rows[0]);
    },
  });
}

export async function resolveVariantSkuInTx(
  client: PoolClient,
  orgId: string,
  productSku: string,
  productName: string,
  variantName: string,
  rawSku?: string | null,
  excludeId?: string | null,
): Promise<string> {
  const manual = normalizeManualCode(rawSku);
  if (manual) {
    if (manual.length < 2) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'SKU varian minimal 2 karakter.',
      });
    }
    const dup = await client.query<{ found: number }>(EXISTS_VARIANT_SKU_SQL, [
      orgId,
      manual,
      excludeId ?? null,
    ]);
    if (dup.rows[0]) {
      throw new DomainException({
        status: HttpStatus.CONFLICT,
        code: 'CONFLICT',
        message: 'SKU varian sudah digunakan pada organisasi ini.',
      });
    }
    return manual;
  }

  const sameAsProduct = variantName.trim().toLowerCase() === productName.trim().toLowerCase();
  const variantSegment = sameAsProduct
    ? 'STD'
    : abbreviateCodeSegment(variantName, 3, 'VAR', false);

  return generateUniqueCodeInTx(client, {
    prefix: productSku,
    segment: variantSegment,
    padLength: 3,
    alwaysIncludeSequence: false,
    maxCodeLength: 64,
    existsCheck: async (candidate, tx) => {
      const res = await tx.query<{ found: number }>(EXISTS_VARIANT_SKU_SQL, [
        orgId,
        candidate,
        excludeId ?? null,
      ]);
      return Boolean(res.rows[0]);
    },
  });
}

export async function checkAvailableStockInTx(
  client: PoolClient,
  orgId: string,
  warehouseId: string,
  productVariantId: string,
  batchId: string | null,
): Promise<AvailableStockCheckRow> {
  const res = await client.query<AvailableStockCheckRow>(SELECT_AVAILABLE_STOCK_EXACT_SQL, [
    orgId,
    warehouseId,
    productVariantId,
    batchId,
  ]);
  return (
    res.rows[0] ?? {
      available_qty: '0',
      on_hand_qty: '0',
      reserved_qty: '0',
    }
  );
}

export async function assertSufficientAvailableStockInTx(
  client: PoolClient,
  params: {
    orgId: string;
    warehouseId: string;
    productVariantId: string;
    batchId: string | null;
    requiredQty: string;
    itemLabel: string;
    contextLabel: string;
  },
): Promise<AvailableStockCheckRow> {
  const bal = await checkAvailableStockInTx(
    client,
    params.orgId,
    params.warehouseId,
    params.productVariantId,
    params.batchId,
  );
  const cmpRes = await client.query<{ is_less: boolean }>(COMPARE_NUMERIC_EXACT_SQL, [
    bal.available_qty,
    params.requiredQty,
  ]);
  if (cmpRes.rows[0]?.is_less) {
    const availFormatted = Number(bal.available_qty);
    const reqFormatted = Number(params.requiredQty);
    if (!params.batchId) {
      const allBatchesRes = await client.query<{ available_qty: string }>(
        SELECT_AVAILABLE_STOCK_ALL_BATCHES_SQL,
        [params.orgId, params.warehouseId, params.productVariantId],
      );
      const totalAcross = Number(allBatchesRes.rows[0]?.available_qty ?? '0');
      if (totalAcross > availFormatted) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INSUFFICIENT_STOCK',
          message: `Stok non-batch untuk ${params.itemLabel} di ${params.contextLabel} tidak mencukupi (tersedia non-batch: ${availFormatted}, diminta: ${reqFormatted}). Produk ini memiliki stok per batch (total: ${totalAcross}) — pilih nomor batch terlebih dahulu.`,
        });
      }
    }
    throw new DomainException({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code: 'BUSINESS_RULE_VIOLATION',
      subCode: 'INSUFFICIENT_STOCK',
      message: `Stok tersedia untuk ${params.itemLabel} di ${params.contextLabel} tidak mencukupi (tersedia: ${availFormatted}, diminta: ${reqFormatted}).`,
    });
  }
  return bal;
}
