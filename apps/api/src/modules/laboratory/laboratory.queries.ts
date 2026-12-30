export const COUNT_LAB_ORDERS_SQL = `
  SELECT COUNT(*)::int AS total
  FROM lab_orders lo
  JOIN pets p ON p.id = lo.pet_id AND p.organization_id = lo.organization_id
  WHERE lo.organization_id = $1 AND lo.branch_id = $2
    AND ($3::text IS NULL OR lo.status::text = $3)
    AND (
      $4::text IS NULL
      OR lo.order_number ILIKE $4
      OR p.name ILIKE $4
      OR lo.panel_name ILIKE $4
    )
`;

export const LIST_LAB_ORDERS_SQL = `
  SELECT lo.*, p.name AS pet_name,
         inv.id AS active_invoice_id,
         inv.invoice_number,
         inv.status::text AS invoice_status
  FROM lab_orders lo
  JOIN pets p ON p.id = lo.pet_id AND p.organization_id = lo.organization_id
  LEFT JOIN invoices inv
    ON inv.id = lo.invoice_id
   AND inv.organization_id = lo.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE lo.organization_id = $1 AND lo.branch_id = $2
    AND ($3::text IS NULL OR lo.status::text = $3)
    AND (
      $4::text IS NULL
      OR lo.order_number ILIKE $4
      OR p.name ILIKE $4
      OR lo.panel_name ILIKE $4
    )
  ORDER BY lo.created_at DESC
  LIMIT $5 OFFSET $6
`;

export const SELECT_LAB_ORDER_BY_ID_SQL = `
  SELECT lo.*, p.name AS pet_name,
         inv.id AS active_invoice_id,
         inv.invoice_number,
         inv.status::text AS invoice_status
  FROM lab_orders lo
  JOIN pets p ON p.id = lo.pet_id AND p.organization_id = lo.organization_id
  LEFT JOIN invoices inv
    ON inv.id = lo.invoice_id
   AND inv.organization_id = lo.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE lo.organization_id = $1 AND lo.id = $2
  LIMIT 1
`;

export const SELECT_LAB_ORDER_BY_ID_FOR_UPDATE_SQL = `
  SELECT lo.*, p.name AS pet_name,
         inv.id AS active_invoice_id,
         inv.invoice_number,
         inv.status::text AS invoice_status
  FROM lab_orders lo
  JOIN pets p ON p.id = lo.pet_id AND p.organization_id = lo.organization_id
  LEFT JOIN invoices inv
    ON inv.id = lo.invoice_id
   AND inv.organization_id = lo.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE lo.organization_id = $1 AND lo.id = $2
  LIMIT 1
  FOR UPDATE OF lo
`;

export const INSERT_LAB_ORDER_SQL = `
  INSERT INTO lab_orders (
    id, organization_id, branch_id, order_number, pet_id, encounter_id,
    ordered_by_user_id, panel_name, priority, status, clinical_notes,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6, $7, $8::"LabOrderPriority", 'ORDERED', $9,
    NOW(), NOW()
  )
  RETURNING *
`;

export const SELECT_LAB_SAMPLES_SQL = `
  SELECT id, lab_order_id, sample_code, sample_type, status::text AS status, notes, collected_at
  FROM lab_samples
  WHERE organization_id = $1 AND lab_order_id = $2
  ORDER BY collected_at ASC
`;

export const SELECT_LAB_RESULTS_SQL = `
  SELECT id, lab_order_id, parameter_code, parameter_name, result_value, unit,
         reference_range, flag::text AS flag, notes, recorded_at
  FROM lab_results
  WHERE organization_id = $1 AND lab_order_id = $2
  ORDER BY recorded_at ASC
`;

export const INSERT_LAB_SAMPLE_SQL = `
  INSERT INTO lab_samples (
    id, organization_id, lab_order_id, sample_code, sample_type, status, notes, collected_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::"LabSampleStatus", $6, NOW())
  RETURNING id, lab_order_id, sample_code, sample_type, status::text AS status, notes, collected_at
`;

export const INSERT_LAB_RESULT_SQL = `
  INSERT INTO lab_results (
    id, organization_id, lab_order_id, parameter_code, parameter_name,
    result_value, unit, reference_range, flag, notes, recorded_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8::"LabResultFlag", $9, NOW())
  RETURNING id, lab_order_id, parameter_code, parameter_name, result_value, unit,
            reference_range, flag::text AS flag, notes, recorded_at
`;

export const CREATE_ORDER_SELECT_PETS_SQL = `SELECT id, name FROM pets WHERE organization_id = $1 AND id = $2 AND deleted_at IS NULL LIMIT 1`;

export const VALIDATE_ENCOUNTER_FOR_PET_IN_BRANCH_SQL = `
  SELECT id
  FROM encounters
  WHERE id = $1
    AND organization_id = $2
    AND branch_id = $3
    AND pet_id = $4
  LIMIT 1
`;

export const ADD_SAMPLE_UPDATE_LAB_ORDERS_SQL = `UPDATE lab_orders SET status = 'SAMPLE_COLLECTED', updated_at = NOW() WHERE organization_id = $1 AND id = $2 AND status NOT IN ('VERIFIED'::"LabOrderStatus", 'CANCELLED'::"LabOrderStatus")`;

export const ADD_RESULT_UPDATE_LAB_ORDERS_SQL = `UPDATE lab_orders SET status = 'RESULT_READY', updated_at = NOW() WHERE organization_id = $1 AND id = $2 AND status NOT IN ('VERIFIED'::"LabOrderStatus", 'CANCELLED'::"LabOrderStatus")`;

export const VERIFY_ORDER_SELECT_LAB_RESULTS_SQL = `SELECT count(*)::text AS count FROM lab_results WHERE organization_id = $1 AND lab_order_id = $2`;

export const VERIFY_ORDER_UPDATE_LAB_ORDERS_SQL = `UPDATE lab_orders
         SET status = 'VERIFIED',
             verified_at = NOW(),
             verified_by_user_id = $3,
             updated_at = NOW()
         WHERE organization_id = $1 AND id = $2
         RETURNING *`;

export function buildUpdateLabOrderSql(setClause: string): string {
  return `UPDATE lab_orders
         SET ${setClause}
         WHERE organization_id = $1 AND id = $2
         RETURNING *`;
}

export const CHECK_LAB_ORDER_DEVICE_MESSAGES_SQL = `
  SELECT EXISTS (
    SELECT 1
    FROM lab_device_messages
    WHERE organization_id = $1 AND lab_order_id = $2
  ) AS has_messages
`;

export const DELETE_LAB_RESULTS_BY_ORDER_SQL = `
  DELETE FROM lab_results
  WHERE organization_id = $1 AND lab_order_id = $2
`;

export const DELETE_LAB_SAMPLES_BY_ORDER_SQL = `
  DELETE FROM lab_samples
  WHERE organization_id = $1 AND lab_order_id = $2
`;

export const DELETE_LAB_ORDER_SQL = `
  DELETE FROM lab_orders
  WHERE organization_id = $1 AND id = $2
`;
