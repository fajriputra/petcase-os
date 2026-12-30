// ==================== BILLING PREVIEW QUERIES ====================

const EXISTING_INVOICE_SELECT_COLUMNS = `
  inv.id AS existing_invoice_id,
  inv.invoice_number AS existing_invoice_number,
  inv.status::text AS existing_invoice_status,
  inv.grand_total::text AS existing_invoice_grand_total,
  inv.amount_paid::text AS existing_invoice_amount_paid,
  inv.currency_code AS existing_invoice_currency_code
`;

const PET_PRIMARY_OWNER_LATERAL = (tableAlias: string) => `
  LEFT JOIN LATERAL (
    SELECT po.customer_id, c.full_name AS customer_name
    FROM pet_owners po
    JOIN customers c
      ON c.id = po.customer_id
     AND c.organization_id = po.organization_id
     AND c.deleted_at IS NULL
    WHERE po.organization_id = ${tableAlias}.organization_id
      AND po.pet_id = ${tableAlias}.pet_id
      AND po.valid_until IS NULL
    ORDER BY po.is_primary DESC, po.valid_from ASC
    LIMIT 1
  ) owner ON true
`;

export const PREVIEW_GROOMING_SQL = `
  SELECT
    gb.id,
    gb.customer_id,
    c.full_name AS customer_name,
    p.name AS pet_name,
    s.name AS service_name,
    COALESCE(s.default_price, 0)::numeric(20,4)::text AS service_default_price,
    tr.id AS service_tax_rate_id,
    COALESCE(gb.deposit_paid_amount, 0)::numeric(20,4)::text AS deposit_paid_amount,
    ${EXISTING_INVOICE_SELECT_COLUMNS}
  FROM grooming_bookings gb
  JOIN pets p
    ON p.id = gb.pet_id AND p.organization_id = gb.organization_id
  JOIN customers c
    ON c.id = gb.customer_id AND c.organization_id = gb.organization_id
  JOIN services s
    ON s.id = gb.service_id AND s.organization_id = gb.organization_id
  LEFT JOIN tax_rates tr
    ON tr.id = s.tax_rate_id
   AND tr.organization_id = s.organization_id
   AND tr.is_active = true
   AND tr.effective_from <= CURRENT_DATE
   AND (tr.effective_until IS NULL OR tr.effective_until >= CURRENT_DATE)
  LEFT JOIN invoices inv
    ON inv.id = gb.invoice_id
   AND inv.organization_id = gb.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE gb.id = $1 AND gb.organization_id = $2 AND gb.branch_id = $3
  LIMIT 1
`;

export const PREVIEW_ADMISSION_SQL = `
  SELECT
    a.id,
    p.name AS pet_name,
    owner.customer_id,
    owner.customer_name,
    a.admitted_at,
    a.discharged_at,
    ${EXISTING_INVOICE_SELECT_COLUMNS}
  FROM admissions a
  JOIN pets p
    ON p.id = a.pet_id AND p.organization_id = a.organization_id
  ${PET_PRIMARY_OWNER_LATERAL('a')}
  LEFT JOIN invoices inv
    ON inv.id = a.invoice_id
   AND inv.organization_id = a.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE a.id = $1 AND a.organization_id = $2 AND a.branch_id = $3
  LIMIT 1
`;

export const PREVIEW_ADMISSION_BED_ASSIGNMENTS_SQL = `
  SELECT
    ba.id,
    ba.assigned_at,
    ba.released_at,
    b.code AS bed_code,
    COALESCE(b.daily_rate, 0)::numeric(20,4)::text AS daily_rate,
    r.name AS room_name
  FROM bed_assignments ba
  JOIN beds b
    ON b.id = ba.bed_id AND b.organization_id = ba.organization_id
  JOIN rooms r
    ON r.id = b.room_id AND r.organization_id = b.organization_id
  WHERE ba.organization_id = $1 AND ba.admission_id = $2
  ORDER BY ba.assigned_at ASC
`;

