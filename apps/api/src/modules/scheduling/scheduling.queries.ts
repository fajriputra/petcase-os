export const CREATE_APPOINTMENT_SELECT_PETS_SQL = `SELECT id FROM pets WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`;

export const SELECT_BRANCH_TIMEZONE_SQL = `
  SELECT COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone
  FROM organizations o
  LEFT JOIN branches b
    ON b.organization_id = o.id
   AND b.id = $2
   AND b.deleted_at IS NULL
  WHERE o.id = $1
  LIMIT 1
`;

export const CREATE_APPOINTMENT_SELECT_SERVICES_SQL = `
  SELECT id, duration_minutes, default_price::text
  FROM services
  WHERE organization_id = $1 AND id = ANY($2::uuid[]) AND is_active = true AND deleted_at IS NULL
`;

export const CREATE_APPOINTMENT_SELECT_RESOURCES_SQL = `
  SELECT id, branch_id, is_active
  FROM resources
  WHERE organization_id = $1 AND id = ANY($2::uuid[]) AND deleted_at IS NULL
  ORDER BY id ASC
  FOR UPDATE
`;

export const CREATE_APPOINTMENT_INSERT_APPOINTMENTS_SQL = `
  INSERT INTO appointments (
    id, organization_id, branch_id, pet_id, status, starts_at, ends_at,
    reason, notes, deposit_status, version, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, 'PENDING', $4::timestamptz, $5::timestamptz,
    $6, $7, $8::"DepositStatus", 1, NOW(), NOW()
  )
  RETURNING id
`;

export const CREATE_APPOINTMENT_INSERT_APPOINTMENT_SERVICES_SQL = `
  INSERT INTO appointment_services (
    id, organization_id, appointment_id, service_id, duration_minutes, quoted_price, created_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::numeric(20,4), NOW())
`;

export const CREATE_APPOINTMENT_INSERT_APPOINTMENT_RESOURCES_SQL = `
  INSERT INTO appointment_resources (
    id, organization_id, appointment_id, resource_id, starts_at, ends_at,
    is_active, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::timestamptz, $5::timestamptz,
    true, NOW(), NOW()
  )
`;

export const CHECK_IN_APPOINTMENT_UPDATE_APPOINTMENTS_SQL = `
  UPDATE appointments
  SET status = 'CHECKED_IN', checked_in_at = NOW(), version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const RESCHEDULE_APPOINTMENT_SELECT_APPOINTMENT_RESOURCES_SQL = `
  SELECT resource_id FROM appointment_resources
  WHERE organization_id = $1 AND appointment_id = $2 AND is_active = true
`;

export const RESCHEDULE_APPOINTMENT_UPDATE_APPOINTMENT_RESOURCES_SQL = `
  UPDATE appointment_resources
  SET is_active = false, updated_at = NOW()
  WHERE organization_id = $1 AND appointment_id = $2 AND is_active = true
`;

export const RESCHEDULE_APPOINTMENT_UPDATE_APPOINTMENTS_SQL = `
  UPDATE appointments
  SET starts_at = $3::timestamptz, ends_at = $4::timestamptz,
      version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const CANCEL_APPOINTMENT_UPDATE_APPOINTMENTS_SQL = `
  UPDATE appointments
  SET status = 'CANCELLED', cancelled_at = NOW(), cancelled_by_user_id = $3,
      cancel_reason = $4, version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const MARK_NO_SHOW_UPDATE_APPOINTMENTS_SQL = `
  UPDATE appointments
  SET status = 'NO_SHOW', version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const TRANSITION_QUEUE_TICKET_SELECT_QUEUE_TICKETS_SQL = `
  SELECT id, branch_id, status
  FROM queue_tickets
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const TRANSITION_QUEUE_TICKET_SELECT_QUEUE_TICKETS_2_SQL = `
  SELECT q.id, q.organization_id, q.branch_id, q.pet_id, p.name AS pet_name,
         c.id AS customer_id, c.full_name AS owner_name, c.phone AS owner_phone,
         q.appointment_id, q.queue_date, q.ticket_number,
         q.service_type, q.priority, q.status, q.called_at, q.completed_at, q.created_at
  FROM queue_tickets q
  JOIN pets p ON p.id = q.pet_id AND p.organization_id = q.organization_id
  LEFT JOIN pet_owners po
    ON po.organization_id = p.organization_id AND po.pet_id = p.id
   AND po.is_primary = true AND po.valid_until IS NULL
  LEFT JOIN customers c ON c.id = po.customer_id AND c.organization_id = p.organization_id
  WHERE q.id = $1 AND q.organization_id = $2
