export const ENQUEUE_WHATSAPP_DELIVERY_SQL = `
  INSERT INTO notification_deliveries (
    id, organization_id, recipient_user_id, recipient_customer_id,
    channel, destination, subject, rendered_body, status,
    idempotency_key, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3,
    'WHATSAPP'::"NotificationChannel", $4, $5, $6, 'PENDING'::"DeliveryStatus",
    $7, NOW(), NOW()
  )
  ON CONFLICT (organization_id, idempotency_key) DO NOTHING
  RETURNING id
`;

export const ENQUEUE_IN_APP_DELIVERY_SQL = `
  INSERT INTO notification_deliveries (
    id, organization_id, recipient_user_id, recipient_customer_id,
    channel, destination, subject, rendered_body, status,
    idempotency_key, sent_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, NULL,
    'IN_APP'::"NotificationChannel", 'in-app', $3, $4, 'SENT'::"DeliveryStatus",
    $5, NOW(), NOW(), NOW()
  )
  ON CONFLICT (organization_id, idempotency_key) DO NOTHING
  RETURNING id
`;

export const FIND_CUSTOMER_CONTACT_BY_ID_SQL = `
  SELECT c.id AS customer_id,
         c.full_name AS customer_name,
         c.phone AS customer_phone,
         c.email AS customer_email,
         p.name AS pet_name,
         b.name AS branch_name,
         o.name AS organization_name,
         COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone
  FROM customers c
  JOIN organizations o ON o.id = c.organization_id
  LEFT JOIN pets p ON p.id = $3 AND p.organization_id = c.organization_id
  LEFT JOIN branches b ON b.id = $4 AND b.organization_id = c.organization_id
  WHERE c.id = $2 AND c.organization_id = $1
  LIMIT 1
`;

export const FIND_PET_PRIMARY_OWNER_CONTACT_SQL = `
  SELECT c.id AS customer_id,
         c.full_name AS customer_name,
         c.phone AS customer_phone,
         c.email AS customer_email,
         p.name AS pet_name,
         b.name AS branch_name,
         o.name AS organization_name,
         COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone
  FROM pets p
  JOIN organizations o ON o.id = p.organization_id
  JOIN pet_owners po ON po.pet_id = p.id
    AND po.organization_id = p.organization_id
    AND po.valid_until IS NULL
  JOIN customers c ON c.id = po.customer_id
    AND c.organization_id = p.organization_id
    AND c.deleted_at IS NULL
  LEFT JOIN branches b ON b.id = $3 AND b.organization_id = p.organization_id
  WHERE p.id = $2 AND p.organization_id = $1
  ORDER BY po.is_primary DESC, po.created_at ASC
  LIMIT 1
`;

export const FIND_BRANCH_NOTIFY_TARGET_SQL = `
  SELECT o.name AS organization_name,
         o.slug AS organization_slug,
         COALESCE(b.name, o.name) AS branch_name,
         b.phone AS branch_phone,
         COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone,
         target_mem.user_id AS admin_user_id,
         target_mem.full_name AS admin_name,
         target_mem.email AS admin_email,
         target_mem.phone AS admin_phone
  FROM organizations o
  LEFT JOIN branches b ON b.id = $2 AND b.organization_id = o.id
  LEFT JOIN LATERAL (
    SELECT u.id AS user_id, u.full_name, u.email, u.phone
    FROM memberships m
    JOIN users u ON u.id = m.user_id AND u.is_active = true
    LEFT JOIN membership_roles mr
      ON mr.membership_id = m.id AND mr.organization_id = m.organization_id
    LEFT JOIN roles r
      ON r.id = mr.role_id AND r.organization_id = m.organization_id
    LEFT JOIN membership_branches mb
      ON mb.membership_id = m.id AND mb.organization_id = m.organization_id
    WHERE m.organization_id = o.id
      AND m.status = 'ACTIVE'::"MembershipStatus"
    ORDER BY
      CASE
        WHEN $2::uuid IS NOT NULL AND mb.branch_id = $2::uuid AND r.code IN ('BRANCH_MANAGER', 'ORG_OWNER', 'OWNER') THEN 0
        WHEN r.code IN ('ORG_OWNER', 'OWNER') THEN 1
        WHEN $2::uuid IS NOT NULL AND mb.branch_id = $2::uuid THEN 2
        ELSE 3
      END ASC,
      m.created_at ASC
    LIMIT 1
  ) target_mem ON true
  WHERE o.id = $1
  LIMIT 1
`;