export const PREVIEW_ADMISSION_MEDICATIONS_SQL = `
  SELECT
    ma.id,
    CASE
      WHEN LOWER(TRIM(pv.name)) IN ('standar', 'standard', 'default')
        OR LOWER(TRIM(pv.name)) = LOWER(TRIM(prod.name))
      THEN prod.name
      ELSE prod.name || ' — ' || pv.name
    END AS item_name,
    ma.dose_quantity::text AS dose_quantity,
    ma.dose_unit,
    COALESCE(pv.sell_price, 0)::numeric(20,4)::text AS sell_price,
    tr.id AS tax_rate_id
  FROM medication_administrations ma
  JOIN product_variants pv
    ON pv.id = ma.product_variant_id AND pv.organization_id = ma.organization_id
  JOIN products prod
    ON prod.id = pv.product_id AND prod.organization_id = pv.organization_id
  LEFT JOIN tax_rates tr
    ON tr.id = pv.tax_rate_id
   AND tr.organization_id = pv.organization_id
   AND tr.is_active = true
   AND tr.effective_from <= CURRENT_DATE
   AND (tr.effective_until IS NULL OR tr.effective_until >= CURRENT_DATE)
  WHERE ma.organization_id = $1 AND ma.admission_id = $2
  ORDER BY ma.administered_at ASC
`;

export const PREVIEW_EMERGENCY_SQL = `
  SELECT
    ec.id,
    p.name AS pet_name,
    owner.customer_id,
    owner.customer_name,
    ec.chief_complaint,
    ${EXISTING_INVOICE_SELECT_COLUMNS}
  FROM emergency_cases ec
  JOIN pets p
    ON p.id = ec.pet_id AND p.organization_id = ec.organization_id
  ${PET_PRIMARY_OWNER_LATERAL('ec')}
  LEFT JOIN invoices inv
    ON inv.id = ec.invoice_id
   AND inv.organization_id = ec.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE ec.id = $1 AND ec.organization_id = $2 AND ec.branch_id = $3
  LIMIT 1
`;

export const PREVIEW_ENCOUNTER_SQL = `
  SELECT
    e.id,
    p.name AS pet_name,
    owner.customer_id,
    owner.customer_name,
    CASE
      WHEN ap.id IS NOT NULL
       AND (ap.deposit_invoice_id IS NULL OR dep_inv.status = 'VOIDED'::"InvoiceStatus")
      THEN COALESCE(ap.deposit_paid_amount, 0)
      ELSE 0
    END::numeric(20,4)::text AS deposit_paid_amount,
    ${EXISTING_INVOICE_SELECT_COLUMNS}
  FROM encounters e
  JOIN pets p
    ON p.id = e.pet_id AND p.organization_id = e.organization_id
  LEFT JOIN appointments ap
    ON ap.id = e.appointment_id AND ap.organization_id = e.organization_id
  LEFT JOIN invoices dep_inv
    ON dep_inv.id = ap.deposit_invoice_id AND dep_inv.organization_id = ap.organization_id
  ${PET_PRIMARY_OWNER_LATERAL('e')}
  LEFT JOIN invoices inv
    ON inv.id = e.invoice_id
   AND inv.organization_id = e.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE e.id = $1 AND e.organization_id = $2 AND e.branch_id = $3
  LIMIT 1
`;

export const PREVIEW_ENCOUNTER_PROCEDURES_SQL = `
  SELECT
    pe.id,
    COALESCE(NULLIF(TRIM(pe.name), ''), pc.name, 'Tindakan Klinis') AS procedure_name,
    COALESCE(pc.default_price, 0)::numeric(20,4)::text AS default_price
  FROM procedure_executions pe
  LEFT JOIN procedure_catalog pc
    ON pc.id = pe.procedure_id AND pc.organization_id = pe.organization_id
  WHERE pe.organization_id = $1 AND pe.encounter_id = $2
  ORDER BY COALESCE(pe.performed_at, pe.created_at) ASC
`;

export const PREVIEW_ENCOUNTER_VACCINATIONS_SQL = `
  SELECT
    vr.id,
    vr.vaccine_name,
    COALESCE(pv.sell_price, 0)::numeric(20,4)::text AS sell_price,
    tr.id AS tax_rate_id
  FROM vaccination_records vr
  LEFT JOIN product_variants pv
    ON pv.id = vr.product_variant_id AND pv.organization_id = vr.organization_id
  LEFT JOIN products prod
    ON prod.id = pv.product_id AND prod.organization_id = pv.organization_id
  LEFT JOIN tax_rates tr
    ON tr.id = pv.tax_rate_id
   AND tr.organization_id = pv.organization_id
   AND tr.is_active = true
   AND tr.effective_from <= CURRENT_DATE
   AND (tr.effective_until IS NULL OR tr.effective_until >= CURRENT_DATE)
  WHERE vr.organization_id = $1 AND vr.encounter_id = $2
  ORDER BY vr.administered_at ASC
`;