`;

export const TRANSITION_SIMPLE_UPDATE_APPOINTMENTS_SQL = `
  UPDATE appointments
  SET status = $3::"AppointmentStatus", version = version + 1, updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export const LOCK_APPOINTMENT_FOR_BRANCH_IN_TX_SELECT_APPOINTMENTS_SQL = `
  SELECT id, branch_id, pet_id, status, deposit_status::text AS deposit_status, starts_at, ends_at, version
  FROM appointments
  WHERE id = $1 AND organization_id = $2
  FOR UPDATE
`;

export const RECORD_BOOKING_CHANGE_IN_TX_INSERT_BOOKING_CHANGES_SQL = `
  INSERT INTO booking_changes (
    id, organization_id, appointment_id, change_type,
    previous_starts_at, previous_ends_at, new_starts_at, new_ends_at,
    reason, changed_by_user_id, changed_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3,
    $4::timestamptz, $5::timestamptz, $6::timestamptz, $7::timestamptz,
    $8, $9, NOW()
  )
`;

export const INSERT_QUEUE_TICKET_IN_TX_INSERT_QUEUE_TICKETS_SQL = `
  INSERT INTO queue_tickets (
    id, organization_id, branch_id, pet_id, appointment_id, queue_date,
    ticket_number, service_type, priority, status, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5::date,
    $6, $7, $8, 'WAITING', NOW(), NOW()
  )
  RETURNING id, queue_date, ticket_number, service_type, priority, status,
            called_at, completed_at, created_at
`;

export const INSERT_QUEUE_TICKET_IN_TX_SELECT_PETS_SQL = `
  SELECT p.name AS pet_name, c.full_name AS owner_name
  FROM pets p
  LEFT JOIN pet_owners po
    ON po.organization_id = p.organization_id AND po.pet_id = p.id
   AND po.is_primary = true AND po.valid_until IS NULL
  LEFT JOIN customers c ON c.id = po.customer_id AND c.organization_id = p.organization_id
  WHERE p.id = $1 AND p.organization_id = $2 LIMIT 1
`;

export const LOAD_APPOINTMENT_IN_TX_SELECT_APPOINTMENTS_SQL = `
  SELECT a.id, a.organization_id, a.branch_id, a.pet_id, p.name AS pet_name,
         s.name AS species_name, c.full_name AS owner_name, c.phone AS owner_phone,
         a.status, a.starts_at, a.ends_at, a.reason, a.notes, a.deposit_status,
         a.deposit_invoice_id, a.checked_in_at, a.cancelled_at, a.cancel_reason,
         a.version, a.created_at, a.updated_at
  FROM appointments a
  JOIN pets p ON p.id = a.pet_id AND p.organization_id = a.organization_id
  JOIN species s ON s.id = p.species_id
  LEFT JOIN pet_owners po
    ON po.organization_id = p.organization_id AND po.pet_id = p.id
   AND po.is_primary = true AND po.valid_until IS NULL
  LEFT JOIN customers c ON c.id = po.customer_id AND c.organization_id = p.organization_id
  WHERE a.id = $1 AND a.organization_id = $2
  LIMIT 1
`;

export const LOAD_APPOINTMENT_IN_TX_SELECT_APPOINTMENT_SERVICES_SQL = `
  SELECT aps.id, aps.service_id, sv.code AS service_code, sv.name AS service_name,
         aps.duration_minutes, aps.quoted_price::text
  FROM appointment_services aps
  JOIN services sv ON sv.id = aps.service_id AND sv.organization_id = aps.organization_id
  WHERE aps.organization_id = $1 AND aps.appointment_id = $2
`;

