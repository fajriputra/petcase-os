export const FIND_CALENDAR_CONNECTION_BY_USER_SQL = `
  SELECT id, user_id, feed_token, google_connected, google_email,
         google_calendar_id, google_access_token_encrypted,
         google_refresh_token_encrypted, google_token_expires_at,
         google_scopes, sync_enabled, last_synced_at, last_sync_error,
         created_at, updated_at
  FROM user_calendar_connections
  WHERE user_id = $1
  LIMIT 1
`;

export const INSERT_CALENDAR_CONNECTION_SQL = `
  INSERT INTO user_calendar_connections (id, user_id, feed_token, created_at, updated_at)
  VALUES (gen_random_uuid(), $1, $2, NOW(), NOW())
  ON CONFLICT (user_id) DO NOTHING
  RETURNING id, user_id, feed_token, google_connected, google_email,
            google_calendar_id, google_access_token_encrypted,
            google_refresh_token_encrypted, google_token_expires_at,
            google_scopes, sync_enabled, last_synced_at, last_sync_error,
            created_at, updated_at
`;

export const ROTATE_CALENDAR_FEED_TOKEN_SQL = `
  UPDATE user_calendar_connections
  SET feed_token = $2, updated_at = NOW()
  WHERE user_id = $1
  RETURNING id, user_id, feed_token, google_connected, google_email,
            google_calendar_id, google_access_token_encrypted,
            google_refresh_token_encrypted, google_token_expires_at,
            google_scopes, sync_enabled, last_synced_at, last_sync_error,
            created_at, updated_at
`;

export const FIND_USER_BY_FEED_TOKEN_SQL = `
  SELECT u.id AS user_id, u.email, u.full_name, u.phone, u.principal_type,
         u.email_verified_at, u.phone_verified_at
  FROM user_calendar_connections ucc
  JOIN users u ON u.id = ucc.user_id
  WHERE ucc.feed_token = $1
    AND u.is_active = true
  LIMIT 1
`;

export const SAVE_GOOGLE_CALENDAR_TOKENS_SQL = `
  UPDATE user_calendar_connections
  SET google_connected = true,
      google_email = $2,
      google_calendar_id = COALESCE(NULLIF($3, ''), 'primary'),
      google_access_token_encrypted = $4,
      google_refresh_token_encrypted = COALESCE($5, google_refresh_token_encrypted),
      google_token_expires_at = $6,
      google_scopes = $7,
      sync_enabled = true,
      last_sync_error = NULL,
      updated_at = NOW()
  WHERE user_id = $1
  RETURNING id, user_id, feed_token, google_connected, google_email,
            google_calendar_id, google_access_token_encrypted,
            google_refresh_token_encrypted, google_token_expires_at,
            google_scopes, sync_enabled, last_synced_at, last_sync_error,
            created_at, updated_at
`;

export const UPDATE_GOOGLE_ACCESS_TOKEN_SQL = `
  UPDATE user_calendar_connections
  SET google_access_token_encrypted = $2,
      google_token_expires_at = $3,
      last_sync_error = NULL,
      updated_at = NOW()
  WHERE user_id = $1
`;

export const UPDATE_GOOGLE_SYNC_SETTINGS_SQL = `
  UPDATE user_calendar_connections
  SET sync_enabled = $2,
      google_calendar_id = COALESCE(NULLIF($3, ''), google_calendar_id),
      updated_at = NOW()
  WHERE user_id = $1
  RETURNING id, user_id, feed_token, google_connected, google_email,
            google_calendar_id, google_access_token_encrypted,
            google_refresh_token_encrypted, google_token_expires_at,
            google_scopes, sync_enabled, last_synced_at, last_sync_error,
            created_at, updated_at
`;

export const UPDATE_GOOGLE_SYNC_RESULT_SQL = `
  UPDATE user_calendar_connections
  SET last_synced_at = CASE WHEN $2::text IS NULL THEN NOW() ELSE last_synced_at END,
      last_sync_error = $2,
      updated_at = NOW()
  WHERE user_id = $1
`;

