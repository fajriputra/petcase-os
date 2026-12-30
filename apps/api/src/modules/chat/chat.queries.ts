export const CHAT_SELECT_USER_CONTACT_SQL = `
  SELECT id, email, full_name, phone, email_verified_at, phone_verified_at
  FROM users
  WHERE id = $1
  LIMIT 1
`;

export const CHAT_RESOLVE_PUBLIC_BRANCH_SQL = `
  SELECT organization_id, branch_id, org_slug, org_name, branch_code, branch_name
  FROM branch_public_profiles
  WHERE org_slug = $1 AND branch_code = $2 AND is_listed = true
  LIMIT 1
`;

export const CHAT_FIND_PORTAL_CUSTOMER_IN_ORG_SQL = `
  SELECT id, full_name
  FROM customers
  WHERE organization_id = $1 AND deleted_at IS NULL
  ORDER BY (portal_user_id IS NOT NULL) DESC, created_at ASC
  LIMIT 20
`;

export const CHAT_VERIFY_PORTAL_PET_OWNERSHIP_SQL = `
  SELECT p.id
  FROM pets p
  JOIN pet_owners po
    ON po.pet_id = p.id
   AND po.organization_id = p.organization_id
  WHERE p.organization_id = $1
    AND p.id = $2
    AND p.deleted_at IS NULL
    AND po.customer_id = ANY($3::uuid[])
    AND po.valid_until IS NULL
  LIMIT 1
`;

export const CHAT_LIST_PORTAL_THREADS_SQL = `
  SELECT ct.id, ct.organization_id, ct.branch_id, ct.portal_user_id,
         ct.customer_id, ct.pet_id, ct.thread_type::text AS thread_type,
         ct.subject, ct.status::text AS status, ct.last_message_at,
         ct.created_at, ct.updated_at,
         o.name AS organization_name, o.slug AS organization_slug,
         u.full_name AS portal_user_name,
         (
           SELECT cm.body
           FROM chat_messages cm
           WHERE cm.thread_id = ct.id AND cm.organization_id = ct.organization_id
           ORDER BY cm.created_at DESC
           LIMIT 1
         ) AS last_message_preview,
         (
           SELECT COUNT(*)::int
           FROM chat_messages cm
           WHERE cm.thread_id = ct.id
             AND cm.organization_id = ct.organization_id
             AND cm.sender_role <> 'CUSTOMER'::"ChatSenderRole"
             AND cm.read_at IS NULL
         ) AS unread_count
  FROM chat_threads ct
  JOIN organizations o ON o.id = ct.organization_id
  LEFT JOIN users u ON u.id = ct.portal_user_id
  WHERE ct.portal_user_id = $1
  ORDER BY ct.last_message_at DESC
  LIMIT 100
`;

export const CHAT_GET_PORTAL_THREAD_BY_ID_SQL = `
  SELECT ct.id, ct.organization_id, ct.branch_id, ct.portal_user_id,
         ct.customer_id, ct.pet_id, ct.thread_type::text AS thread_type,
         ct.subject, ct.status::text AS status, ct.last_message_at,
         ct.created_at, ct.updated_at,
         o.name AS organization_name, o.slug AS organization_slug,
         u.full_name AS portal_user_name
  FROM chat_threads ct
  JOIN organizations o ON o.id = ct.organization_id
  LEFT JOIN users u ON u.id = ct.portal_user_id
  WHERE ct.id = $1 AND ct.portal_user_id = $2
  LIMIT 1
`;

export const CHAT_INSERT_THREAD_SQL = `
  INSERT INTO chat_threads (
    id, organization_id, branch_id, portal_user_id, customer_id, pet_id,
    thread_type, subject, status, last_message_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4, $5,
    $6::"ChatThreadType", $7, 'OPEN'::"ChatThreadStatus", NOW(), NOW(), NOW()
  )
  RETURNING id, organization_id, branch_id, portal_user_id, customer_id, pet_id,
            thread_type::text AS thread_type, subject, status::text AS status,
            last_message_at, created_at, updated_at
`;

export const CHAT_INSERT_MESSAGE_SQL = `
  INSERT INTO chat_messages (
    id, organization_id, thread_id, sender_user_id, sender_role,
    sender_name, body, attachment_url, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2, $3, $4::"ChatSenderRole",
    $5, $6, $7, NOW()
  )
  RETURNING id, organization_id, thread_id, sender_user_id, sender_role::text AS sender_role,
            sender_name, body, attachment_url, read_at, created_at
`;

export const CHAT_LIST_MESSAGES_BY_THREAD_SQL = `
  SELECT id, organization_id, thread_id, sender_user_id, sender_role::text AS sender_role,
         sender_name, body, attachment_url, read_at, created_at
  FROM chat_messages
  WHERE thread_id = $1
  ORDER BY created_at ASC
  LIMIT 200
`;

export const CHAT_LIST_MESSAGES_BY_THREAD_DESC_SQL = `
  SELECT id, organization_id, thread_id, sender_user_id, sender_role::text AS sender_role,
         sender_name, body, attachment_url, read_at, created_at
  FROM chat_messages
  WHERE thread_id = $1
  ORDER BY created_at DESC
`;

