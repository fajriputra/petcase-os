export const NEXT_IN_TX_INSERT_DOCUMENT_SEQUENCES_SQL = `INSERT INTO document_sequences (
         id, organization_id, branch_id, document_type, period_key,
         prefix, last_number, created_at, updated_at
       )
       VALUES (
         gen_random_uuid(), $1, $2, $3, $4,
         $5, 1, NOW(), NOW()
       )
       ON CONFLICT ON CONSTRAINT uq_document_sequences_nullsafe
       DO UPDATE SET
         last_number = document_sequences.last_number + 1,
         updated_at = NOW()
       RETURNING last_number::text`;