export const DISCONNECT_GOOGLE_CALENDAR_SQL = `
  UPDATE user_calendar_connections
  SET google_connected = false,
      google_email = NULL,
      google_calendar_id = 'primary',
      google_access_token_encrypted = NULL,
      google_refresh_token_encrypted = NULL,
      google_token_expires_at = NULL,
      google_scopes = NULL,
      last_sync_error = NULL,
      updated_at = NOW()
  WHERE user_id = $1
`;

export const DELETE_USER_CALENDAR_EVENT_LINKS_SQL = `
  DELETE FROM calendar_event_links WHERE user_id = $1
`;

export const FIND_CALENDAR_EVENT_LINK_SQL = `
  SELECT id, user_id, organization_id, entity_type, entity_id,
         google_calendar_id, google_event_id, event_sequence, last_synced_at
  FROM calendar_event_links
  WHERE user_id = $1 AND entity_type = $2 AND entity_id = $3
  LIMIT 1
`;

export const UPSERT_CALENDAR_EVENT_LINK_SQL = `
  INSERT INTO calendar_event_links (
    id, user_id, organization_id, entity_type, entity_id,
    google_calendar_id, google_event_id, event_sequence,
    last_synced_at, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, NOW(), NOW(), NOW())
  ON CONFLICT (user_id, entity_type, entity_id)
  DO UPDATE SET
    google_calendar_id = EXCLUDED.google_calendar_id,
    google_event_id = EXCLUDED.google_event_id,
    event_sequence = EXCLUDED.event_sequence,
    last_synced_at = NOW(),
    updated_at = NOW()
`;

export const DELETE_CALENDAR_EVENT_LINK_SQL = `
  DELETE FROM calendar_event_links
  WHERE user_id = $1 AND entity_type = $2 AND entity_id = $3
`;

export const FIND_GOOGLE_CONNECTED_USERS_SQL = `
  SELECT user_id
  FROM user_calendar_connections
  WHERE user_id = ANY($1::uuid[])
    AND google_connected = true
    AND sync_enabled = true
`;

// --- Feed Aggregation Queries (Portal Pemilik Anabul & Dokter/Staf) ---

export const FEED_PORTAL_LINKED_CUSTOMERS_SQL = `
  SELECT c.id AS customer_id, c.organization_id, o.name AS organization_name, o.timezone
  FROM customers c
  JOIN organizations o ON o.id = c.organization_id
  WHERE c.deleted_at IS NULL AND o.deleted_at IS NULL
`;

export const FEED_PORTAL_PUBLIC_BOOKINGS_SQL = `
  SELECT pbr.id, pbr.booking_code, pbr.service_name_snapshot, pbr.pet_name,
         pbr.requested_start_at, pbr.status::text AS status, o.name AS organization_name
  FROM public_booking_requests pbr
  JOIN organizations o ON o.id = pbr.organization_id
  WHERE pbr.status IN ('PENDING'::"PublicBookingStatus", 'CONFIRMED'::"PublicBookingStatus")
    AND pbr.converted_appointment_id IS NULL
    AND pbr.requested_start_at >= NOW() - INTERVAL '30 days'
    AND pbr.requested_start_at <= NOW() + INTERVAL '365 days'
  ORDER BY pbr.requested_start_at ASC
  LIMIT 100
`;

export const FEED_STAFF_ACTIVE_MEMBERSHIPS_SQL = `
  SELECT DISTINCT m.organization_id, o.timezone
  FROM memberships m
  JOIN organizations o ON o.id = m.organization_id AND o.deleted_at IS NULL
  WHERE m.user_id = $1
    AND m.status = 'ACTIVE'::"MembershipStatus"
`;