export const PREVIEW_ENCOUNTER_DISPENSINGS_SQL = `
  SELECT
    di.id,
    CASE
      WHEN LOWER(TRIM(pv.name)) IN ('standar', 'standard', 'default')
        OR LOWER(TRIM(pv.name)) = LOWER(TRIM(prod.name))
      THEN prod.name
      ELSE prod.name || ' — ' || pv.name
    END AS item_name,
    di.quantity::text AS quantity,
    COALESCE(pv.sell_price, 0)::numeric(20,4)::text AS sell_price,
    tr.id AS tax_rate_id
  FROM dispensings d
  JOIN prescriptions rx
    ON rx.id = d.prescription_id AND rx.organization_id = d.organization_id
  JOIN dispensing_items di
    ON di.dispensing_id = d.id AND di.organization_id = d.organization_id
  JOIN product_variants pv
    ON pv.id = di.product_variant_id AND pv.organization_id = di.organization_id
  JOIN products prod
    ON prod.id = pv.product_id AND prod.organization_id = pv.organization_id
  LEFT JOIN tax_rates tr
    ON tr.id = pv.tax_rate_id
   AND tr.organization_id = pv.organization_id
   AND tr.is_active = true
   AND tr.effective_from <= CURRENT_DATE
   AND (tr.effective_until IS NULL OR tr.effective_until >= CURRENT_DATE)
  WHERE rx.organization_id = $1
    AND rx.encounter_id = $2
    AND d.status = 'CONFIRMED'::"DispensingStatus"
  ORDER BY d.confirmed_at ASC NULLS LAST, di.created_at ASC
`;

export const PREVIEW_ENCOUNTER_LAB_ORDERS_SQL = `
  SELECT
    lo.id,
    lo.order_number,
    lo.panel_name
  FROM lab_orders lo
  WHERE lo.organization_id = $1
    AND lo.encounter_id = $2
    AND lo.status <> 'CANCELLED'::"LabOrderStatus"
  ORDER BY lo.created_at ASC
`;

export const PREVIEW_SURGERY_SQL = `
  SELECT
    s.id,
    p.name AS pet_name,
    owner.customer_id,
    owner.customer_name,
    s.procedure_name,
    ${EXISTING_INVOICE_SELECT_COLUMNS}
  FROM surgeries s
  JOIN pets p
    ON p.id = s.pet_id AND p.organization_id = s.organization_id
  ${PET_PRIMARY_OWNER_LATERAL('s')}
  LEFT JOIN invoices inv
    ON inv.id = s.invoice_id
   AND inv.organization_id = s.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE s.id = $1 AND s.organization_id = $2 AND s.branch_id = $3
  LIMIT 1
`;

export const PREVIEW_SURGERY_MATERIALS_SQL = `
  SELECT
    smu.id,
    CASE
      WHEN LOWER(TRIM(pv.name)) IN ('standar', 'standard', 'default')
        OR LOWER(TRIM(pv.name)) = LOWER(TRIM(prod.name))
      THEN prod.name
      ELSE prod.name || ' — ' || pv.name
    END AS item_name,
    smu.quantity::text AS quantity,
    COALESCE(pv.sell_price, 0)::numeric(20,4)::text AS sell_price,
    tr.id AS tax_rate_id
  FROM surgery_material_usages smu
  JOIN product_variants pv
    ON pv.id = smu.product_variant_id AND pv.organization_id = smu.organization_id
  JOIN products prod
    ON prod.id = pv.product_id AND prod.organization_id = pv.organization_id
  LEFT JOIN tax_rates tr
    ON tr.id = pv.tax_rate_id
   AND tr.organization_id = pv.organization_id
   AND tr.is_active = true
   AND tr.effective_from <= CURRENT_DATE
   AND (tr.effective_until IS NULL OR tr.effective_until >= CURRENT_DATE)
  WHERE smu.organization_id = $1 AND smu.surgery_id = $2
  ORDER BY smu.created_at ASC
`;

export const PREVIEW_LAB_ORDER_SQL = `
  SELECT
    lo.id,
    lo.order_number,
    lo.panel_name,
    p.name AS pet_name,
    owner.customer_id,
    owner.customer_name,
    ${EXISTING_INVOICE_SELECT_COLUMNS}
  FROM lab_orders lo
  JOIN pets p
    ON p.id = lo.pet_id AND p.organization_id = lo.organization_id
  ${PET_PRIMARY_OWNER_LATERAL('lo')}
  LEFT JOIN invoices inv
    ON inv.id = lo.invoice_id
   AND inv.organization_id = lo.organization_id
   AND inv.status <> 'VOIDED'::"InvoiceStatus"
  WHERE lo.id = $1 AND lo.organization_id = $2 AND lo.branch_id = $3
  LIMIT 1
`;

