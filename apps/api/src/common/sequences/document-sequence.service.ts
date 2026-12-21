import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type {
  NextDocumentSequenceInput,
  NextDocumentSequenceResult,
  NextInTxQueryRow,
} from './document-sequence.types';
import { NEXT_IN_TX_INSERT_DOCUMENT_SEQUENCES_SQL } from './document-sequence.queries';

/**
 * Layanan penomoran dokumen atomik per organisasi/cabang/periode berbasis `document_sequences`
 * dengan constraint null-safe PostgreSQL 16 `uq_document_sequences_nullsafe` (ADR-0012).
 */
@Injectable()
export class DocumentSequenceService {
  async nextInTx(
    client: PoolClient,
    input: NextDocumentSequenceInput,
  ): Promise<NextDocumentSequenceResult> {
    const padLength = input.padLength ?? 4;
    const res = await client.query<NextInTxQueryRow>(NEXT_IN_TX_INSERT_DOCUMENT_SEQUENCES_SQL, [
      input.organizationId,
      input.branchId ?? null,
      input.documentType,
      input.periodKey,
      input.prefix,
    ]);

    const raw = res.rows[0]?.last_number;
    const sequenceNumber = Number(raw ?? '1');
    const padded = String(sequenceNumber).padStart(padLength, '0');
    const formattedCode = input.periodKey
      ? `${input.prefix}-${input.periodKey}-${padded}`
      : `${input.prefix}-${padded}`;

    return { sequenceNumber, formattedCode };
  }

  currentYearMonthPeriod(now = new Date()): string {
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    return `${year}${month}`;
  }
}