export const FEED_PORTAL_APPOINTMENTS_SQL = `
  SELECT DISTINCT a.id, a.starts_at, a.ends_at, a.status::text AS status,
         a.reason, a.version, p.name AS pet_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         o.name AS organization_name,
         (
           SELECT STRING_AGG(s.name, ', ' ORDER BY s.name)
           FROM appointment_services aps
           JOIN services s ON s.id = aps.service_id AND s.organization_id = aps.organization_id
           WHERE aps.organization_id = a.organization_id AND aps.appointment_id = a.id
         ) AS service_names
  FROM appointments a
  JOIN pets p ON p.id = a.pet_id AND p.organization_id = a.organization_id AND p.deleted_at IS NULL
  JOIN pet_owners po ON po.pet_id = p.id AND po.organization_id = a.organization_id AND po.valid_until IS NULL
  JOIN branches b ON b.id = a.branch_id AND b.organization_id = a.organization_id
  JOIN organizations o ON o.id = a.organization_id
  WHERE a.organization_id = $1
    AND po.customer_id = ANY($2::uuid[])
    AND a.status NOT IN ('CANCELLED'::"AppointmentStatus", 'NO_SHOW'::"AppointmentStatus")
    AND a.ends_at >= NOW() - INTERVAL '30 days'
    AND a.starts_at <= NOW() + INTERVAL '365 days'
  ORDER BY a.starts_at ASC
  LIMIT 150
`;

export const FEED_STAFF_APPOINTMENTS_SQL = `
  SELECT DISTINCT a.id, a.starts_at, a.ends_at, a.status::text AS status,
         a.reason, a.version, p.name AS pet_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         o.name AS organization_name,
         (
           SELECT STRING_AGG(s.name, ', ' ORDER BY s.name)
           FROM appointment_services aps
           JOIN services s ON s.id = aps.service_id AND s.organization_id = aps.organization_id
           WHERE aps.organization_id = a.organization_id AND aps.appointment_id = a.id
         ) AS service_names
  FROM appointments a
  JOIN appointment_resources ar
    ON ar.appointment_id = a.id AND ar.organization_id = a.organization_id AND ar.is_active = true
  JOIN resources r
    ON r.id = ar.resource_id AND r.organization_id = a.organization_id
  JOIN pets p ON p.id = a.pet_id AND p.organization_id = a.organization_id AND p.deleted_at IS NULL
  JOIN branches b ON b.id = a.branch_id AND b.organization_id = a.organization_id
  JOIN organizations o ON o.id = a.organization_id
  WHERE a.organization_id = $1
    AND r.staff_user_id = $2
    AND a.status NOT IN ('CANCELLED'::"AppointmentStatus", 'NO_SHOW'::"AppointmentStatus")
    AND a.ends_at >= NOW() - INTERVAL '30 days'
    AND a.starts_at <= NOW() + INTERVAL '365 days'
  ORDER BY a.starts_at ASC
  LIMIT 200
`;

export const FEED_PORTAL_GROOMING_SQL = `
  SELECT gb.id, gb.scheduled_starts_at, gb.scheduled_ends_at,
         gb.status::text AS status, gb.version,
         p.name AS pet_name, s.name AS service_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         o.name AS organization_name
  FROM grooming_bookings gb
  JOIN pets p ON p.id = gb.pet_id AND p.organization_id = gb.organization_id AND p.deleted_at IS NULL
  JOIN services s ON s.id = gb.service_id AND s.organization_id = gb.organization_id
  JOIN branches b ON b.id = gb.branch_id AND b.organization_id = gb.organization_id
  JOIN organizations o ON o.id = gb.organization_id
  WHERE gb.organization_id = $1
    AND gb.customer_id = ANY($2::uuid[])
    AND gb.status <> 'CANCELLED'::"GroomingStatus"
    AND gb.scheduled_ends_at >= NOW() - INTERVAL '30 days'
    AND gb.scheduled_starts_at <= NOW() + INTERVAL '365 days'
  ORDER BY gb.scheduled_starts_at ASC
  LIMIT 150
`;

export const FEED_STAFF_GROOMING_SQL = `
  SELECT gb.id, gb.scheduled_starts_at, gb.scheduled_ends_at,
         gb.status::text AS status, gb.version,
         p.name AS pet_name, s.name AS service_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         o.name AS organization_name
  FROM grooming_bookings gb
  JOIN pets p ON p.id = gb.pet_id AND p.organization_id = gb.organization_id AND p.deleted_at IS NULL
  JOIN services s ON s.id = gb.service_id AND s.organization_id = gb.organization_id
  JOIN branches b ON b.id = gb.branch_id AND b.organization_id = gb.organization_id
  JOIN organizations o ON o.id = gb.organization_id
  WHERE gb.organization_id = $1
    AND gb.groomer_user_id = $2
    AND gb.status <> 'CANCELLED'::"GroomingStatus"
    AND gb.scheduled_ends_at >= NOW() - INTERVAL '30 days'
    AND gb.scheduled_starts_at <= NOW() + INTERVAL '365 days'
  ORDER BY gb.scheduled_starts_at ASC
  LIMIT 200
`;

