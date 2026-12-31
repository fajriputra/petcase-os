export const PORTAL_SELECT_USER_PROFILE_SQL = `
  SELECT id, email, full_name, phone, principal_type, email_verified_at, phone_verified_at
  FROM users
  WHERE id = $1
  LIMIT 1
`;

export const PORTAL_CHECK_PHONE_OWNED_BY_OTHER_USER_SQL = `
  SELECT id
  FROM users
  WHERE (
      ($1::text IS NOT NULL AND phone_normalized = $1::text)
      OR phone = $2
    )
    AND id <> $3::uuid
    AND is_active = true
  LIMIT 1
`;

export const PORTAL_UPDATE_USER_PHONE_SQL = `
  UPDATE users
  SET phone = $2, phone_verified_at = NULL, updated_at = NOW()
  WHERE id = $1
  RETURNING id, phone, phone_verified_at
`;

export const PORTAL_UPDATE_USER_PHONE_VERIFIED_SQL = `
  UPDATE users
  SET phone = $2, phone_verified_at = NOW(), updated_at = NOW()
  WHERE id = $1
  RETURNING id, phone, phone_verified_at
`;

export const PORTAL_SELECT_LINKED_CUSTOMERS_SQL = `
  SELECT c.id AS customer_id, c.organization_id, c.portal_user_id,
         c.code AS customer_code, c.full_name AS customer_name,
         c.loyalty_points_balance, c.loyalty_tier,
         o.name AS organization_name, o.slug AS organization_slug
  FROM customers c
  JOIN organizations o ON o.id = c.organization_id
  WHERE c.deleted_at IS NULL AND o.deleted_at IS NULL
  ORDER BY o.name ASC, c.created_at ASC
`;

export const PORTAL_LINK_CUSTOMERS_BY_PHONE_SQL = `
  UPDATE customers
  SET portal_user_id = $1::uuid, updated_at = NOW()
  WHERE portal_user_id IS NULL
    AND deleted_at IS NULL
    AND is_pseudonymized = false
    AND (
      (
        (phone = $2 OR ($4::text IS NOT NULL AND phone_normalized = $4::text))
        AND (email IS NULL OR LOWER(email) = LOWER($3))
      )
      OR (email IS NOT NULL AND LOWER(email) = LOWER($3))
    )
  RETURNING id, organization_id, full_name
`;

export const PORTAL_LINK_CUSTOMERS_BY_PHONE_AND_EMAIL_SQL = `
  UPDATE customers
  SET portal_user_id = $1::uuid, updated_at = NOW()
  WHERE portal_user_id IS NULL
    AND deleted_at IS NULL
    AND is_pseudonymized = false
    AND email IS NOT NULL
    AND LOWER(email) = LOWER($2)
  RETURNING id, organization_id, full_name
`;

export const PORTAL_COUNT_LINKED_CUSTOMERS_SQL = `
  SELECT COUNT(*)::int AS cnt
  FROM customers
  WHERE portal_user_id = $1 AND deleted_at IS NULL
`;

export const PORTAL_COUNT_UNREAD_CHAT_SQL = `
  SELECT COUNT(*)::int AS unread_count
  FROM chat_messages cm
  JOIN chat_threads ct
    ON ct.id = cm.thread_id AND ct.organization_id = cm.organization_id
  WHERE ct.portal_user_id = $1
    AND cm.sender_role <> 'CUSTOMER'::"ChatSenderRole"
    AND cm.read_at IS NULL
`;

export const PORTAL_LIST_BOOKINGS_SQL = `
  SELECT pbr.id, pbr.organization_id, pbr.branch_id, pbr.booking_code,
         pbr.service_id, pbr.service_name_snapshot, pbr.customer_name,
         pbr.customer_phone, pbr.customer_email, pbr.pet_name, pbr.species_label,
         pbr.requested_start_at, pbr.notes, pbr.voucher_code, pbr.status::text AS status,
         pbr.rejection_reason, pbr.converted_appointment_id, pbr.created_at,
         o.name AS organization_name, o.slug AS organization_slug
  FROM public_booking_requests pbr
  JOIN organizations o ON o.id = pbr.organization_id
  ORDER BY pbr.requested_start_at DESC, pbr.created_at DESC
  LIMIT 100
`;

