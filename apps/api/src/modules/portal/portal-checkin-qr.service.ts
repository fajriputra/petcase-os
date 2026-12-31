import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { requireOrgBranchContext } from '../../common/utils/context.util';
import { formatDateOnly } from '../../common/utils/format.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { normalizeIndonesianPhone } from '../../common/utils/phone-normalize.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CUSTOMER_CODE_PREFIX, CUSTOMER_DOC_TYPE } from '../customers/customers.constants';
import { QUEUE_PREFIX_MAP } from '../scheduling/scheduling.constants';
import { PORTAL_SELECT_LINKED_CUSTOMERS_SQL } from './portal.queries';
import type {
  CreateCheckinQrDto,
  RegisterCheckinQrDto,
  ResolveCheckinQrDto,
} from './portal-personal-pets.dto';
import {
  PERSONAL_PETS_LIST_BY_OWNER_SQL,
  PERSONAL_PETS_SELECT_BY_ID_SQL,
} from './portal-personal-pets.queries';
import type {
  PersonalPetCareKind,
  PortalCheckinQrTokenView,
  PortalPersonalPetVaccineLogView,
  RegisterCheckinQrPetResult,
  RegisterCheckinQrQueueTicketView,
  RegisterCheckinQrResultView,
  ResolveCheckinQrCrossClinicAllergy,
  ResolveCheckinQrCrossClinicVaccination,
  ResolveCheckinQrExistingCustomerView,
  ResolveCheckinQrPetView,
  ResolveCheckinQrView,
  UserPetDbRow,
  UserPetVaccineLogDbRow,
} from './portal-personal-pets.types';

const QR_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const QR_CODE_RANDOM_LEN = 10;
const DEFAULT_QR_TTL_SECONDS = 600;

interface QrTokenWithOwnerRow {
  id: string;
  token_code: string;
  owner_user_id: string;
  selected_user_pet_id: string | null;
  share_cross_clinic_summary: boolean;
  expires_at: Date;
  revoked_at: Date | null;
  owner_full_name: string;
  owner_email: string;
  owner_phone: string | null;
  owner_phone_normalized: string | null;
  email_verified_at: Date | null;
  phone_verified_at: Date | null;
  owner_is_active: boolean;
}

const REVOKE_ACTIVE_QR_TOKENS_FOR_USER_SQL = `
  UPDATE portal_checkin_qr_tokens
  SET revoked_at = NOW()
  WHERE owner_user_id = $1::uuid
    AND revoked_at IS NULL
    AND expires_at > NOW()
`;

const INSERT_CHECKIN_QR_TOKEN_SQL = `
  INSERT INTO portal_checkin_qr_tokens (
    id, token_code, owner_user_id, selected_user_pet_id,
    share_cross_clinic_summary, expires_at, created_at
  )
  VALUES (
    gen_random_uuid(), $1, $2::uuid, $3::uuid,
    $4, NOW() + ($5::int || ' seconds')::interval, NOW()
  )
  RETURNING id, token_code, owner_user_id, selected_user_pet_id,
            share_cross_clinic_summary, expires_at, created_at
`;

const REVOKE_CHECKIN_QR_TOKEN_BY_ID_SQL = `
  UPDATE portal_checkin_qr_tokens
  SET revoked_at = COALESCE(revoked_at, NOW())
  WHERE id = $1::uuid AND owner_user_id = $2::uuid
  RETURNING id
`;

const SELECT_CHECKIN_QR_TOKEN_WITH_OWNER_SQL = `
  SELECT t.id, t.token_code, t.owner_user_id, t.selected_user_pet_id,
         t.share_cross_clinic_summary, t.expires_at, t.revoked_at,
         u.full_name AS owner_full_name, u.email AS owner_email,
         u.phone AS owner_phone, u.phone_normalized AS owner_phone_normalized,
         u.email_verified_at, u.phone_verified_at, u.is_active AS owner_is_active
  FROM portal_checkin_qr_tokens t
  JOIN users u ON u.id = t.owner_user_id
  WHERE t.token_code = $1
  LIMIT 1
`;

const TOUCH_CHECKIN_QR_SCANNED_SQL = `
  UPDATE portal_checkin_qr_tokens
  SET last_scanned_at = NOW(), last_scanned_organization_id = $2::uuid
  WHERE id = $1::uuid
`;

const SELECT_USER_PET_VACCINES_BATCH_SQL = `
  SELECT id, user_pet_id, owner_user_id, record_kind, vaccine_name,
         administered_at, next_due_date, clinic_or_vet_note, book_photo_url, notes,
         created_at, updated_at
  FROM user_pet_vaccine_logs
  WHERE owner_user_id = $1::uuid AND user_pet_id = ANY($2::uuid[])
  ORDER BY administered_at DESC, created_at DESC
`;