export const CHAT_TOUCH_THREAD_ON_CUSTOMER_MESSAGE_SQL = `
  UPDATE chat_threads
  SET last_message_at = NOW(),
      status = CASE WHEN status = 'RESOLVED'::"ChatThreadStatus" THEN 'OPEN'::"ChatThreadStatus" ELSE status END,
      updated_at = NOW()
  WHERE id = $1
`;

export const CHAT_TOUCH_THREAD_ON_STAFF_MESSAGE_SQL = `
  UPDATE chat_threads
  SET last_message_at = NOW(), updated_at = NOW()
  WHERE organization_id = $1 AND id = $2
`;

export const CHAT_MARK_STAFF_MESSAGES_READ_BY_PORTAL_SQL = `
  UPDATE chat_messages
  SET read_at = NOW()
  WHERE thread_id = $1
    AND sender_role <> 'CUSTOMER'::"ChatSenderRole"
    AND read_at IS NULL
`;

export const CHAT_MARK_CUSTOMER_MESSAGES_READ_BY_STAFF_SQL = `
  UPDATE chat_messages
  SET read_at = NOW()
  WHERE organization_id = $1
    AND thread_id = $2
    AND sender_role = 'CUSTOMER'::"ChatSenderRole"
    AND read_at IS NULL
`;

export const CHAT_SELECT_BRANCHES_BY_IDS_SQL = `
  SELECT id, code, name
  FROM branches
  WHERE organization_id = $1 AND id = ANY($2::uuid[])
`;

export const CHAT_LIST_STAFF_THREADS_SQL = `
  SELECT ct.id, ct.organization_id, ct.branch_id, ct.portal_user_id,
         ct.customer_id, ct.pet_id, ct.thread_type::text AS thread_type,
         ct.subject, ct.status::text AS status, ct.last_message_at,
         ct.created_at, ct.updated_at,
         o.name AS organization_name, o.slug AS organization_slug,
         b.code AS branch_code, b.name AS branch_name,
         u.full_name AS portal_user_name,
         c.full_name AS customer_name,
         p.name AS pet_name,
         (
           SELECT cm.body
           FROM chat_messages cm
           WHERE cm.thread_id = ct.id AND cm.organization_id = ct.organization_id
           ORDER BY cm.created_at DESC
           LIMIT 1
         ) AS last_message_preview,
         (
           SELECT COUNT(*)::int
           FROM chat_messages cm
           WHERE cm.thread_id = ct.id
             AND cm.organization_id = ct.organization_id
             AND cm.sender_role = 'CUSTOMER'::"ChatSenderRole"
             AND cm.read_at IS NULL
         ) AS unread_count
  FROM chat_threads ct
  JOIN organizations o ON o.id = ct.organization_id
  JOIN branches b ON b.id = ct.branch_id AND b.organization_id = ct.organization_id
  LEFT JOIN users u ON u.id = ct.portal_user_id
  LEFT JOIN customers c ON c.id = ct.customer_id AND c.organization_id = ct.organization_id
  LEFT JOIN pets p ON p.id = ct.pet_id AND p.organization_id = ct.organization_id
  WHERE ct.organization_id = $1
    AND ct.branch_id = $2
    AND ($3::text IS NULL OR ct.status::text = $3)
    AND ($4::text IS NULL OR ct.thread_type::text = $4)
  ORDER BY ct.last_message_at DESC
  LIMIT 100
`;

export const CHAT_GET_STAFF_THREAD_BY_ID_SQL = `
  SELECT ct.id, ct.organization_id, ct.branch_id, ct.portal_user_id,
         ct.customer_id, ct.pet_id, ct.thread_type::text AS thread_type,
         ct.subject, ct.status::text AS status, ct.last_message_at,
         ct.created_at, ct.updated_at,
         o.name AS organization_name, o.slug AS organization_slug,
         b.code AS branch_code, b.name AS branch_name,
         u.full_name AS portal_user_name,
         c.full_name AS customer_name,
         p.name AS pet_name
  FROM chat_threads ct
  JOIN organizations o ON o.id = ct.organization_id
  JOIN branches b ON b.id = ct.branch_id AND b.organization_id = ct.organization_id
  LEFT JOIN users u ON u.id = ct.portal_user_id
  LEFT JOIN customers c ON c.id = ct.customer_id AND c.organization_id = ct.organization_id
  LEFT JOIN pets p ON p.id = ct.pet_id AND p.organization_id = ct.organization_id
  WHERE ct.organization_id = $1 AND ct.branch_id = $2 AND ct.id = $3
  LIMIT 1
`;

export const CHAT_UPDATE_THREAD_STATUS_SQL = `
  UPDATE chat_threads
  SET status = $4::"ChatThreadStatus", updated_at = NOW()
  WHERE organization_id = $1 AND branch_id = $2 AND id = $3
  RETURNING id
`;