// ==================== QUICK-BILL LOCK & LINK QUERIES ====================

export const LOCK_GROOMING_FOR_BILL_SQL = `
  SELECT
    gb.id,
    gb.status::text AS status,
    gb.invoice_id,
    gb.customer_id,
    COALESCE(gb.deposit_paid_amount, 0)::numeric(20,4)::text AS deposit_paid_amount,
    tr.id AS default_tax_rate_id
  FROM grooming_bookings gb
  LEFT JOIN services s
    ON s.id = gb.service_id AND s.organization_id = gb.organization_id
  LEFT JOIN tax_rates tr
    ON tr.id = s.tax_rate_id
   AND tr.organization_id = s.organization_id
   AND tr.is_active = true
   AND tr.effective_from <= CURRENT_DATE
   AND (tr.effective_until IS NULL OR tr.effective_until >= CURRENT_DATE)
  WHERE gb.id = $1 AND gb.organization_id = $2 AND gb.branch_id = $3
  FOR UPDATE OF gb
`;

export const LOCK_ADMISSION_FOR_BILL_SQL = `
  SELECT
    a.id,
    a.status::text AS status,
    a.invoice_id,
    (
      SELECT po.customer_id
      FROM pet_owners po
      JOIN customers c
        ON c.id = po.customer_id AND c.organization_id = po.organization_id AND c.deleted_at IS NULL
      WHERE po.organization_id = a.organization_id AND po.pet_id = a.pet_id AND po.valid_until IS NULL
      ORDER BY po.is_primary DESC, po.valid_from ASC
      LIMIT 1
    ) AS customer_id,
    '0.0000'::text AS deposit_paid_amount
  FROM admissions a
  WHERE a.id = $1 AND a.organization_id = $2 AND a.branch_id = $3
  FOR UPDATE
`;

export const LOCK_EMERGENCY_FOR_BILL_SQL = `
  SELECT
    ec.id,
    ec.status::text AS status,
    ec.invoice_id,
    (
      SELECT po.customer_id
      FROM pet_owners po
      JOIN customers c
        ON c.id = po.customer_id AND c.organization_id = po.organization_id AND c.deleted_at IS NULL
      WHERE po.organization_id = ec.organization_id AND po.pet_id = ec.pet_id AND po.valid_until IS NULL
      ORDER BY po.is_primary DESC, po.valid_from ASC
      LIMIT 1
    ) AS customer_id,
    '0.0000'::text AS deposit_paid_amount
  FROM emergency_cases ec
  WHERE ec.id = $1 AND ec.organization_id = $2 AND ec.branch_id = $3
  FOR UPDATE
`;

export const LOCK_ENCOUNTER_FOR_BILL_SQL = `
  SELECT
    e.id,
    e.status::text AS status,
    e.invoice_id,
    e.appointment_id,
    (
      SELECT po.customer_id
      FROM pet_owners po
      JOIN customers c
        ON c.id = po.customer_id AND c.organization_id = po.organization_id AND c.deleted_at IS NULL
      WHERE po.organization_id = e.organization_id AND po.pet_id = e.pet_id AND po.valid_until IS NULL
      ORDER BY po.is_primary DESC, po.valid_from ASC
      LIMIT 1
    ) AS customer_id,
    COALESCE(
      (
        SELECT CASE
          WHEN ap.deposit_invoice_id IS NULL OR dep_inv.status = 'VOIDED'::"InvoiceStatus"
          THEN ap.deposit_paid_amount
          ELSE 0
        END
        FROM appointments ap
        LEFT JOIN invoices dep_inv
          ON dep_inv.id = ap.deposit_invoice_id
         AND dep_inv.organization_id = ap.organization_id
        WHERE ap.id = e.appointment_id AND ap.organization_id = e.organization_id
        LIMIT 1
      ),
      0
    )::numeric(20,4)::text AS deposit_paid_amount
  FROM encounters e
  WHERE e.id = $1 AND e.organization_id = $2 AND e.branch_id = $3
  FOR UPDATE
`;

export const LOCK_APPOINTMENT_DEPOSIT_FOR_BILL_SQL = `
  SELECT
    id,
    COALESCE(deposit_paid_amount, 0)::numeric(20,4)::text AS deposit_paid_amount,
    deposit_invoice_id
  FROM appointments
  WHERE organization_id = $1 AND id = $2
  FOR UPDATE
`;