export const PORTAL_LIST_ORDERS_SQL = `
  SELECT so.id, so.organization_id, so.branch_id, so.order_number,
         so.customer_name, so.customer_phone, so.customer_email,
         so.status::text AS status, so.delivery_method::text AS delivery_method,
         so.courier_provider::text AS courier_provider, so.shipping_address,
         so.shipping_fee::text AS shipping_fee, so.subtotal_amount::text AS subtotal_amount,
         so.voucher_code, so.discount_amount::text AS discount_amount,
         so.total_amount::text AS total_amount, so.tracking_number, so.notes,
         so.created_at, so.updated_at,
         o.name AS organization_name, o.slug AS organization_slug
  FROM storefront_orders so
  JOIN organizations o ON o.id = so.organization_id
  ORDER BY so.created_at DESC
  LIMIT 100
`;

export const PORTAL_SELECT_BRANCHES_BY_IDS_SQL = `
  SELECT id, code, name
  FROM branches
  WHERE organization_id = $1 AND id = ANY($2::uuid[])
`;

export const PORTAL_SELECT_FIRST_BRANCH_SQL = `
  SELECT name
  FROM branches
  WHERE organization_id = $1 AND deleted_at IS NULL AND is_active = true
  ORDER BY created_at ASC
  LIMIT 1
`;

export const PORTAL_SELECT_ORDER_ITEMS_BATCH_SQL = `
  SELECT id, order_id, product_variant_id, product_name, sku,
         quantity::text AS quantity, unit_price::text AS unit_price, line_total::text AS line_total
  FROM storefront_order_items
  WHERE organization_id = $1 AND order_id = ANY($2::uuid[])
  ORDER BY created_at ASC
`;

export const PORTAL_SELECT_ORDER_EVENTS_BATCH_SQL = `
  SELECT id, order_id, status::text AS status, location_note, description, occurred_at
  FROM shipment_tracking_events
  WHERE organization_id = $1 AND order_id = ANY($2::uuid[])
  ORDER BY occurred_at ASC
`;

export const PORTAL_SELECT_PETS_BY_CUSTOMERS_SQL = `
  SELECT DISTINCT ON (p.id)
         p.id, p.user_pet_id, p.organization_id, po.customer_id, p.name,
         s.code AS species_code, s.name AS species_name, b.name AS breed_name,
         p.gender::text AS gender, p.is_neutered, p.birth_date, p.microchip_no, p.color,
         (
           SELECT pw.weight_kg::text
           FROM pet_weight_records pw
           WHERE pw.organization_id = p.organization_id AND pw.pet_id = p.id
           ORDER BY pw.measured_at DESC
           LIMIT 1
         ) AS latest_weight_kg,
         (
           SELECT pw.measured_at
           FROM pet_weight_records pw
           WHERE pw.organization_id = p.organization_id AND pw.pet_id = p.id
           ORDER BY pw.measured_at DESC
           LIMIT 1
         ) AS latest_weight_measured_at,
         (
           SELECT COUNT(*)::int
           FROM pet_allergies pa
           WHERE pa.organization_id = p.organization_id AND pa.pet_id = p.id AND pa.is_active = true
         ) AS active_allergies_count,
         (
           SELECT COUNT(*)::int
           FROM vaccination_records vr
           WHERE vr.organization_id = p.organization_id AND vr.pet_id = p.id
             AND vr.is_shared_with_customer = true
         ) AS vaccinations_count
  FROM pet_owners po
  JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
  JOIN species s ON s.id = p.species_id
  LEFT JOIN breeds b ON b.id = p.breed_id
  WHERE po.organization_id = $1
    AND po.customer_id = ANY($2::uuid[])
    AND po.valid_until IS NULL
    AND p.deleted_at IS NULL
  ORDER BY p.id, po.is_primary DESC, p.name ASC
`;