export const LIST_UPCOMING_APPOINTMENT_REMINDERS_SQL = `
  SELECT a.id AS ref_id,
         c.id AS customer_id,
         c.full_name AS customer_name,
         c.phone AS customer_phone,
         COALESCE(p.name, 'Anabul') AS pet_name,
         b.name AS branch_name,
         COALESCE(a.reason, 'Janji Temu Klinik') AS label,
         TO_CHAR(
           a.starts_at AT TIME ZONE COALESCE(b.timezone, o.timezone, 'Asia/Jakarta'),
           'DD Mon YYYY HH12:MI AM'
         ) AS target_date,
         COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone
  FROM appointments a
  JOIN organizations o ON o.id = a.organization_id
  JOIN pets p ON p.id = a.pet_id AND p.organization_id = a.organization_id
    AND p.deleted_at IS NULL AND p.deceased_at IS NULL
  JOIN pet_owners po ON po.pet_id = p.id AND po.organization_id = a.organization_id
    AND po.is_primary = true AND po.valid_until IS NULL
  JOIN customers c ON c.id = po.customer_id AND c.organization_id = a.organization_id
    AND c.deleted_at IS NULL
  JOIN branches b ON b.id = a.branch_id AND b.organization_id = a.organization_id
  WHERE a.organization_id = $1
    AND a.status IN ('PENDING'::"AppointmentStatus", 'CONFIRMED'::"AppointmentStatus")
    AND c.phone IS NOT NULL AND length(trim(c.phone)) >= 8
    AND a.starts_at BETWEEN NOW() + INTERVAL '1 hour' AND NOW() + INTERVAL '26 hours'
  LIMIT 50
`;

export const LIST_UPCOMING_VACCINE_REMINDERS_SQL = `
  SELECT v.id AS ref_id,
         c.id AS customer_id,
         c.full_name AS customer_name,
         c.phone AS customer_phone,
         p.name AS pet_name,
         COALESCE(b.name, o.name) AS branch_name,
         v.vaccine_name AS label,
         TO_CHAR(v.next_due_date, 'DD Mon YYYY') AS target_date,
         COALESCE(b.timezone, o.timezone, 'Asia/Jakarta') AS timezone
  FROM vaccination_records v
  JOIN pets p ON p.id = v.pet_id AND p.organization_id = v.organization_id
    AND p.deleted_at IS NULL AND p.deceased_at IS NULL
  JOIN pet_owners po ON po.pet_id = p.id AND po.organization_id = v.organization_id
    AND po.is_primary = true AND po.valid_until IS NULL
  JOIN customers c ON c.id = po.customer_id AND c.organization_id = v.organization_id
    AND c.deleted_at IS NULL
  JOIN organizations o ON o.id = v.organization_id
  LEFT JOIN branches b ON b.id = v.branch_id AND b.organization_id = v.organization_id
  WHERE v.organization_id = $1
    AND v.next_due_date IS NOT NULL
    AND v.next_due_date BETWEEN (NOW() AT TIME ZONE COALESCE(b.timezone, o.timezone, 'Asia/Jakarta'))::date
                            AND ((NOW() AT TIME ZONE COALESCE(b.timezone, o.timezone, 'Asia/Jakarta'))::date + 7)
    AND c.phone IS NOT NULL AND length(trim(c.phone)) >= 8
  LIMIT 50
`;