export const LINK_APPOINTMENT_DEPOSIT_INVOICE_SQL = `
  UPDATE appointments
  SET deposit_invoice_id = $3, updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
`;

export const LOCK_SURGERY_FOR_BILL_SQL = `
  SELECT
    s.id,
    s.status::text AS status,
    s.invoice_id,
    (
      SELECT po.customer_id
      FROM pet_owners po
      JOIN customers c
        ON c.id = po.customer_id AND c.organization_id = po.organization_id AND c.deleted_at IS NULL
      WHERE po.organization_id = s.organization_id AND po.pet_id = s.pet_id AND po.valid_until IS NULL
      ORDER BY po.is_primary DESC, po.valid_from ASC
      LIMIT 1
    ) AS customer_id,
    '0.0000'::text AS deposit_paid_amount
  FROM surgeries s
  WHERE s.id = $1 AND s.organization_id = $2 AND s.branch_id = $3
  FOR UPDATE
`;

export const LOCK_LAB_ORDER_FOR_BILL_SQL = `
  SELECT
    lo.id,
    lo.status::text AS status,
    lo.invoice_id,
    (
      SELECT po.customer_id
      FROM pet_owners po
      JOIN customers c
        ON c.id = po.customer_id AND c.organization_id = po.organization_id AND c.deleted_at IS NULL
      WHERE po.organization_id = lo.organization_id AND po.pet_id = lo.pet_id AND po.valid_until IS NULL
      ORDER BY po.is_primary DESC, po.valid_from ASC
      LIMIT 1
    ) AS customer_id,
    '0.0000'::text AS deposit_paid_amount
  FROM lab_orders lo
  WHERE lo.id = $1 AND lo.organization_id = $2 AND lo.branch_id = $3
  FOR UPDATE
`;

export const CHECK_LINKED_INVOICE_STATUS_SQL = `
  SELECT id, status::text AS status
  FROM invoices
  WHERE id = $1 AND organization_id = $2
  LIMIT 1
`;

export const VERIFY_CUSTOMER_IN_ORG_SQL = `
  SELECT id, is_active
  FROM customers
  WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
  LIMIT 1
`;

export const FIND_BRANCH_OR_ORG_CURRENCY_CODE_SQL = `
  SELECT COALESCE(NULLIF(TRIM(b.currency_code), ''), NULLIF(TRIM(o.currency_code), ''), 'IDR') AS currency_code
  FROM branches b
  JOIN organizations o ON o.id = b.organization_id
  WHERE b.id = $1::uuid AND o.id = $2::uuid AND b.deleted_at IS NULL AND o.deleted_at IS NULL
  LIMIT 1
`;

export const FIND_ORG_CURRENCY_CODE_SQL = `
  SELECT COALESCE(NULLIF(TRIM(currency_code), ''), 'IDR') AS currency_code
  FROM organizations
  WHERE id = $1 AND deleted_at IS NULL
  LIMIT 1
`;

export const FIND_TAX_RATE_BY_ID_SQL = `
  SELECT
    id,
    rate_percent::text AS rate_percent,
    is_inclusive,
    is_active,
    (effective_from <= CURRENT_DATE AND (effective_until IS NULL OR effective_until >= CURRENT_DATE)) AS is_effective
  FROM tax_rates
  WHERE id = $1::uuid AND organization_id = $2::uuid
  LIMIT 1
`;

export const FIND_ACTIVE_CLAIM_INVOICE_ID_SQL = `
  SELECT invoice_id
  FROM invoice_lines
  WHERE organization_id = $1::uuid
    AND source_type = $2
    AND source_id = $3::uuid
    AND is_active_claim = true
  LIMIT 1
`;

export const INSERT_QUICK_BILL_INVOICE_SQL = `
  INSERT INTO invoices (
    id, organization_id, branch_id, customer_id, invoice_number, currency_code,
    exchange_rate, subtotal, tax_total, discount_total, grand_total,
    amount_paid, amount_credited, status, issued_at, issued_by_user_id,
    version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    1, $6::numeric(20,4), $7::numeric(20,4), $8::numeric(20,4), $9::numeric(20,4),
    $10::numeric(20,4), 0, $11::"InvoiceStatus", NOW(), $12,
    1, NOW(), NOW()
  )
  RETURNING id
`;