export const FEED_PORTAL_BOARDING_SQL = `
  SELECT br.id, br.planned_check_in, br.planned_check_out,
         br.status::text AS status, br.version,
         p.name AS pet_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         o.name AS organization_name
  FROM boarding_reservations br
  JOIN pets p ON p.id = br.pet_id AND p.organization_id = br.organization_id AND p.deleted_at IS NULL
  JOIN branches b ON b.id = br.branch_id AND b.organization_id = br.organization_id
  JOIN organizations o ON o.id = br.organization_id
  WHERE br.organization_id = $1
    AND br.customer_id = ANY($2::uuid[])
    AND br.status <> 'CANCELLED'::"BoardingReservationStatus"
    AND br.planned_check_out >= NOW() - INTERVAL '30 days'
    AND br.planned_check_in <= NOW() + INTERVAL '365 days'
  ORDER BY br.planned_check_in ASC
  LIMIT 100
`;

export const FEED_PORTAL_VACCINATIONS_SQL = `
  SELECT DISTINCT vr.id, vr.vaccine_name, TO_CHAR(vr.next_due_date, 'YYYY-MM-DD') AS next_due_date,
         p.name AS pet_name,
         COALESCE(b.name, o.name) AS branch_name,
         b.address AS branch_address, b.city_code AS branch_city,
         o.name AS organization_name
  FROM vaccination_records vr
  JOIN pets p ON p.id = vr.pet_id AND p.organization_id = vr.organization_id
    AND p.deleted_at IS NULL AND p.deceased_at IS NULL
  JOIN pet_owners po ON po.pet_id = p.id AND po.organization_id = vr.organization_id AND po.valid_until IS NULL
  JOIN organizations o ON o.id = vr.organization_id
  LEFT JOIN branches b ON b.id = vr.branch_id AND b.organization_id = vr.organization_id
  WHERE vr.organization_id = $1
    AND po.customer_id = ANY($2::uuid[])
    AND vr.is_shared_with_customer = true
    AND vr.next_due_date IS NOT NULL
    AND vr.next_due_date >= CURRENT_DATE - INTERVAL '14 days'
    AND vr.next_due_date <= CURRENT_DATE + INTERVAL '365 days'
  ORDER BY vr.next_due_date ASC
  LIMIT 100
`;

export const FEED_PORTAL_SURGERIES_SQL = `
  SELECT DISTINCT su.id, su.procedure_name, su.scheduled_at,
         su.status::text AS status, su.version,
         p.name AS pet_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         o.name AS organization_name
  FROM surgeries su
  JOIN pets p ON p.id = su.pet_id AND p.organization_id = su.organization_id AND p.deleted_at IS NULL
  JOIN pet_owners po ON po.pet_id = p.id AND po.organization_id = su.organization_id AND po.valid_until IS NULL
  JOIN branches b ON b.id = su.branch_id AND b.organization_id = su.organization_id
  JOIN organizations o ON o.id = su.organization_id
  WHERE su.organization_id = $1
    AND po.customer_id = ANY($2::uuid[])
    AND su.status IN ('REQUESTED'::"SurgeryStatus", 'SCHEDULED'::"SurgeryStatus", 'IN_PROGRESS'::"SurgeryStatus")
    AND su.scheduled_at IS NOT NULL
    AND su.scheduled_at >= NOW() - INTERVAL '30 days'
    AND su.scheduled_at <= NOW() + INTERVAL '365 days'
  ORDER BY su.scheduled_at ASC
  LIMIT 100
`;