export const PORTAL_SELECT_PET_OWNERSHIP_CHECK_SQL = `
  SELECT p.id, p.user_pet_id, up.owner_user_id AS active_user_pet_owner_id,
         p.organization_id, po.customer_id, p.name,
         s.code AS species_code, s.name AS species_name, b.name AS breed_name,
         p.gender::text AS gender, p.is_neutered, p.birth_date, p.microchip_no, p.color
  FROM pet_owners po
  JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
  LEFT JOIN user_pets up ON up.id = p.user_pet_id AND up.deleted_at IS NULL
  JOIN species s ON s.id = p.species_id
  LEFT JOIN breeds b ON b.id = p.breed_id
  WHERE po.organization_id = $1
    AND po.customer_id = ANY($2::uuid[])
    AND po.pet_id = $3
    AND po.valid_until IS NULL
    AND p.deleted_at IS NULL
  LIMIT 1
`;

export const PORTAL_SELECT_PET_VACCINATIONS_SQL = `
  SELECT vr.id, vr.vaccine_name, vr.manufacturer, vr.batch_number, vr.dose_description,
         vr.administered_at, vr.next_due_date, vr.provenance::text AS provenance, vr.notes,
         br.name AS branch_name, u.full_name AS administered_by_name
  FROM vaccination_records vr
  LEFT JOIN branches br ON br.id = vr.branch_id AND br.organization_id = vr.organization_id
  LEFT JOIN users u ON u.id = vr.administered_by_user_id
  WHERE vr.organization_id = $1
    AND vr.pet_id = $2
    AND vr.is_shared_with_customer = true
  ORDER BY vr.administered_at DESC
  LIMIT 100
`;

export const PORTAL_SELECT_PET_WEIGHT_HISTORY_SQL = `
  SELECT id, encounter_id, weight_kg::text AS weight_kg, provenance::text AS provenance, measured_at
  FROM pet_weight_records
  WHERE organization_id = $1 AND pet_id = $2
  ORDER BY measured_at DESC
  LIMIT 50
`;

export const PORTAL_SELECT_PET_ALLERGIES_SQL = `
  SELECT id, allergen_name, allergen_category, reaction, severity::text AS severity,
         provenance::text AS provenance, notes
  FROM pet_allergies
  WHERE organization_id = $1 AND pet_id = $2 AND is_active = true
  ORDER BY severity DESC, created_at DESC
`;

export const PORTAL_SELECT_PET_FINALIZED_ENCOUNTERS_SQL = `
  SELECT e.id, br.code AS branch_code, br.name AS branch_name, e.occurred_at, e.status::text AS status,
         e.chief_complaint, e.assessment, e.plan, e.finalized_at,
         u.full_name AS attending_vet_name
  FROM encounters e
  LEFT JOIN branches br ON br.id = e.branch_id AND br.organization_id = e.organization_id
  LEFT JOIN users u ON u.id = COALESCE(e.attending_user_id, e.finalized_by_user_id)
  WHERE e.organization_id = $1
    AND e.pet_id = $2
    AND e.status IN ('FINALIZED'::"EncounterStatus", 'AMENDED'::"EncounterStatus")
    AND e.is_shared_with_customer = true
  ORDER BY e.occurred_at DESC
  LIMIT 30
`;

export const PORTAL_SELECT_ENCOUNTER_DIAGNOSES_BATCH_SQL = `
  SELECT ed.encounter_id, dc.code, dc.display_name, ed.certainty::text AS certainty, ed.is_primary
  FROM encounter_diagnoses ed
  JOIN diagnosis_catalog dc ON dc.id = ed.diagnosis_id
  WHERE ed.organization_id = $1 AND ed.encounter_id = ANY($2::uuid[])
  ORDER BY ed.is_primary DESC, ed.created_at ASC
`;

