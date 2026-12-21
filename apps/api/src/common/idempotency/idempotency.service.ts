import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DomainException } from '../exceptions/domain.exception';
import { sha256Hex } from '../security/crypto.util';
import type { ExecuteInTenantTxQueryRow, IdempotencyExecutionResult } from './idempotency.types';
export type { IdempotencyExecutionResult } from './idempotency.types';
import {
  EXECUTE_IN_TENANT_TX_INSERT_IDEMPOTENCY_RECORDS_SQL,
  EXECUTE_IN_TENANT_TX_SELECT_IDEMPOTENCY_RECORDS_SQL,
  EXECUTE_IN_TENANT_TX_UPDATE_IDEMPOTENCY_RECORDS_SQL,
} from './idempotency.queries';

/**
 * Pengelola idempotensi berbasis tabel `idempotency_records` (ADR-0013).
 * Dijalankan di dalam transaksi tenant (`SET LOCAL app.current_organization_id`) untuk menjamin atomisitas.
 */
@Injectable()
export class IdempotencyService {
  async executeInTenantTx<T>(
    client: PoolClient,
    params: {
      organizationId: string;
      endpointKey: string;
      idempotencyKey: string | undefined;
      payload: unknown;
      statusCode?: number;
      handler: () => Promise<T>;
    },
  ): Promise<IdempotencyExecutionResult<T>> {
    const key = params.idempotencyKey?.trim();
    if (!key || key.length > 128) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Header Idempotency-Key wajib diisi (maksimal 128 karakter).',
      });
    }

    const requestHash = sha256Hex(JSON.stringify(params.payload ?? null));

    const existing = await client.query<ExecuteInTenantTxQueryRow<T>>(
      EXECUTE_IN_TENANT_TX_SELECT_IDEMPOTENCY_RECORDS_SQL,
      [params.organizationId, params.endpointKey, key],
    );

    const row = existing.rows[0];
    if (row) {
      if (row.request_hash !== requestHash) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'IDEMPOTENCY_CONFLICT',
          subCode: 'IDEMPOTENCY_PAYLOAD_MISMATCH',
          message: 'Idempotency-Key sudah digunakan dengan payload permintaan yang berbeda.',
        });
      }
      if (row.status === 'IN_PROGRESS') {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'IDEMPOTENCY_IN_PROGRESS',
          message: 'Permintaan dengan Idempotency-Key yang sama masih sedang diproses.',
        });
      }
      if (row.status === 'COMPLETED' && row.response_body_json !== null) {
        return {
          statusCode: row.response_status_code ?? params.statusCode ?? 200,
          body: row.response_body_json,
          replayed: true,
        };
      }
    }

    if (!row) {
      await client.query(EXECUTE_IN_TENANT_TX_INSERT_IDEMPOTENCY_RECORDS_SQL, [
        params.organizationId,
        params.endpointKey,
        key,
        requestHash,
      ]);
    }

    const body = await params.handler();
    const statusCode = params.statusCode ?? 200;

    await client.query(EXECUTE_IN_TENANT_TX_UPDATE_IDEMPOTENCY_RECORDS_SQL, [
      params.organizationId,
      params.endpointKey,
      key,
      statusCode,
      JSON.stringify(body),
    ]);

    return { statusCode, body, replayed: false };
  }
}