export const LOAD_APPOINTMENT_IN_TX_SELECT_APPOINTMENT_RESOURCES_SQL = `
  SELECT ar.id, ar.resource_id, r.code AS resource_code, r.name AS resource_name,
         r.type AS resource_type, ar.starts_at, ar.ends_at, ar.is_active
  FROM appointment_resources ar
  JOIN resources r ON r.id = ar.resource_id AND r.organization_id = ar.organization_id
  WHERE ar.organization_id = $1 AND ar.appointment_id = $2
  ORDER BY ar.is_active DESC, ar.created_at DESC
`;

export const LOAD_APPOINTMENT_IN_TX_SELECT_BOOKING_CHANGES_SQL = `
  SELECT bc.id, bc.change_type, bc.previous_starts_at, bc.previous_ends_at,
         bc.new_starts_at, bc.new_ends_at, bc.reason,
         bc.changed_by_user_id, u.full_name AS changed_by_name, bc.changed_at
  FROM booking_changes bc
  LEFT JOIN users u ON u.id = bc.changed_by_user_id
  WHERE bc.organization_id = $1 AND bc.appointment_id = $2
  ORDER BY bc.changed_at DESC
`;

export const LOAD_APPOINTMENT_IN_TX_SELECT_QUEUE_TICKETS_SQL = `
  SELECT id, queue_date, ticket_number, service_type, priority, status,
         called_at, completed_at, created_at
  FROM queue_tickets
  WHERE organization_id = $1 AND appointment_id = $2
  ORDER BY created_at DESC LIMIT 1
`;

export function buildCountAppointmentsSql(whereClause: string): string {
  return `SELECT COUNT(*)::int AS total
         FROM appointments a
         JOIN pets p ON p.id = a.pet_id AND p.organization_id = a.organization_id
         LEFT JOIN pet_owners po
           ON po.organization_id = p.organization_id AND po.pet_id = p.id
          AND po.is_primary = true AND po.valid_until IS NULL
         LEFT JOIN customers c ON c.id = po.customer_id AND c.organization_id = p.organization_id
         WHERE ${whereClause}`;
}

export function buildListAppointmentsSELECTAppointmentsSql(
  whereClause: string,
  limitClause = 'LIMIT 200',
): string {
  return `SELECT a.id
         FROM appointments a
         JOIN pets p ON p.id = a.pet_id AND p.organization_id = a.organization_id
         LEFT JOIN pet_owners po
           ON po.organization_id = p.organization_id AND po.pet_id = p.id
          AND po.is_primary = true AND po.valid_until IS NULL
         LEFT JOIN customers c ON c.id = po.customer_id AND c.organization_id = p.organization_id
         WHERE ${whereClause}
         ORDER BY a.starts_at ASC
         ${limitClause}`;
}

export function buildListQueuesSELECTQueueTicketsSql(whereClause: string): string {
  return `SELECT q.id, q.organization_id, q.branch_id, q.pet_id, p.name AS pet_name,
                c.id AS customer_id, c.full_name AS owner_name, c.phone AS owner_phone,
                q.appointment_id, q.queue_date, q.ticket_number,
                q.service_type, q.priority, q.status, q.called_at, q.completed_at, q.created_at
         FROM queue_tickets q
         JOIN pets p ON p.id = q.pet_id AND p.organization_id = q.organization_id
         LEFT JOIN pet_owners po
           ON po.organization_id = p.organization_id AND po.pet_id = p.id
          AND po.is_primary = true AND po.valid_until IS NULL
         LEFT JOIN customers c ON c.id = po.customer_id AND c.organization_id = p.organization_id
         WHERE ${whereClause}
         ORDER BY q.priority DESC, q.created_at ASC`;
}

export const RECALL_QUEUE_TICKET_UPDATE_SQL = `
  UPDATE queue_tickets
  SET status = 'CALLED'::"QueueStatus", called_at = NOW(), updated_at = NOW()
  WHERE id = $1 AND organization_id = $2
`;

export function buildUpdateQueueTicketSql(setClause: string): string {
  return `UPDATE queue_tickets
         SET ${setClause}, updated_at = NOW()
         WHERE id = $1 AND organization_id = $2`;
}

export function buildTransitionQueueTicketUPDATEQueueTicketsSql(extraSetClause: string): string {
  return `UPDATE queue_tickets
         SET status = $3::"QueueStatus"${extraSetClause}, updated_at = NOW()
         WHERE id = $1 AND organization_id = $2`;
}