const FIND_EXISTING_CUSTOMER_FOR_QR_SQL = `
  SELECT id, code, full_name, email, phone, portal_user_id
  FROM customers
  WHERE organization_id = $1::uuid
    AND deleted_at IS NULL
    AND is_pseudonymized = false
    AND (
      portal_user_id = $2::uuid
      OR (
        portal_user_id IS NULL
        AND (
          ($3::text IS NOT NULL AND email IS NOT NULL AND LOWER(email) = LOWER($3::text))
          OR ($4::text IS NOT NULL AND phone_normalized = $4::text)
        )
      )
    )
  ORDER BY (portal_user_id = $2::uuid) DESC, created_at ASC
  LIMIT 1
`;

const FIND_EXISTING_CUSTOMER_FOR_QR_LOCK_SQL = `${FIND_EXISTING_CUSTOMER_FOR_QR_SQL} FOR UPDATE`;

const LINK_EXISTING_CUSTOMER_PORTAL_USER_SQL = `
  UPDATE customers
  SET portal_user_id = $3::uuid, updated_at = NOW()
  WHERE organization_id = $1::uuid AND id = $2::uuid AND portal_user_id IS NULL
`;

const INSERT_CUSTOMER_FROM_QR_SQL = `
  INSERT INTO customers (
    id, organization_id, portal_user_id, code, full_name, email, phone,
    is_active, is_pseudonymized, loyalty_points_balance, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, $2::uuid, $3, $4, $5, $6,
    true, false, 0, NOW(), NOW()
  )
  RETURNING id, code
`;

const SELECT_CLINIC_PETS_BY_USER_PET_IDS_IN_ORG_SQL = `
  SELECT id, user_pet_id
  FROM pets
  WHERE organization_id = $1::uuid
    AND user_pet_id = ANY($2::uuid[])
    AND deleted_at IS NULL
`;

const FIND_MATCHING_CLINIC_PET_FOR_QR_SQL = `
  SELECT p.id, p.name, p.user_pet_id
  FROM pets p
  LEFT JOIN pet_owners po
    ON po.organization_id = p.organization_id
   AND po.pet_id = p.id
   AND po.customer_id = $2::uuid
   AND po.valid_until IS NULL
  JOIN species s ON s.id = p.species_id
  WHERE p.organization_id = $1::uuid
    AND p.deleted_at IS NULL
    AND (
      p.user_pet_id = $3::uuid
      OR (
        po.id IS NOT NULL
        AND p.user_pet_id IS NULL
        AND (
          ($4::text IS NOT NULL AND p.microchip_no IS NOT NULL AND LOWER(p.microchip_no) = LOWER($4::text))
          OR (LOWER(p.name) = LOWER($5::text) AND UPPER(s.code) = UPPER($6::text))
        )
      )
    )
  ORDER BY (p.user_pet_id = $3::uuid) DESC, p.created_at ASC
  LIMIT 1
`;

const LINK_CLINIC_PET_USER_PET_ID_SQL = `
  UPDATE pets
  SET user_pet_id = $3::uuid, updated_at = NOW()
  WHERE organization_id = $1::uuid AND id = $2::uuid AND user_pet_id IS NULL
`;

const CHECK_MICROCHIP_EXISTS_IN_ORG_SQL = `
  SELECT id
  FROM pets
  WHERE organization_id = $1::uuid AND microchip_no = $2 AND deleted_at IS NULL
  LIMIT 1
`;

const RESOLVE_SPECIES_ID_SQL = `
  SELECT id
  FROM species
  WHERE UPPER(code) = UPPER($1) OR LOWER(name) LIKE '%' || LOWER($2) || '%'
  ORDER BY (UPPER(code) = UPPER($1)) DESC, is_active DESC
  LIMIT 1
`;

const FALLBACK_SPECIES_ID_SQL = `SELECT id FROM species ORDER BY code ASC LIMIT 1`;

const RESOLVE_BREED_ID_SQL = `
  SELECT id
  FROM breeds
  WHERE species_id = $1::uuid AND LOWER(name) = LOWER($2) AND is_active = true
  LIMIT 1
`;

const INSERT_PET_FROM_QR_SQL = `
  INSERT INTO pets (
    id, organization_id, species_id, breed_id, name, gender,
    is_neutered, birth_date, microchip_no, color, user_pet_id,
    created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4, $5::"PetGender",
    $6, $7::date, $8, $9, $10::uuid,
    NOW(), NOW()
  )
  RETURNING id, name
`;

const CHECK_ACTIVE_PET_OWNER_SQL = `
  SELECT id
  FROM pet_owners
  WHERE organization_id = $1::uuid
    AND pet_id = $2::uuid
    AND customer_id = $3::uuid
    AND valid_until IS NULL
  LIMIT 1
`;

const INSERT_PET_OWNER_FROM_QR_SQL = `
  INSERT INTO pet_owners (
    id, organization_id, pet_id, customer_id, relationship, is_primary,
    valid_from, created_at, updated_at
  )
  VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, 'OWNER', true, NOW(), NOW(), NOW())
`;

const INSERT_OWNER_REPORTED_WEIGHT_SQL = `
  INSERT INTO pet_weight_records (
    id, organization_id, pet_id, encounter_id, weight_kg,
    provenance, recorded_by_user_id, measured_at, created_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, $2::uuid, NULL, $3::numeric(10,4),
    'OWNER_REPORTED'::"DataProvenance", $4::uuid, COALESCE($5::timestamptz, NOW()), NOW()
  )
`;