export const FEED_STAFF_SURGERIES_SQL = `
  SELECT DISTINCT su.id, su.procedure_name, su.scheduled_at,
         su.status::text AS status, su.version,
         p.name AS pet_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         o.name AS organization_name
  FROM surgeries su
  JOIN surgery_team_members stm
    ON stm.surgery_id = su.id AND stm.organization_id = su.organization_id
  JOIN pets p ON p.id = su.pet_id AND p.organization_id = su.organization_id AND p.deleted_at IS NULL
  JOIN branches b ON b.id = su.branch_id AND b.organization_id = su.organization_id
  JOIN organizations o ON o.id = su.organization_id
  WHERE su.organization_id = $1
    AND stm.user_id = $2
    AND su.status IN ('REQUESTED'::"SurgeryStatus", 'SCHEDULED'::"SurgeryStatus", 'IN_PROGRESS'::"SurgeryStatus")
    AND su.scheduled_at IS NOT NULL
    AND su.scheduled_at >= NOW() - INTERVAL '30 days'
    AND su.scheduled_at <= NOW() + INTERVAL '365 days'
  ORDER BY su.scheduled_at ASC
  LIMIT 150
`;

// --- Context Lookups for Event Dispatching (Tahap 1 Email ICS + Tahap 2 Google Push) ---

export const FIND_APPOINTMENT_CALENDAR_CONTEXT_SQL = `
  SELECT a.id, a.starts_at, a.ends_at, a.reason, a.version,
         p.name AS pet_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         b.code AS branch_code,
         o.name AS organization_name, o.slug AS organization_slug,
         COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone,
         (
           SELECT STRING_AGG(s.name, ', ' ORDER BY s.name)
           FROM appointment_services aps
           JOIN services s ON s.id = aps.service_id AND s.organization_id = aps.organization_id
           WHERE aps.organization_id = a.organization_id AND aps.appointment_id = a.id
         ) AS service_names,
         owner_row.full_name AS customer_name,
         owner_row.email AS customer_email,
         owner_row.portal_user_id AS customer_portal_user_id
  FROM appointments a
  JOIN pets p ON p.id = a.pet_id AND p.organization_id = a.organization_id
  JOIN branches b ON b.id = a.branch_id AND b.organization_id = a.organization_id
  JOIN organizations o ON o.id = a.organization_id
  LEFT JOIN LATERAL (
    SELECT c.full_name, c.email, c.portal_user_id
    FROM pet_owners po
    JOIN customers c ON c.id = po.customer_id AND c.organization_id = po.organization_id AND c.deleted_at IS NULL
    WHERE po.organization_id = a.organization_id AND po.pet_id = a.pet_id AND po.valid_until IS NULL
    ORDER BY po.is_primary DESC, po.created_at ASC
    LIMIT 1
  ) owner_row ON true
  WHERE a.organization_id = $1 AND a.id = $2
  LIMIT 1
`;

export const FIND_APPOINTMENT_ASSIGNED_STAFF_SQL = `
  SELECT u.id AS user_id,
         u.email,
         u.full_name,
         BOOL_OR(ar.is_active) AS is_currently_assigned
  FROM appointment_resources ar
  JOIN resources r ON r.id = ar.resource_id AND r.organization_id = ar.organization_id
  JOIN users u ON u.id = r.staff_user_id AND u.is_active = true
  WHERE ar.organization_id = $1
    AND ar.appointment_id = $2
    AND r.staff_user_id IS NOT NULL
  GROUP BY u.id, u.email, u.full_name
`;

export const FIND_GROOMING_CALENDAR_CONTEXT_SQL = `
  SELECT gb.id, gb.scheduled_starts_at, gb.scheduled_ends_at, gb.version,
         p.name AS pet_name, s.name AS service_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         b.code AS branch_code,
         o.name AS organization_name, o.slug AS organization_slug,
         COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone,
         c.full_name AS customer_name, c.email AS customer_email,
         c.portal_user_id AS customer_portal_user_id,
         g.id AS groomer_user_id, g.email AS groomer_email, g.full_name AS groomer_name
  FROM grooming_bookings gb
  JOIN pets p ON p.id = gb.pet_id AND p.organization_id = gb.organization_id
  JOIN services s ON s.id = gb.service_id AND s.organization_id = gb.organization_id
  JOIN customers c ON c.id = gb.customer_id AND c.organization_id = gb.organization_id
  JOIN branches b ON b.id = gb.branch_id AND b.organization_id = gb.organization_id
  JOIN organizations o ON o.id = gb.organization_id
  LEFT JOIN users g ON g.id = gb.groomer_user_id AND g.is_active = true
  WHERE gb.organization_id = $1 AND gb.id = $2
  LIMIT 1
`;