export const PORTAL_SELECT_PET_PRESCRIPTIONS_SQL = `
  SELECT rx.id, rx.encounter_id, br.name AS branch_name, u.full_name AS prescribed_by_name,
         rx.status::text AS status, rx.authorized_at, rx.expires_at, rx.notes, rx.created_at
  FROM prescriptions rx
  LEFT JOIN branches br ON br.id = rx.branch_id AND br.organization_id = rx.organization_id
  LEFT JOIN users u ON u.id = rx.prescribed_by
  WHERE rx.organization_id = $1
    AND rx.pet_id = $2
    AND rx.status <> 'CANCELLED'::"PrescriptionStatus"
  ORDER BY rx.created_at DESC
  LIMIT 30
`;

export const PORTAL_SELECT_PRESCRIPTION_ITEMS_BATCH_SQL = `
  SELECT pi.id, pi.prescription_id, p.name AS product_name, pi.instructions, pi.dosage_notes,
         pi.quantity_prescribed::text AS quantity_prescribed,
         pi.quantity_dispensed::text AS quantity_dispensed
  FROM prescription_items pi
  JOIN products p ON p.id = pi.product_id AND p.organization_id = pi.organization_id
  WHERE pi.organization_id = $1 AND pi.prescription_id = ANY($2::uuid[])
  ORDER BY pi.created_at ASC
`;

export const PORTAL_SELECT_ORG_LOYALTY_PROGRAM_SQL = `
  SELECT tiers_json, is_active
  FROM loyalty_programs
  WHERE organization_id = $1
  LIMIT 1
`;

export const PORTAL_SELECT_GROOMING_BOOKINGS_SQL = `
  SELECT gb.id, gb.organization_id, gb.branch_id, br.name AS branch_name,
         gb.pet_id, p.name AS pet_name, s.name AS service_name,
         u.full_name AS groomer_name, gb.status::text AS status,
         gb.scheduled_starts_at, gb.scheduled_ends_at,
         gb.intake_condition_note, gb.completion_notes, gb.updated_at
  FROM grooming_bookings gb
  JOIN branches br ON br.id = gb.branch_id AND br.organization_id = gb.organization_id
  JOIN pets p ON p.id = gb.pet_id AND p.organization_id = gb.organization_id
  JOIN services s ON s.id = gb.service_id AND s.organization_id = gb.organization_id
  LEFT JOIN users u ON u.id = gb.groomer_user_id
  WHERE gb.organization_id = $1 AND gb.customer_id = ANY($2::uuid[])
  ORDER BY gb.scheduled_starts_at DESC
  LIMIT 50
`;

export const PORTAL_SELECT_GROOMING_CHECKLISTS_BATCH_SQL = `
  SELECT id, grooming_booking_id, phase, items_json, notes, created_at
  FROM grooming_checklists
  WHERE organization_id = $1 AND grooming_booking_id = ANY($2::uuid[])
  ORDER BY created_at ASC
`;

export const PORTAL_SELECT_BOARDING_RESERVATIONS_SQL = `
  SELECT br.id AS reservation_id, br.organization_id, br.branch_id, b.name AS branch_name,
         br.pet_id, p.name AS pet_name, br.status::text AS status,
         br.planned_check_in, br.planned_check_out,
         br.feeding_instructions, br.medication_instructions, br.special_notes
  FROM boarding_reservations br
  JOIN branches b ON b.id = br.branch_id AND b.organization_id = br.organization_id
  JOIN pets p ON p.id = br.pet_id AND p.organization_id = br.organization_id
  WHERE br.organization_id = $1 AND br.customer_id = ANY($2::uuid[])
  ORDER BY br.planned_check_in DESC
  LIMIT 50
`;