const SELECT_BRANCH_TIMEZONE_SQL = `
  SELECT timezone
  FROM branches
  WHERE id = $1::uuid AND organization_id = $2::uuid
  LIMIT 1
`;

const SELECT_SERVICE_CATEGORY_SQL = `
  SELECT category::text AS category
  FROM services
  WHERE id = $1::uuid AND organization_id = $2::uuid AND deleted_at IS NULL
  LIMIT 1
`;

const INSERT_QR_QUEUE_TICKET_SQL = `
  INSERT INTO queue_tickets (
    id, organization_id, branch_id, pet_id, appointment_id, queue_date,
    ticket_number, service_type, priority, status, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, NULL, $4::date,
    $5, $6, 0, 'WAITING'::"QueueStatus", NOW(), NOW()
  )
  RETURNING id, branch_id, pet_id, queue_date, ticket_number, service_type, status::text AS status, created_at
`;

// UU PDP: Hanya alergi aktif & vaksinasi yang dibagikan ke pemilik (tanpa SOAP/diagnosis/tagihan)
const SELECT_CROSS_CLINIC_ALLERGIES_SQL = `
  SELECT DISTINCT ON (pa.id)
         p.id AS clinic_pet_id, p.user_pet_id, p.name AS pet_name,
         pa.allergen_name, pa.allergen_category, pa.reaction,
         pa.severity::text AS severity, pa.notes
  FROM pet_owners po
  JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
  JOIN pet_allergies pa ON pa.pet_id = p.id AND pa.organization_id = p.organization_id
  WHERE po.organization_id = $1::uuid
    AND po.customer_id = ANY($2::uuid[])
    AND po.valid_until IS NULL
    AND p.deleted_at IS NULL
    AND pa.is_active = true
  ORDER BY pa.id, pa.severity DESC
  LIMIT 100
`;

const SELECT_CROSS_CLINIC_VACCINATIONS_SQL = `
  SELECT DISTINCT ON (vr.id)
         p.id AS clinic_pet_id, p.user_pet_id, p.name AS pet_name,
         vr.vaccine_name, vr.manufacturer, vr.batch_number,
         vr.administered_at, vr.next_due_date
  FROM pet_owners po
  JOIN pets p ON p.id = po.pet_id AND p.organization_id = po.organization_id
  JOIN vaccination_records vr ON vr.pet_id = p.id AND vr.organization_id = p.organization_id
  WHERE po.organization_id = $1::uuid
    AND po.customer_id = ANY($2::uuid[])
    AND po.valid_until IS NULL
    AND p.deleted_at IS NULL
    AND vr.is_shared_with_customer = true
  ORDER BY vr.id, vr.administered_at DESC
  LIMIT 150
`;

export function extractCheckinTokenCode(raw: string): string {
  const trimmed = raw.trim();
  const match = /(PCO-CHK-[A-Z0-9]{6,20})/i.exec(trimmed);
  if (match && match[1]) {
    return match[1].toUpperCase();
  }
  return trimmed.toUpperCase();
}

export function generateCheckinTokenCode(): string {
  const bytes = crypto.randomBytes(QR_CODE_RANDOM_LEN);
  let suffix = '';
  for (let i = 0; i < QR_CODE_RANDOM_LEN; i += 1) {
    suffix += QR_CODE_ALPHABET[bytes[i]! % QR_CODE_ALPHABET.length]!;
  }
  return `PCO-CHK-${suffix}`;
}