export const FIND_BOARDING_CALENDAR_CONTEXT_SQL = `
  SELECT br.id, br.planned_check_in, br.planned_check_out, br.version,
         p.name AS pet_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         b.code AS branch_code,
         o.name AS organization_name, o.slug AS organization_slug,
         COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone,
         c.full_name AS customer_name, c.email AS customer_email,
         c.portal_user_id AS customer_portal_user_id
  FROM boarding_reservations br
  JOIN pets p ON p.id = br.pet_id AND p.organization_id = br.organization_id
  JOIN customers c ON c.id = br.customer_id AND c.organization_id = br.organization_id
  JOIN branches b ON b.id = br.branch_id AND b.organization_id = br.organization_id
  JOIN organizations o ON o.id = br.organization_id
  WHERE br.organization_id = $1 AND br.id = $2
  LIMIT 1
`;

export const FIND_VACCINATION_CALENDAR_CONTEXT_SQL = `
  SELECT vr.id, vr.vaccine_name, TO_CHAR(vr.next_due_date, 'YYYY-MM-DD') AS next_due_date, vr.is_shared_with_customer,
         p.name AS pet_name,
         COALESCE(b.name, o.name) AS branch_name,
         b.address AS branch_address, b.city_code AS branch_city,
         o.name AS organization_name,
         COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone,
         owner_row.full_name AS customer_name,
         owner_row.email AS customer_email,
         owner_row.portal_user_id AS customer_portal_user_id
  FROM vaccination_records vr
  JOIN pets p ON p.id = vr.pet_id AND p.organization_id = vr.organization_id
  JOIN organizations o ON o.id = vr.organization_id
  LEFT JOIN branches b ON b.id = vr.branch_id AND b.organization_id = vr.organization_id
  LEFT JOIN LATERAL (
    SELECT c.full_name, c.email, c.portal_user_id
    FROM pet_owners po
    JOIN customers c ON c.id = po.customer_id AND c.organization_id = po.organization_id AND c.deleted_at IS NULL
    WHERE po.organization_id = vr.organization_id AND po.pet_id = vr.pet_id AND po.valid_until IS NULL
    ORDER BY po.is_primary DESC, po.created_at ASC
    LIMIT 1
  ) owner_row ON true
  WHERE vr.organization_id = $1 AND vr.id = $2
  LIMIT 1
`;

export const FIND_SURGERY_CALENDAR_CONTEXT_SQL = `
  SELECT su.id, su.procedure_name, su.scheduled_at, su.version,
         p.name AS pet_name,
         b.name AS branch_name, b.address AS branch_address, b.city_code AS branch_city,
         b.code AS branch_code,
         o.name AS organization_name, o.slug AS organization_slug,
         COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone,
         owner_row.full_name AS customer_name,
         owner_row.email AS customer_email,
         owner_row.portal_user_id AS customer_portal_user_id
  FROM surgeries su
  JOIN pets p ON p.id = su.pet_id AND p.organization_id = su.organization_id
  JOIN branches b ON b.id = su.branch_id AND b.organization_id = su.organization_id
  JOIN organizations o ON o.id = su.organization_id
  LEFT JOIN LATERAL (
    SELECT c.full_name, c.email, c.portal_user_id
    FROM pet_owners po
    JOIN customers c ON c.id = po.customer_id AND c.organization_id = po.organization_id AND c.deleted_at IS NULL
    WHERE po.organization_id = su.organization_id AND po.pet_id = su.pet_id AND po.valid_until IS NULL
    ORDER BY po.is_primary DESC, po.created_at ASC
    LIMIT 1
  ) owner_row ON true
  WHERE su.organization_id = $1 AND su.id = $2
  LIMIT 1
`;

export const FIND_SURGERY_TEAM_STAFF_SQL = `
  SELECT DISTINCT u.id AS user_id, u.email, u.full_name
  FROM surgery_team_members stm
  JOIN users u ON u.id = stm.user_id AND u.is_active = true
  WHERE stm.organization_id = $1 AND stm.surgery_id = $2
`;