export const INSERT_QUICK_BILL_INVOICE_LINE_SQL = `
  INSERT INTO invoice_lines (
    id, organization_id, invoice_id, description, quantity, unit_price,
    discount_amount, tax_rate_id, tax_amount, line_total, source_type, source_id,
    is_active_claim, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::numeric(20,6), $5::numeric(20,4),
    $6::numeric(20,4), $7::uuid, $8::numeric(20,4), $9::numeric(20,4), $10, $11,
    $12, NOW()
  )
`;

export const INSERT_QUICK_BILL_PAYMENT_SQL = `
  INSERT INTO payments (
    id, organization_id, branch_id, cash_session_id, payment_method, qris_mode,
    provider, provider_ref, currency_code, exchange_rate, amount, status,
    received_by_user_id, succeeded_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3::uuid, $4::"PaymentMethod", $5::"QrisMode",
    $6, $7, $8, 1, $9::numeric(20,4), 'SUCCEEDED'::"PaymentStatus",
    $10::uuid, NOW(), NOW(), NOW()
  )
  RETURNING id
`;

export const INSERT_QUICK_BILL_PAYMENT_ALLOCATION_SQL = `
  INSERT INTO payment_allocations (
    id, organization_id, payment_id, invoice_id, amount, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::numeric(20,4), NOW()
  )
`;

export const INSERT_QUICK_BILL_CASH_MOVEMENT_SQL = `
  INSERT INTO cash_movements (
    id, organization_id, cash_session_id, movement_type, amount_delta,
    reference_type, reference_id, notes, actor_user_id, occurred_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, 'SALE_PAYMENT'::"CashMovementType", $3::numeric(20,4),
    'PAYMENT', $4::uuid, $5, $6::uuid, NOW()
  )
`;

export const LINK_GROOMING_INVOICE_SQL = `
  UPDATE grooming_bookings
  SET invoice_id = $3, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const LINK_ADMISSION_INVOICE_SQL = `
  UPDATE admissions
  SET invoice_id = $3, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const LINK_EMERGENCY_INVOICE_SQL = `
  UPDATE emergency_cases
  SET invoice_id = $3, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const LINK_ENCOUNTER_INVOICE_SQL = `
  UPDATE encounters
  SET invoice_id = $3, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const LINK_SURGERY_INVOICE_SQL = `
  UPDATE surgeries
  SET invoice_id = $3, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const LINK_LAB_ORDER_INVOICE_SQL = `
  UPDATE lab_orders
  SET invoice_id = $3, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

// ==================== STOREFRONT AUTO-INVOICING QUERIES ====================

export const LOCK_STOREFRONT_ORDER_FOR_INVOICE_SQL = `
  SELECT
    so.id,
    so.branch_id,
    so.order_number,
    so.status::text AS status,
    so.customer_name,
    so.customer_phone,
    so.customer_email,
    so.courier_provider,
    COALESCE(so.shipping_fee, 0)::numeric(20,4)::text AS shipping_fee,
    COALESCE(so.subtotal_amount, 0)::numeric(20,4)::text AS subtotal_amount,
    so.voucher_id,
    so.voucher_code,
    COALESCE(so.discount_amount, 0)::numeric(20,4)::text AS discount_amount,
    COALESCE(so.total_amount, 0)::numeric(20,4)::text AS total_amount,
    so.invoice_id
  FROM storefront_orders so
  WHERE so.id = $1 AND so.organization_id = $2
  FOR UPDATE
`;

export const SELECT_STOREFRONT_ORDER_ITEMS_FOR_INVOICE_SQL = `
  SELECT
    id,
    product_name,
    sku,
    quantity::text AS quantity,
    unit_price::text AS unit_price,
    line_total::text AS line_total
  FROM storefront_order_items
  WHERE organization_id = $1 AND order_id = $2
  ORDER BY created_at ASC
`;

export const FIND_CUSTOMER_BY_STOREFRONT_CONTACT_SQL = `
  SELECT id
  FROM customers
  WHERE organization_id = $1
    AND deleted_at IS NULL
    AND (
      (phone IS NOT NULL AND TRIM(phone) <> '' AND TRIM(phone) = TRIM($2))
      OR ($3::text IS NOT NULL AND email IS NOT NULL AND LOWER(TRIM(email)) = LOWER(TRIM($3)))
    )
  ORDER BY created_at ASC
  LIMIT 1
`;

export const LINK_STOREFRONT_ORDER_INVOICE_SQL = `
  UPDATE storefront_orders
  SET invoice_id = $3, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;