@Injectable()
export class PortalCheckinQrService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly sequences: DocumentSequenceService,
    private readonly audit: AuditService,
  ) {}

  async createToken(
    auth: AuthContext,
    dto: CreateCheckinQrDto,
    correlationId?: string,
  ): Promise<PortalCheckinQrTokenView> {
    const selectedPetId = dto.selected_user_pet_id ?? null;
    if (selectedPetId) {
      const petRes = await this.prisma.queryGlobal<{ id: string }>(PERSONAL_PETS_SELECT_BY_ID_SQL, [
        selectedPetId,
        auth.userId,
      ]);
      if (!petRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Profil anabul pribadi yang dipilih tidak ditemukan.',
        });
      }
    }

    const configuredTtl = Number(this.config.get('QR_CHECKIN_TOKEN_TTL_SECONDS'));
    const ttlSeconds =
      Number.isFinite(configuredTtl) && configuredTtl >= 60 && configuredTtl <= 3600
        ? Math.trunc(configuredTtl)
        : DEFAULT_QR_TTL_SECONDS;
    const shareCrossClinic = Boolean(dto.share_cross_clinic_summary);

    let createdRow: {
      id: string;
      token_code: string;
      selected_user_pet_id: string | null;
      share_cross_clinic_summary: boolean;
      expires_at: Date;
    } | null = null;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const tokenCode = generateCheckinTokenCode();
      try {
        createdRow = await this.prisma.withGlobalTransaction(async (client) => {
          await client.query(REVOKE_ACTIVE_QR_TOKENS_FOR_USER_SQL, [auth.userId]);
          const ins = await client.query<{
            id: string;
            token_code: string;
            selected_user_pet_id: string | null;
            share_cross_clinic_summary: boolean;
            expires_at: Date;
          }>(INSERT_CHECKIN_QR_TOKEN_SQL, [
            tokenCode,
            auth.userId,
            selectedPetId,
            shareCrossClinic,
            ttlSeconds,
          ]);
          return ins.rows[0]!;
        });
        break;
      } catch (err) {
        if (isPgUniqueViolation(err) && attempt < 4) {
          continue;
        }
        throw err;
      }
    }

    if (!createdRow) {
      throw new DomainException({
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        code: 'INTERNAL_ERROR',
        message: 'Gagal membuat token QR check-in. Silakan coba lagi.',
      });
    }

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'PORTAL_CHECKIN_QR_GENERATED',
      resourceType: 'PortalCheckinQrToken',
      resourceId: createdRow.id,
      outcome: 'SUCCESS',
      correlationId,
      metadata: {
        selected_user_pet_id: selectedPetId,
        share_cross_clinic_summary: shareCrossClinic,
        ttl_seconds: ttlSeconds,
      },
    });

    return {
      id: createdRow.id,
      token_code: createdRow.token_code,
      selected_user_pet_id: createdRow.selected_user_pet_id,
      share_cross_clinic_summary: createdRow.share_cross_clinic_summary,
      expires_at: createdRow.expires_at.toISOString(),
      ttl_seconds: ttlSeconds,
      qr_payload: `pawsnora:checkin:${createdRow.token_code}`,
    };
  }

  async revokeToken(
    auth: AuthContext,
    tokenId: string,
    correlationId?: string,
  ): Promise<{ revoked: true; id: string }> {
    const res = await this.prisma.queryGlobal<{ id: string }>(REVOKE_CHECKIN_QR_TOKEN_BY_ID_SQL, [
      tokenId,
      auth.userId,
    ]);
    if (!res.rows[0]) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Token QR check-in tidak ditemukan.',
      });
    }

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'PORTAL_CHECKIN_QR_REVOKED',
      resourceType: 'PortalCheckinQrToken',
      resourceId: tokenId,
      outcome: 'SUCCESS',
      correlationId,
    });

    return { revoked: true, id: tokenId };
  }

  async resolveForClinicStaff(
    auth: AuthContext,
    dto: ResolveCheckinQrDto,
    correlationId?: string,
  ): Promise<ResolveCheckinQrView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const token = await this.loadAndValidateActiveToken(dto.token_code);

    await this.prisma.queryGlobal(TOUCH_CHECKIN_QR_SCANNED_SQL, [token.id, orgId]);
    await this.audit.recordBestEffort({
      organizationId: orgId,
      branchId,
      actorUserId: auth.userId,
      action: 'PORTAL_CHECKIN_QR_SCANNED',
      resourceType: 'PortalCheckinQrToken',
      resourceId: token.id,
      outcome: 'SUCCESS',
      correlationId,
      metadata: {
        owner_user_id: token.owner_user_id,
        share_cross_clinic_summary: token.share_cross_clinic_summary,
      },
    });

    const userPetsRes = await this.prisma.queryGlobal<UserPetDbRow>(
      PERSONAL_PETS_LIST_BY_OWNER_SQL,
      [token.owner_user_id],
    );
    const userPets = userPetsRes.rows;
    const userPetIds = userPets.map((up) => up.id);

    const vaccinesByPet = new Map<string, PortalPersonalPetVaccineLogView[]>();
    if (userPetIds.length > 0) {
      const vacRes = await this.prisma.queryGlobal<UserPetVaccineLogDbRow>(
        SELECT_USER_PET_VACCINES_BATCH_SQL,
        [token.owner_user_id, userPetIds],
      );
      for (const v of vacRes.rows) {
        const list = vaccinesByPet.get(v.user_pet_id) ?? [];
        list.push({
          id: v.id,
          user_pet_id: v.user_pet_id,
          record_kind: v.record_kind as PersonalPetCareKind,
          vaccine_name: v.vaccine_name,
          administered_at: formatDateOnly(v.administered_at),
          next_due_date: formatDateOnly(v.next_due_date),
          clinic_or_vet_note: v.clinic_or_vet_note,
          book_photo_url: v.book_photo_url,
          notes: v.notes,
          source: 'SELF_RECORDED',
          is_official_certificate_eligible: false,
          created_at: v.created_at.toISOString(),
          updated_at: v.updated_at.toISOString(),
        });
        vaccinesByPet.set(v.user_pet_id, list);
      }
    }

    const ownerPhoneNormalized =
      token.owner_phone_normalized ?? normalizeIndonesianPhone(token.owner_phone);

    const { existingCustomer, clinicPetIdByUserPetId } = await this.prisma.withTenantTransaction(
      orgId,
      async (client) => {
        const custRes = await client.query<{
          id: string;
          code: string;
          full_name: string;
          email: string | null;
          phone: string | null;
          portal_user_id: string | null;
        }>(FIND_EXISTING_CUSTOMER_FOR_QR_SQL, [
          orgId,
          token.owner_user_id,
          token.owner_email,
          ownerPhoneNormalized,
        ]);
        const cust = custRes.rows[0];

        const existingMap = new Map<string, string>();
        if (userPetIds.length > 0) {
          const petRes = await client.query<{ id: string; user_pet_id: string }>(
            SELECT_CLINIC_PETS_BY_USER_PET_IDS_IN_ORG_SQL,
            [orgId, userPetIds],
          );
          for (const row of petRes.rows) {
            existingMap.set(row.user_pet_id, row.id);
          }
        }

        const existingCustomerView: ResolveCheckinQrExistingCustomerView | null = cust
          ? {
              id: cust.id,
              code: cust.code,
              full_name: cust.full_name,
              email: cust.email,
              phone: cust.phone,
              is_portal_linked: cust.portal_user_id === token.owner_user_id,
            }
          : null;

        return {
          existingCustomer: existingCustomerView,
          clinicPetIdByUserPetId: existingMap,
        };
      },
    );

    // UU PDP Opt-In: Hanya muat ringkasan alergi & vaksin terverifikasi lintas-klinik bila pemilik opt-in!
    const crossClinicSummary = token.share_cross_clinic_summary
      ? await this.loadCrossClinicVerifiedSummary(token, orgId)
      : {
          shared: false,
          verified_allergies: [] as ResolveCheckinQrCrossClinicAllergy[],
          verified_vaccinations: [] as ResolveCheckinQrCrossClinicVaccination[],
        };

    const personalPetsView: ResolveCheckinQrPetView[] = userPets
      .map((up) => {
        const existingClinicPetId = clinicPetIdByUserPetId.get(up.id) ?? null;
        const petNameLower = up.name.trim().toLowerCase();
        const perPetCrossSummary = token.share_cross_clinic_summary
          ? {
              allergies: crossClinicSummary.verified_allergies.filter(
                (a) =>
                  a.user_pet_id === up.id ||
                  (a.user_pet_id === null && a.pet_name.trim().toLowerCase() === petNameLower),
              ),
              vaccinations: crossClinicSummary.verified_vaccinations.filter(
                (v) =>
                  v.user_pet_id === up.id ||
                  (v.user_pet_id === null && v.pet_name.trim().toLowerCase() === petNameLower),
              ),
            }
          : null;

        return {
          id: up.id,
          user_pet_id: up.id,
          name: up.name,
          species_code: up.species_code,
          species_label: up.species_label,
          breed_name: up.breed_name,
          gender: up.gender,
          is_neutered: up.is_neutered,
          birth_date: formatDateOnly(up.birth_date),
          color: up.color,
          microchip_no: up.microchip_no,
          photo_url: up.photo_url,
          allergies_note: up.allergies_note,
          temperament_note: up.temperament_note,
          latest_weight_kg: up.latest_weight_kg,
          latest_weight_measured_at: up.latest_weight_measured_at
            ? up.latest_weight_measured_at.toISOString()
            : null,
          is_preselected: token.selected_user_pet_id === up.id,
          existing_clinic_pet_id: existingClinicPetId,
          already_registered: Boolean(existingClinicPetId),
          self_vaccines: vaccinesByPet.get(up.id) ?? [],
          cross_clinic_summary: perPetCrossSummary,
        };
      })
      .sort((a, b) => Number(b.is_preselected) - Number(a.is_preselected));

    return {
      token_id: token.id,
      token_code: token.token_code,
      expires_at: token.expires_at.toISOString(),
      selected_user_pet_id: token.selected_user_pet_id,
      share_cross_clinic_summary: token.share_cross_clinic_summary,
      owner: {
        user_id: token.owner_user_id,
        full_name: token.owner_full_name,
        email: token.owner_email,
        phone: token.owner_phone,
        phone_normalized: ownerPhoneNormalized,
        email_verified: Boolean(token.email_verified_at),
        phone_verified: Boolean(token.phone_verified_at),
      },
      existing_customer: existingCustomer,
      pets: personalPetsView,
      personal_pets: personalPetsView,
      cross_clinic_summary: crossClinicSummary,
    };
  }

  async registerAtClinic(
    auth: AuthContext,
    dto: RegisterCheckinQrDto,
    correlationId?: string,
  ): Promise<RegisterCheckinQrResultView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const token = await this.loadAndValidateActiveToken(dto.token_code);

    const allUserPetsRes = await this.prisma.queryGlobal<UserPetDbRow>(
      PERSONAL_PETS_LIST_BY_OWNER_SQL,
      [token.owner_user_id],
    );
    const petById = new Map(allUserPetsRes.rows.map((p) => [p.id, p]));

    let targetPets: UserPetDbRow[] = [];
    if (dto.selected_user_pet_ids && dto.selected_user_pet_ids.length > 0) {
      const uniqueIds = [...new Set(dto.selected_user_pet_ids)];
      for (const pid of uniqueIds) {
        const found = petById.get(pid);
        if (!found) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Salah satu profil anabul yang dipilih tidak ditemukan milik pemilik QR.',
          });
        }
        targetPets.push(found);
      }
    } else if (token.selected_user_pet_id && petById.has(token.selected_user_pet_id)) {
      targetPets = [petById.get(token.selected_user_pet_id)!];
    } else {
      targetPets = allUserPetsRes.rows;
    }

    const ownerPhoneNormalized =
      token.owner_phone_normalized ?? normalizeIndonesianPhone(token.owner_phone);

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      // 1. Temukan atau buat customer dengan portal_user_id otomatis tertaut
      const existingCustRes = await client.query<{
        id: string;
        code: string;
        portal_user_id: string | null;
      }>(FIND_EXISTING_CUSTOMER_FOR_QR_LOCK_SQL, [
        orgId,
        token.owner_user_id,
        token.owner_email,
        ownerPhoneNormalized,
      ]);

      let customerId: string;
      let customerCode: string;
      let customerCreated = false;

      if (existingCustRes.rows[0]) {
        customerId = existingCustRes.rows[0].id;
        customerCode = existingCustRes.rows[0].code;
        if (!existingCustRes.rows[0].portal_user_id) {
          await client.query(LINK_EXISTING_CUSTOMER_PORTAL_USER_SQL, [
            orgId,
            customerId,
            token.owner_user_id,
          ]);
        }
      } else {
        const seq = await this.sequences.nextInTx(client, {
          organizationId: orgId,
          branchId: null,
          documentType: CUSTOMER_DOC_TYPE,
          periodKey: this.sequences.currentYearMonthPeriod(),
          prefix: CUSTOMER_CODE_PREFIX,
        });
        const createdCust = await client.query<{ id: string; code: string }>(
          INSERT_CUSTOMER_FROM_QR_SQL,
          [
            orgId,
            token.owner_user_id,
            seq.formattedCode,
            token.owner_full_name,
            token.owner_email.trim().toLowerCase(),
            ownerPhoneNormalized ?? token.owner_phone,
          ],
        );
        customerId = createdCust.rows[0]!.id;
        customerCode = createdCust.rows[0]!.code;
        customerCreated = true;
      }

      // 2. Temukan atau buat pets + pet_owners + salin berat badan awal
      const registeredPets: RegisterCheckinQrPetResult[] = [];
      for (const up of targetPets) {
        const existingPetRes = await client.query<{
          id: string;
          name: string;
          user_pet_id: string | null;
        }>(FIND_MATCHING_CLINIC_PET_FOR_QR_SQL, [
          orgId,
          customerId,
          up.id,
          up.microchip_no?.trim() || null,
          up.name.trim(),
          up.species_code,
        ]);

        let clinicPetId: string;
        let petCreated = false;
        let weightCopied = false;

        if (existingPetRes.rows[0]) {
          clinicPetId = existingPetRes.rows[0].id;
          if (!existingPetRes.rows[0].user_pet_id) {
            await client.query(LINK_CLINIC_PET_USER_PET_ID_SQL, [orgId, clinicPetId, up.id]);
          }
          const ownerLink = await client.query<{ id: string }>(CHECK_ACTIVE_PET_OWNER_SQL, [
            orgId,
            clinicPetId,
            customerId,
          ]);
          if (!ownerLink.rows[0]) {
            await client.query(INSERT_PET_OWNER_FROM_QR_SQL, [orgId, clinicPetId, customerId]);
          }
        } else {
          const speciesId = await this.resolveSpeciesIdInTx(client, up.species_code, up.species_label);
          const breedId = up.breed_name
            ? await this.resolveBreedIdInTx(client, speciesId, up.breed_name)
            : null;

          let safeMicrochip = up.microchip_no?.trim() || null;
          if (safeMicrochip) {
            const chipExists = await client.query<{ id: string }>(
              CHECK_MICROCHIP_EXISTS_IN_ORG_SQL,
              [orgId, safeMicrochip],
            );
            if (chipExists.rows[0]) {
              safeMicrochip = null;
            }
          }

          const createdPet = await client.query<{ id: string; name: string }>(
            INSERT_PET_FROM_QR_SQL,
            [
              orgId,
              speciesId,
              breedId,
              up.name.trim(),
              up.gender,
              up.is_neutered,
              formatDateOnly(up.birth_date),
              safeMicrochip,
              up.color,
              up.id,
            ],
          );
          clinicPetId = createdPet.rows[0]!.id;
          petCreated = true;

          await client.query(INSERT_PET_OWNER_FROM_QR_SQL, [orgId, clinicPetId, customerId]);

          if (up.latest_weight_kg && Number(up.latest_weight_kg) > 0) {
            await client.query(INSERT_OWNER_REPORTED_WEIGHT_SQL, [
              orgId,
              clinicPetId,
              Number(up.latest_weight_kg).toFixed(4),
              auth.userId,
              up.latest_weight_measured_at ? up.latest_weight_measured_at.toISOString() : null,
            ]);
            weightCopied = true;
          }
        }

        registeredPets.push({
          user_pet_id: up.id,
          clinic_pet_id: clinicPetId,
          pet_id: clinicPetId,
          name: up.name,
          created: petCreated,
          weight_copied: weightCopied,
        });
      }

      // 3. Opsional: buat tiket antrean WAITING langsung pada cabang aktif
      let queueTicket: RegisterCheckinQrQueueTicketView | null = null;
      if (dto.create_queue_ticket && registeredPets.length > 0) {
        const primaryPet = registeredPets[0]!;
        const queueDate = await this.resolveBranchTodayInTx(client, orgId, branchId);
        const serviceType = await this.resolveQueueServiceTypeInTx(client, orgId, dto.service_id);
        const prefix = QUEUE_PREFIX_MAP[serviceType] ?? 'WLK';
        const qSeq = await this.sequences.nextInTx(client, {
          organizationId: orgId,
          branchId,
          documentType: `QUEUE_${serviceType}`,
          periodKey: queueDate.replaceAll('-', ''),
          prefix,
          padLength: 3,
        });
        const ticketNumber = `${prefix}-${String(qSeq.sequenceNumber).padStart(3, '0')}`;

        const qRes = await client.query<{
          id: string;
          branch_id: string;
          pet_id: string;
          queue_date: Date;
          ticket_number: string;
          service_type: string;
          status: string;
          created_at: Date;
        }>(INSERT_QR_QUEUE_TICKET_SQL, [
          orgId,
          branchId,
          primaryPet.clinic_pet_id,
          queueDate,
          ticketNumber,
          serviceType,
        ]);
        const qRow = qRes.rows[0]!;
        queueTicket = {
          id: qRow.id,
          branch_id: qRow.branch_id,
          pet_id: qRow.pet_id,
          pet_name: primaryPet.name,
          queue_date: formatDateOnly(qRow.queue_date),
          ticket_number: qRow.ticket_number,
          service_type: qRow.service_type,
          status: qRow.status,
          created_at: qRow.created_at.toISOString(),
        };
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'PORTAL_CHECKIN_QR_REGISTERED',
        resourceType: 'Customer',
        resourceId: customerId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          token_id: token.id,
          owner_user_id: token.owner_user_id,
          customer_created: customerCreated,
          pets_count: registeredPets.length,
          queue_ticket_id: queueTicket?.id ?? null,
          service_id: dto.service_id ?? null,
          queue_notes: dto.queue_notes?.trim() || null,
        },
      });

      return {
        customer_id: customerId,
        customer_code: customerCode,
        customer_created: customerCreated,
        pets: registeredPets,
        queue_ticket: queueTicket,
      };
    });

    await this.prisma.queryGlobal(TOUCH_CHECKIN_QR_SCANNED_SQL, [token.id, orgId]);
    return result;
  }

  private async loadAndValidateActiveToken(rawTokenCode: string): Promise<QrTokenWithOwnerRow> {
    const tokenCode = extractCheckinTokenCode(rawTokenCode);
    const res = await this.prisma.queryGlobal<QrTokenWithOwnerRow>(
      SELECT_CHECKIN_QR_TOKEN_WITH_OWNER_SQL,
      [tokenCode],
    );
    const token = res.rows[0];
    if (!token) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kode QR check-in tidak ditemukan atau tidak valid.',
      });
    }
    if (token.revoked_at !== null) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        details: [{ field: 'token_code', code: 'QR_TOKEN_REVOKED' }],
        message: 'Kode QR check-in ini telah dibatalkan oleh pemilik hewan.',
      });
    }
    if (token.expires_at.getTime() <= Date.now()) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        details: [{ field: 'token_code', code: 'QR_TOKEN_EXPIRED' }],
        message: 'Kode QR check-in sudah kedaluwarsa (batas 10 menit). Minta pemilik membuat QR baru.',
      });
    }
    if (!token.owner_is_active) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Akun pemilik hewan tidak aktif.',
      });
    }
    return token;
  }

  /**
   * Memuat ringkasan medis baca-saja lintas klinik (HANYA alergi aktif & vaksinasi terverifikasi,
   * TANPA catatan SOAP, diagnosis, resep, maupun faktur) hanya saat pemilik memilih opt-in.
   */
  private async loadCrossClinicVerifiedSummary(
    token: QrTokenWithOwnerRow,
    currentOrgId: string,
  ): Promise<{
    shared: boolean;
    verified_allergies: ResolveCheckinQrCrossClinicAllergy[];
    verified_vaccinations: ResolveCheckinQrCrossClinicVaccination[];
  }> {
    const ownerPhoneNorm =
      token.owner_phone_normalized ?? normalizeIndonesianPhone(token.owner_phone);

    const linkedCustomers = await this.prisma.withPortalUserTransaction(
      {
        userId: token.owner_user_id,
        email: token.email_verified_at ? token.owner_email : null,
        phone: token.phone_verified_at ? ownerPhoneNorm : null,
      },
      async (client) => {
        const res = await client.query<{
          organization_id: string;
          organization_name: string;
          customer_id: string;
        }>(PORTAL_SELECT_LINKED_CUSTOMERS_SQL);
        return res.rows;
      },
    );

    const otherOrgGroups = new Map<string, { clinicName: string; customerIds: string[] }>();
    for (const row of linkedCustomers) {
      if (row.organization_id === currentOrgId) continue;
      let group = otherOrgGroups.get(row.organization_id);
      if (!group) {
        group = { clinicName: row.organization_name, customerIds: [] };
        otherOrgGroups.set(row.organization_id, group);
      }
      if (!group.customerIds.includes(row.customer_id)) {
        group.customerIds.push(row.customer_id);
      }
    }

    const verifiedAllergies: ResolveCheckinQrCrossClinicAllergy[] = [];
    const verifiedVaccinations: ResolveCheckinQrCrossClinicVaccination[] = [];

    for (const [otherOrgId, group] of otherOrgGroups.entries()) {
      await this.prisma.withTenantTransaction(otherOrgId, async (client) => {
        const [allergyRes, vacRes] = await Promise.all([
          client.query<{
            clinic_pet_id: string;
            user_pet_id: string | null;
            pet_name: string;
            allergen_name: string;
            allergen_category: string | null;
            reaction: string | null;
            severity: string;
            notes: string | null;
          }>(SELECT_CROSS_CLINIC_ALLERGIES_SQL, [otherOrgId, group.customerIds]),
          client.query<{
            clinic_pet_id: string;
            user_pet_id: string | null;
            pet_name: string;
            vaccine_name: string;
            manufacturer: string | null;
            batch_number: string | null;
            administered_at: Date;
            next_due_date: Date | null;
          }>(SELECT_CROSS_CLINIC_VACCINATIONS_SQL, [otherOrgId, group.customerIds]),
        ]);

        for (const a of allergyRes.rows) {
          verifiedAllergies.push({
            organization_id: otherOrgId,
            clinic_name: group.clinicName,
            clinic_pet_id: a.clinic_pet_id,
            user_pet_id: a.user_pet_id,
            pet_name: a.pet_name,
            allergen_name: a.allergen_name,
            allergen_category: a.allergen_category,
            reaction: a.reaction,
            severity: a.severity,
            notes: a.notes,
          });
        }

        for (const v of vacRes.rows) {
          verifiedVaccinations.push({
            organization_id: otherOrgId,
            clinic_name: group.clinicName,
            clinic_pet_id: v.clinic_pet_id,
            user_pet_id: v.user_pet_id,
            pet_name: v.pet_name,
            vaccine_name: v.vaccine_name,
            manufacturer: v.manufacturer,
            batch_number: v.batch_number,
            administered_at: v.administered_at.toISOString(),
            next_due_date: formatDateOnly(v.next_due_date),
            source: 'CLINIC_VERIFIED',
          });
        }
      });
    }

    verifiedVaccinations.sort(
      (a, b) => new Date(b.administered_at).getTime() - new Date(a.administered_at).getTime(),
    );

    return {
      shared: true,
      verified_allergies: verifiedAllergies,
      verified_vaccinations: verifiedVaccinations,
    };
  }

  private async resolveSpeciesIdInTx(
    client: PoolClient,
    speciesCode: string,
    speciesLabel: string,
  ): Promise<string> {
    const res = await client.query<{ id: string }>(RESOLVE_SPECIES_ID_SQL, [
      speciesCode,
      speciesLabel,
    ]);
    if (res.rows[0]?.id) {
      return res.rows[0].id;
    }
    const fallback = await client.query<{ id: string }>(FALLBACK_SPECIES_ID_SQL);
    if (!fallback.rows[0]?.id) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Katalog spesies klinik belum tersedia.',
      });
    }
    return fallback.rows[0].id;
  }

  private async resolveBreedIdInTx(
    client: PoolClient,
    speciesId: string,
    breedName: string,
  ): Promise<string | null> {
    const res = await client.query<{ id: string }>(RESOLVE_BREED_ID_SQL, [
      speciesId,
      breedName.trim(),
    ]);
    return res.rows[0]?.id ?? null;
  }

  private async resolveBranchTodayInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
  ): Promise<string> {
    const res = await client.query<{ timezone: string | null }>(SELECT_BRANCH_TIMEZONE_SQL, [
      branchId,
      orgId,
    ]);
    const tz = res.rows[0]?.timezone || 'Asia/Jakarta';
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
    } catch {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    }
  }

  private async resolveQueueServiceTypeInTx(
    client: PoolClient,
    orgId: string,
    serviceId?: string | null,
  ): Promise<'WALK_IN' | 'CLINICAL' | 'GROOMING' | 'PHARMACY'> {
    if (!serviceId) {
      return 'WALK_IN';
    }
    const res = await client.query<{ category: string }>(SELECT_SERVICE_CATEGORY_SQL, [
      serviceId,
      orgId,
    ]);
    const cat = res.rows[0]?.category?.toUpperCase() ?? '';
    if (cat === 'GROOMING') return 'GROOMING';
    if (cat === 'PHARMACY') return 'PHARMACY';
    if (cat === 'CONSULTATION' || cat === 'VACCINATION' || cat === 'SURGERY' || cat === 'CLINICAL') {
      return 'CLINICAL';
    }
    return 'WALK_IN';
  }
}