export const PORTAL_SELECT_BOARDING_STAYS_BATCH_SQL = `
  SELECT bs.id, bs.reservation_id, bfr.code AS room_code, bfr.name AS room_name,
         bfr.room_tier, bs.checked_in_at, bs.checked_out_at, bs.check_in_assessment
  FROM boarding_stays bs
  JOIN boarding_facility_rooms bfr
    ON bfr.id = bs.boarding_facility_room_id AND bfr.organization_id = bs.organization_id
  WHERE bs.organization_id = $1 AND bs.reservation_id = ANY($2::uuid[])
  ORDER BY bs.checked_in_at DESC
`;

export const PORTAL_SELECT_BOARDING_LOGS_BATCH_SQL = `
  SELECT bdl.id, bdl.boarding_stay_id, bdl.log_date, bdl.appetite_notes,
         bdl.activity_notes, bdl.medication_given_notes, bdl.created_at,
         u.full_name AS recorded_by_name
  FROM boarding_daily_logs bdl
  LEFT JOIN users u ON u.id = bdl.recorded_by_user_id
  WHERE bdl.organization_id = $1
    AND bdl.boarding_stay_id = ANY($2::uuid[])
    AND bdl.is_shared_with_customer = true
  ORDER BY bdl.log_date DESC, bdl.created_at DESC
`;

export const PORTAL_SELECT_PET_PHOTOS_BATCH_SQL = `
  SELECT pp.id, pp.pet_id, pp.file_asset_id, pp.is_primary, pp.caption, pp.created_at,
         fa.original_file_name AS original_filename,
         COALESCE(fa.verified_mime_type, fa.declared_mime_type) AS mime_type
  FROM pet_photos pp
  JOIN file_assets fa
    ON fa.id = pp.file_asset_id AND fa.organization_id = pp.organization_id
  WHERE pp.organization_id = $1
    AND pp.pet_id = ANY($2::uuid[])
    AND fa.deleted_at IS NULL
  ORDER BY pp.is_primary DESC, pp.created_at DESC
`;

export const PORTAL_SELECT_POS_SALES_BY_CUSTOMERS_SQL = `
  SELECT s.id, s.organization_id, s.branch_id, s.customer_id, s.invoice_id,
         s.sale_number, s.status::text AS status, s.currency_code,
         s.subtotal::text AS subtotal, s.discount_total::text AS discount_total,
         s.tax_total::text AS tax_total, s.grand_total::text AS grand_total,
         s.completed_at, s.created_at,
         b.code AS branch_code, b.name AS branch_name
  FROM sales s
  LEFT JOIN branches b
    ON b.id = s.branch_id AND b.organization_id = s.organization_id
  WHERE s.organization_id = $1
    AND s.customer_id = ANY($2::uuid[])
    AND s.status <> 'DRAFT'::"SaleStatus"
  ORDER BY COALESCE(s.completed_at, s.created_at) DESC
  LIMIT 100
`;

export const PORTAL_SELECT_POS_SALE_LINES_BATCH_SQL = `
  SELECT id, sale_id, description,
         quantity::text AS quantity, unit_price::text AS unit_price,
         discount_amount::text AS discount_amount, line_total::text AS line_total
  FROM sale_lines
  WHERE organization_id = $1 AND sale_id = ANY($2::uuid[])
  ORDER BY created_at ASC
`;

export const PORTAL_SELECT_POS_SALE_PAYMENT_METHODS_BATCH_SQL = `
  SELECT pa.invoice_id, p.payment_method::text AS payment_method
  FROM payment_allocations pa
  JOIN payments p
    ON p.id = pa.payment_id AND p.organization_id = pa.organization_id
  WHERE pa.organization_id = $1
    AND pa.invoice_id = ANY($2::uuid[])
    AND p.status = 'SUCCEEDED'::"PaymentStatus"
  ORDER BY p.created_at ASC
`;
