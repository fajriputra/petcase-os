import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  paginateArray,
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { formatDateOnly } from '../../common/utils/format.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CLINICAL_OWNER_RESOURCE_TYPES } from '../files/files.constants';
import { FilesService } from '../files/files.service';
import { TIMELINE_EVENT_TYPES } from './patients.constants';

const ALLOWED_PET_PHOTO_MIMES = new Set<string>(['image/jpeg', 'image/png', 'image/webp']);
import type {
  AddPetOwnerDto,
  CreatePetAllergyDto,
  CreatePetConditionDto,
  CreatePetDto,
  CreatePetIdentificationDto,
  CreatePetWeightDto,
  LinkPetPhotoDto,
  ListPetSubResourceQueryDto,
  ListPetsQueryDto,
  PetTimelineQueryDto,
  UpdatePetAllergyDto,
  UpdatePetConditionDto,
  UpdatePetDto,
  UpdatePetOwnerDto,
} from './patients.dto';
import type {
  AddOwnerQueryRow,
  AddOwnerQueryRow2,
  CreateQueryRow,
  CreateWeightQueryRow,
  GetByIdQueryRow,
  GetByIdQueryRow2,
  GetByIdQueryRow3,
  GetByIdQueryRow4,
  GetByIdQueryRow5,
  GetByIdQueryRow6,
  GetByIdQueryRow7,
  GetTimelineQueryRow,
  GetTimelineQueryRow2,
  GetTimelineQueryRow3,
  GetTimelineQueryRow4,
  GetTimelineQueryRow5,
  GetTimelineQueryRow6,
  ListQueryRow,
  ListVaccinationsQueryRow,
  PetAllergyView,
  PetConditionView,
  PetDetailView,
  PetIdentificationView,
  PetListResponse,
  PetOwnerView,
  PetPhotoView,
  PetSummaryView,
  PetVaccinationView,
  PetWeightView,
  TimelineEntryView,
  UpdateOwnerQueryRow,
  UpdateOwnerQueryRow2,
  UpdateOwnerQueryRow3,
} from './patients.types';
import {
  ADD_OWNER_INSERT_PET_OWNERS_SQL,
  ADD_OWNER_SELECT_CUSTOMERS_SQL,
  ADD_OWNER_UPDATE_PET_OWNERS_SQL,
  ASSERT_PET_EXISTS_IN_TX_SELECT_PETS_SQL,
  CREATE_ALLERGY_INSERT_PET_ALLERGIES_SQL,
  CREATE_CONDITION_INSERT_PET_CONDITIONS_SQL,
  CREATE_IDENTIFICATION_INSERT_PET_IDENTIFICATIONS_SQL,
  CREATE_INSERT_PETS_SQL,
  CREATE_INSERT_PET_OWNERS_SQL,
  CREATE_SELECT_BREEDS_SQL,
  CREATE_SELECT_CUSTOMERS_SQL,
  CREATE_SELECT_SPECIES_SQL,
  CREATE_WEIGHT_INSERT_PET_WEIGHT_RECORDS_SQL,
  GET_BY_ID_SELECT_PETS_SQL,
  GET_BY_ID_SELECT_PET_ALLERGIES_SQL,
  GET_BY_ID_SELECT_PET_CONDITIONS_SQL,
  GET_BY_ID_SELECT_PET_IDENTIFICATIONS_SQL,
  GET_BY_ID_SELECT_PET_OWNERS_SQL,
  GET_BY_ID_SELECT_PET_PHOTOS_SQL,
  GET_BY_ID_SELECT_PET_WEIGHT_RECORDS_SQL,
  GET_TIMELINE_SELECT_ADMISSIONS_SQL,
  GET_TIMELINE_SELECT_APPOINTMENTS_SQL,
  GET_TIMELINE_SELECT_ENCOUNTERS_SQL,
  GET_TIMELINE_SELECT_GROOMING_BOOKINGS_SQL,
  GET_TIMELINE_SELECT_SURGERIES_SQL,
  GET_TIMELINE_SELECT_VACCINATION_RECORDS_SQL,
  LINK_PHOTO_INSERT_PET_PHOTOS_SQL,
  LINK_PHOTO_UPDATE_PET_PHOTOS_SQL,
  LIST_VACCINATIONS_SELECT_VACCINATION_RECORDS_SQL,
  LIST_WEIGHTS_SELECT_PET_WEIGHT_RECORDS_SQL,
  SELECT_FILE_ASSET_LOCK_STATUS_SQL,
  SOFT_DELETE_UPDATE_PETS_SQL,
  UPDATE_OWNER_SELECT_CUSTOMERS_SQL,
  UPDATE_OWNER_SELECT_PET_OWNERS_SQL,
  UPDATE_OWNER_UPDATE_PET_OWNERS_SQL,
  buildCountPetsSql,
  buildListSELECTPetAllergiesSql,
  buildUpdateAllergyUPDATEPetAllergiesSql,
  buildUpdateConditionUPDATEPetConditionsSql,
  buildUpdateOwnerUPDATEPetOwnersSql,
  buildUpdateUPDATEPetsSql,
} from './patients.queries';

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly files: FilesService,
  ) {}

  async list(
    auth: AuthContext,
    query: ListPetsQueryDto,
  ): Promise<PetListResponse | EnvelopedPayload<PetListResponse>> {
    const orgId = auth.organizationId as string;
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 100,
    });
    const rawLimit = Number(query.limit ?? 25);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100) : 25;

    let cursorCreatedAt: string | null = null;
    let cursorId: string | null = null;
    if (query.cursor && !pag.requested) {
      try {
        const parsed = JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8')) as {
          v?: string;
          id?: string;
        };
        if (parsed.v && parsed.id) {
          cursorCreatedAt = parsed.v;
          cursorId = parsed.id;
        }
      } catch {
        // abaikan cursor tidak valid
      }
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const conditions: string[] = ['p.organization_id = $1', 'p.deleted_at IS NULL'];
      const params: unknown[] = [orgId];
      let idx = 2;

      if (query.species_id) {
        conditions.push(`p.species_id = $${idx++}`);
        params.push(query.species_id);
      }
      if (query.customer_id) {
        conditions.push(
          `EXISTS (
             SELECT 1 FROM pet_owners po_f
             WHERE po_f.organization_id = p.organization_id
               AND po_f.pet_id = p.id
               AND po_f.customer_id = $${idx++}
               AND po_f.valid_until IS NULL
           )`,
        );
        params.push(query.customer_id);
      }
      if (query.search?.trim()) {
        const like = `%${query.search.trim()}%`;
        conditions.push(
          `(p.name ILIKE $${idx} OR COALESCE(p.microchip_no, '') ILIKE $${idx} OR COALESCE(c_prim.full_name, '') ILIKE $${idx})`,
        );
        params.push(like);
        idx++;
      }

      const mapPetRow = (r: ListQueryRow): PetSummaryView => ({
        id: r.id,
        organization_id: r.organization_id,
        species_id: r.species_id,
        species_code: r.species_code,
        species_name: r.species_name,
        breed_id: r.breed_id,
        breed_name: r.breed_name,
        name: r.name,
        gender: r.gender,
        is_neutered: r.is_neutered,
        birth_date: formatDateOnly(r.birth_date),
        microchip_no: r.microchip_no,
        color: r.color,
        deceased_at: r.deceased_at ? r.deceased_at.toISOString() : null,
        primary_owner: r.primary_customer_id
          ? {
              customer_id: r.primary_customer_id,
              customer_code: r.primary_customer_code ?? '',
              customer_name: r.primary_customer_name ?? '',
              customer_phone: r.primary_customer_phone,
            }
          : null,
        active_allergy_count: Number(r.active_allergy_count),
        latest_weight_kg: r.latest_weight_kg,
        primary_photo_file_asset_id: r.primary_photo_file_asset_id,
        created_at: r.created_at.toISOString(),
        updated_at: r.updated_at.toISOString(),
      });

      if (pag.requested) {
        const whereClause = conditions.join(' AND ');
        const countRes = await client.query<{ total: number }>(
          buildCountPetsSql(whereClause),
          params,
        );
        const total = Number(countRes.rows[0]?.total ?? 0);
        const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
        const safePage = Math.min(pag.page, totalPages);
        const safeOffset = (safePage - 1) * pag.pageSize;

        const res = await client.query<ListQueryRow>(
          buildListSELECTPetAllergiesSql(whereClause, idx, idx + 1),
          [...params, pag.pageSize, safeOffset],
        );
        const items = res.rows.map(mapPetRow);
        return envelopedPaginated(
          { items, next_cursor: null, has_more: safePage < totalPages },
          safePage,
          pag.pageSize,
          total,
        );
      }

      if (cursorCreatedAt && cursorId) {
        conditions.push(`(p.created_at, p.id) < ($${idx++}::timestamptz, $${idx++}::uuid)`);
        params.push(cursorCreatedAt, cursorId);
      }

      params.push(limit + 1);
      const res = await client.query<ListQueryRow>(
        buildListSELECTPetAllergiesSql(conditions.join(' AND '), idx),
        params,
      );

      const hasMore = res.rows.length > limit;
      const sliced = hasMore ? res.rows.slice(0, limit) : res.rows;
      const items: PetSummaryView[] = sliced.map(mapPetRow);

      const last = items[items.length - 1];
      const nextCursor =
        hasMore && last
          ? Buffer.from(JSON.stringify({ v: last.created_at, id: last.id })).toString('base64url')
          : null;

      return { items, next_cursor: nextCursor, has_more: hasMore };
    });
  }

  async create(
    auth: AuthContext,
    dto: CreatePetDto,
    correlationId?: string,
  ): Promise<PetDetailView> {
    const orgId = auth.organizationId as string;

    const petId = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const custRes = await client.query<CreateQueryRow>(CREATE_SELECT_CUSTOMERS_SQL, [
        dto.primary_customer_id,
        orgId,
      ]);
      if (!custRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pemilik utama tidak ditemukan di organisasi aktif.',
        });
      }

      const spRes = await client.query<CreateQueryRow>(CREATE_SELECT_SPECIES_SQL, [dto.species_id]);
      if (!spRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Spesies tidak ditemukan atau tidak aktif.',
        });
      }

      if (dto.breed_id) {
        const brRes = await client.query<CreateQueryRow>(CREATE_SELECT_BREEDS_SQL, [
          dto.breed_id,
          dto.species_id,
        ]);
        if (!brRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Ras tidak cocok dengan spesies yang dipilih.',
          });
        }
      }

      try {
        const petRes = await client.query<CreateQueryRow>(CREATE_INSERT_PETS_SQL, [
          orgId,
          dto.species_id,
          dto.breed_id ?? null,
          dto.name.trim(),
          dto.gender ?? 'UNKNOWN',
          dto.is_neutered ?? null,
          dto.birth_date ? dto.birth_date.slice(0, 10) : null,
          dto.microchip_no?.trim() || null,
          dto.color?.trim() || null,
        ]);
        const createdPetId = petRes.rows[0]!.id;

        await client.query(CREATE_INSERT_PET_OWNERS_SQL, [
          orgId,
          createdPetId,
          dto.primary_customer_id,
        ]);

        if (dto.initial_weight_kg !== undefined && dto.initial_weight_kg.trim() !== '') {
          const weightNum = Number(dto.initial_weight_kg);
          if (!Number.isFinite(weightNum) || weightNum <= 0) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message: 'Berat badan awal (initial_weight_kg) harus lebih besar dari 0.',
            });
          }
          await client.query(CREATE_WEIGHT_INSERT_PET_WEIGHT_RECORDS_SQL, [
            orgId,
            createdPetId,
            null,
            dto.initial_weight_kg.trim(),
            'CLINICIAN_VERIFIED',
            auth.userId,
            null,
          ]);
        }

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          action: 'pet.created',
          resourceType: 'PET',
          resourceId: createdPetId,
          outcome: 'SUCCESS',
          correlationId,
          metadata: { primary_customer_id: dto.primary_customer_id },
        });

        return createdPetId;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Nomor microchip sudah terdaftar pada pasien lain di organisasi ini.',
          });
        }
        throw err;
      }
    });

    return this.getById(auth, petId, correlationId);
  }

  async getById(auth: AuthContext, petId: string, correlationId?: string): Promise<PetDetailView> {
    const orgId = auth.organizationId as string;

    const detail = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const petRes = await client.query<GetByIdQueryRow>(GET_BY_ID_SELECT_PETS_SQL, [petId, orgId]);
      const pet = petRes.rows[0];
      if (!pet) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          action: 'pet.read',
          resourceType: 'PET',
          resourceId: petId,
          outcome: 'DENIED',
          reason: 'RESOURCE_NOT_FOUND',
          correlationId,
        });
        return null;
      }

      const ownersRes = await client.query<GetByIdQueryRow2>(GET_BY_ID_SELECT_PET_OWNERS_SQL, [
        orgId,
        petId,
      ]);

      const allergiesRes = await client.query<GetByIdQueryRow3>(
        GET_BY_ID_SELECT_PET_ALLERGIES_SQL,
        [orgId, petId],
      );

      const conditionsRes = await client.query<GetByIdQueryRow4>(
        GET_BY_ID_SELECT_PET_CONDITIONS_SQL,
        [orgId, petId],
      );

      const latestWeightRes = await client.query<GetByIdQueryRow5>(
        GET_BY_ID_SELECT_PET_WEIGHT_RECORDS_SQL,
        [orgId, petId],
      );

      const idsRes = await client.query<GetByIdQueryRow6>(
        GET_BY_ID_SELECT_PET_IDENTIFICATIONS_SQL,
        [orgId, petId],
      );

      const photosRes = await client.query<GetByIdQueryRow7>(GET_BY_ID_SELECT_PET_PHOTOS_SQL, [
        orgId,
        petId,
      ]);

      const owners: PetOwnerView[] = ownersRes.rows.map((r) => ({
        id: r.id,
        customer_id: r.customer_id,
        customer_code: r.customer_code,
        customer_name: r.customer_name,
        customer_phone: r.customer_phone,
        relationship: r.relationship,
        is_primary: r.is_primary,
        valid_from: r.valid_from.toISOString(),
        valid_until: r.valid_until ? r.valid_until.toISOString() : null,
        transfer_reason: r.transfer_reason,
      }));

      const activePrimary = owners.find((o) => o.is_primary && o.valid_until === null) ?? null;
      const latestW = latestWeightRes.rows[0];
      const photos: PetPhotoView[] = photosRes.rows.map((p) => ({
        id: p.id,
        file_asset_id: p.file_asset_id,
        is_primary: p.is_primary,
        caption: p.caption,
        created_at: p.created_at.toISOString(),
      }));

      const allergies: PetAllergyView[] = allergiesRes.rows.map((a) => ({
        id: a.id,
        allergen_name: a.allergen_name,
        allergen_category: a.allergen_category,
        reaction: a.reaction,
        severity: a.severity,
        provenance: a.provenance,
        verified_by_user_id: a.verified_by_user_id,
        verified_at: a.verified_at ? a.verified_at.toISOString() : null,
        is_active: a.is_active,
        notes: a.notes,
        created_at: a.created_at.toISOString(),
      }));

      return {
        id: pet.id,
        organization_id: pet.organization_id,
        species_id: pet.species_id,
        species_code: pet.species_code,
        species_name: pet.species_name,
        breed_id: pet.breed_id,
        breed_name: pet.breed_name,
        name: pet.name,
        gender: pet.gender,
        is_neutered: pet.is_neutered,
        birth_date: formatDateOnly(pet.birth_date),
        microchip_no: pet.microchip_no,
        color: pet.color,
        deceased_at: pet.deceased_at ? pet.deceased_at.toISOString() : null,
        primary_owner: activePrimary
          ? {
              customer_id: activePrimary.customer_id,
              customer_code: activePrimary.customer_code,
              customer_name: activePrimary.customer_name,
              customer_phone: activePrimary.customer_phone,
            }
          : null,
        active_allergy_count: allergies.filter((a) => a.is_active).length,
        latest_weight_kg: latestW ? latestW.weight_kg : null,
        primary_photo_file_asset_id: photos[0]?.file_asset_id ?? null,
        created_at: pet.created_at.toISOString(),
        updated_at: pet.updated_at.toISOString(),
        owners,
        allergies,
        conditions: conditionsRes.rows.map<PetConditionView>((c) => ({
          id: c.id,
          name: c.name,
          is_chronic: c.is_chronic,
          status: c.status,
          onset_date: formatDateOnly(c.onset_date),
          resolved_date: formatDateOnly(c.resolved_date),
          provenance: c.provenance,
          verified_by_user_id: c.verified_by_user_id,
          notes: c.notes,
          created_at: c.created_at.toISOString(),
        })),
        latest_weight: latestW
          ? {
              id: latestW.id,
              encounter_id: latestW.encounter_id,
              weight_kg: latestW.weight_kg,
              provenance: latestW.provenance,
              recorded_by_user_id: latestW.recorded_by_user_id,
              recorded_by_name: latestW.recorded_by_name,
              measured_at: latestW.measured_at.toISOString(),
            }
          : null,
        identifications: idsRes.rows.map<PetIdentificationView>((idRow) => ({
          id: idRow.id,
          type: idRow.type,
          identifier: idRow.identifier,
          issued_by: idRow.issued_by,
          issued_at: formatDateOnly(idRow.issued_at),
          created_at: idRow.created_at.toISOString(),
        })),
        photos,
      };
    });

    if (!detail) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return detail;
  }

  async update(
    auth: AuthContext,
    petId: string,
    dto: UpdatePetDto,
    correlationId?: string,
  ): Promise<PetDetailView> {
    const orgId = auth.organizationId as string;

    const ok = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await this.assertPetExistsInTx(
        client,
        orgId,
        petId,
        auth,
        'pet.update',
        correlationId,
      );
      if (!existing) return false;

      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [petId, orgId];
      let idx = 3;

      if (dto.species_id !== undefined) {
        sets.push(`species_id = $${idx++}`);
        vals.push(dto.species_id);
      }
      if (dto.breed_id !== undefined) {
        sets.push(`breed_id = $${idx++}`);
        vals.push(dto.breed_id);
      }
      if (dto.name !== undefined) {
        sets.push(`name = $${idx++}`);
        vals.push(dto.name.trim());
      }
      if (dto.gender !== undefined) {
        sets.push(`gender = $${idx++}::"PetGender"`);
        vals.push(dto.gender);
      }
      if (dto.is_neutered !== undefined) {
        sets.push(`is_neutered = $${idx++}`);
        vals.push(dto.is_neutered);
      }
      if (dto.birth_date !== undefined) {
        sets.push(`birth_date = $${idx++}::date`);
        vals.push(dto.birth_date ? dto.birth_date.slice(0, 10) : null);
      }
      if (dto.microchip_no !== undefined) {
        sets.push(`microchip_no = $${idx++}`);
        vals.push(dto.microchip_no ? dto.microchip_no.trim() : null);
      }
      if (dto.color !== undefined) {
        sets.push(`color = $${idx++}`);
        vals.push(dto.color ? dto.color.trim() : null);
      }
      if (dto.deceased_at !== undefined) {
        sets.push(`deceased_at = $${idx++}::timestamptz`);
        vals.push(dto.deceased_at);
      }

      try {
        await client.query(buildUpdateUPDATEPetsSql(sets.join(', ')), vals);
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Nomor microchip sudah terdaftar pada pasien lain di organisasi ini.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        action: 'pet.updated',
        resourceType: 'PET',
        resourceId: petId,
        outcome: 'SUCCESS',
        correlationId,
      });
      return true;
    });

    if (!ok) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return this.getById(auth, petId, correlationId);
  }

  async softDelete(
    auth: AuthContext,
    petId: string,
    correlationId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = auth.organizationId as string;

    const ok = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<CreateQueryRow>(SOFT_DELETE_UPDATE_PETS_SQL, [petId, orgId]);
      if (!res.rows[0]) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          action: 'pet.delete',
          resourceType: 'PET',
          resourceId: petId,
          outcome: 'DENIED',
          reason: 'RESOURCE_NOT_FOUND',
          correlationId,
        });
        return false;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        action: 'pet.deleted',
        resourceType: 'PET',
        resourceId: petId,
        outcome: 'SUCCESS',
        correlationId,
      });
      return true;
    });

    if (!ok) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return { deleted: true, id: petId };
  }

  async addOwner(
    auth: AuthContext,
    petId: string,
    dto: AddPetOwnerDto,
    correlationId?: string,
  ): Promise<PetOwnerView> {
    const orgId = auth.organizationId as string;

    const owner = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(
        client,
        orgId,
        petId,
        auth,
        'pet.owner.add',
        correlationId,
      );
      if (!exists) return null;

      const custRes = await client.query<AddOwnerQueryRow>(ADD_OWNER_SELECT_CUSTOMERS_SQL, [
        dto.customer_id,
        orgId,
      ]);
      const customer = custRes.rows[0];
      if (!customer) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pelanggan tujuan tidak ditemukan.',
        });
      }

      const makePrimary = dto.is_primary ?? false;
      const effectiveFrom = dto.valid_from ?? null;

      if (makePrimary) {
        // Effective-dated transfer: tutup pemilik utama lama tanpa menghapus histori (aman dari clock skew)
        await client.query(ADD_OWNER_UPDATE_PET_OWNERS_SQL, [
          orgId,
          petId,
          effectiveFrom,
          dto.transfer_reason?.trim() ?? null,
        ]);
      }

      const ins = await client.query<AddOwnerQueryRow2>(ADD_OWNER_INSERT_PET_OWNERS_SQL, [
        orgId,
        petId,
        dto.customer_id,
        dto.relationship ?? 'OWNER',
        makePrimary,
        effectiveFrom,
        dto.transfer_reason?.trim() ?? null,
      ]);

      const row = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        action: makePrimary ? 'pet.owner.transferred' : 'pet.owner.added',
        resourceType: 'PET',
        resourceId: petId,
        outcome: 'SUCCESS',
        reason: dto.transfer_reason?.trim() ?? null,
        correlationId,
        metadata: {
          pet_owner_id: row.id,
          customer_id: dto.customer_id,
          is_primary: makePrimary,
          relationship: row.relationship,
        },
      });

      return {
        id: row.id,
        customer_id: customer.id,
        customer_code: customer.code,
        customer_name: customer.full_name,
        customer_phone: customer.phone,
        relationship: row.relationship,
        is_primary: row.is_primary,
        valid_from: row.valid_from.toISOString(),
        valid_until: row.valid_until ? row.valid_until.toISOString() : null,
        transfer_reason: row.transfer_reason,
      };
    });

    if (!owner) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return owner;
  }

  async updateOwner(
    auth: AuthContext,
    petId: string,
    ownerId: string,
    dto: UpdatePetOwnerDto,
    correlationId?: string,
  ): Promise<PetOwnerView> {
    const orgId = auth.organizationId as string;

    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<UpdateOwnerQueryRow>(
        UPDATE_OWNER_SELECT_PET_OWNERS_SQL,
        [ownerId, petId, orgId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: auth.activeBranchId,
          actorUserId: auth.userId,
          action: 'pet.owner.update',
          resourceType: 'PET',
          resourceId: petId,
          outcome: 'DENIED',
          reason: 'RESOURCE_NOT_FOUND',
          correlationId,
        });
        return null;
      }

      if (dto.is_primary === true && !existing.is_primary) {
        await client.query(UPDATE_OWNER_UPDATE_PET_OWNERS_SQL, [orgId, petId, ownerId]);
      }

      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [ownerId, petId, orgId];
      let idx = 4;

      if (dto.relationship !== undefined) {
        sets.push(`relationship = $${idx++}`);
        vals.push(dto.relationship);
      }
      if (dto.is_primary !== undefined) {
        sets.push(`is_primary = $${idx++}`);
        vals.push(dto.is_primary);
      }
      if (dto.valid_until !== undefined) {
        sets.push(`valid_until = $${idx++}::timestamptz`);
        vals.push(dto.valid_until);
      }
      if (dto.transfer_reason !== undefined) {
        sets.push(`transfer_reason = $${idx++}`);
        vals.push(dto.transfer_reason.trim());
      }

      const res = await client.query<UpdateOwnerQueryRow2>(
        buildUpdateOwnerUPDATEPetOwnersSql(sets.join(', ')),
        vals,
      );
      const row = res.rows[0]!;

      const custRes = await client.query<UpdateOwnerQueryRow3>(UPDATE_OWNER_SELECT_CUSTOMERS_SQL, [
        row.customer_id,
        orgId,
      ]);
      const cust = custRes.rows[0]!;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        action: 'pet.owner.updated',
        resourceType: 'PET',
        resourceId: petId,
        outcome: 'SUCCESS',
        reason: dto.transfer_reason?.trim() ?? null,
        correlationId,
        metadata: { pet_owner_id: ownerId, is_primary: row.is_primary },
      });

      return {
        id: row.id,
        customer_id: row.customer_id,
        customer_code: cust.code,
        customer_name: cust.full_name,
        customer_phone: cust.phone,
        relationship: row.relationship,
        is_primary: row.is_primary,
        valid_from: row.valid_from.toISOString(),
        valid_until: row.valid_until ? row.valid_until.toISOString() : null,
        transfer_reason: row.transfer_reason,
      };
    });

    if (!updated) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Relasi kepemilikan hewan tidak ditemukan.',
      });
    }
    return updated;
  }

  async listAllergies(auth: AuthContext, petId: string): Promise<{ items: PetAllergyView[] }> {
    const orgId = auth.organizationId as string;
    const rows = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(client, orgId, petId, auth, 'pet.allergy.read');
      if (!exists) return null;
      const res = await client.query<GetByIdQueryRow3>(GET_BY_ID_SELECT_PET_ALLERGIES_SQL, [
        orgId,
        petId,
      ]);
      return res.rows.map((a) => ({
        id: a.id,
        allergen_name: a.allergen_name,
        allergen_category: a.allergen_category,
        reaction: a.reaction,
        severity: a.severity,
        provenance: a.provenance,
        verified_by_user_id: a.verified_by_user_id,
        verified_at: a.verified_at ? a.verified_at.toISOString() : null,
        is_active: a.is_active,
        notes: a.notes,
        created_at: a.created_at.toISOString(),
      }));
    });
    if (!rows) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return { items: rows };
  }

  async createAllergy(
    auth: AuthContext,
    petId: string,
    dto: CreatePetAllergyDto,
    correlationId?: string,
  ): Promise<PetAllergyView> {
    const orgId = auth.organizationId as string;
    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(
        client,
        orgId,
        petId,
        auth,
        'pet.allergy.create',
        correlationId,
      );
      if (!exists) return null;

      const isVerified = dto.provenance === 'CLINICIAN_VERIFIED';
      const res = await client.query<GetByIdQueryRow3>(CREATE_ALLERGY_INSERT_PET_ALLERGIES_SQL, [
        orgId,
        petId,
        dto.allergen_name.trim(),
        dto.allergen_category ?? null,
        dto.reaction?.trim() ?? null,
        dto.severity ?? 'MODERATE',
        dto.provenance,
        isVerified ? auth.userId : null,
        isVerified ? new Date() : null,
        dto.notes?.trim() ?? null,
      ]);
      const a = res.rows[0]!;
      return {
        id: a.id,
        allergen_name: a.allergen_name,
        allergen_category: a.allergen_category,
        reaction: a.reaction,
        severity: a.severity,
        provenance: a.provenance,
        verified_by_user_id: a.verified_by_user_id,
        verified_at: a.verified_at ? a.verified_at.toISOString() : null,
        is_active: a.is_active,
        notes: a.notes,
        created_at: a.created_at.toISOString(),
      };
    });
    if (!created) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return created;
  }

  async updateAllergy(
    auth: AuthContext,
    petId: string,
    allergyId: string,
    dto: UpdatePetAllergyDto,
  ): Promise<PetAllergyView> {
    const orgId = auth.organizationId as string;
    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [allergyId, petId, orgId];
      let idx = 4;

      if (dto.allergen_name !== undefined) {
        sets.push(`allergen_name = $${idx++}`);
        vals.push(dto.allergen_name.trim());
      }
      if (dto.allergen_category !== undefined) {
        sets.push(`allergen_category = $${idx++}`);
        vals.push(dto.allergen_category);
      }
      if (dto.reaction !== undefined) {
        sets.push(`reaction = $${idx++}`);
        vals.push(dto.reaction ? dto.reaction.trim() : null);
      }
      if (dto.severity !== undefined) {
        sets.push(`severity = $${idx++}::"SeverityLevel"`);
        vals.push(dto.severity);
      }
      if (dto.provenance !== undefined) {
        sets.push(`provenance = $${idx++}::"DataProvenance"`);
        vals.push(dto.provenance);
        if (dto.provenance === 'CLINICIAN_VERIFIED') {
          sets.push(`verified_by_user_id = $${idx++}`);
          vals.push(auth.userId);
          sets.push(`verified_at = NOW()`);
        }
      }
      if (dto.is_active !== undefined) {
        sets.push(`is_active = $${idx++}`);
        vals.push(dto.is_active);
      }
      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes ? dto.notes.trim() : null);
      }

      const res = await client.query<GetByIdQueryRow3>(
        buildUpdateAllergyUPDATEPetAllergiesSql(sets.join(', ')),
        vals,
      );
      const a = res.rows[0];
      if (!a) return null;
      return {
        id: a.id,
        allergen_name: a.allergen_name,
        allergen_category: a.allergen_category,
        reaction: a.reaction,
        severity: a.severity,
        provenance: a.provenance,
        verified_by_user_id: a.verified_by_user_id,
        verified_at: a.verified_at ? a.verified_at.toISOString() : null,
        is_active: a.is_active,
        notes: a.notes,
        created_at: a.created_at.toISOString(),
      };
    });

    if (!updated) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Catatan alergi tidak ditemukan.',
      });
    }
    return updated;
  }

  async listConditions(auth: AuthContext, petId: string): Promise<{ items: PetConditionView[] }> {
    const orgId = auth.organizationId as string;
    const rows = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(
        client,
        orgId,
        petId,
        auth,
        'pet.condition.read',
      );
      if (!exists) return null;
      const res = await client.query<GetByIdQueryRow4>(GET_BY_ID_SELECT_PET_CONDITIONS_SQL, [
        orgId,
        petId,
      ]);
      return res.rows.map((c) => ({
        id: c.id,
        name: c.name,
        is_chronic: c.is_chronic,
        status: c.status,
        onset_date: formatDateOnly(c.onset_date),
        resolved_date: formatDateOnly(c.resolved_date),
        provenance: c.provenance,
        verified_by_user_id: c.verified_by_user_id,
        notes: c.notes,
        created_at: c.created_at.toISOString(),
      }));
    });
    if (!rows) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return { items: rows };
  }

  async createCondition(
    auth: AuthContext,
    petId: string,
    dto: CreatePetConditionDto,
  ): Promise<PetConditionView> {
    const orgId = auth.organizationId as string;
    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(
        client,
        orgId,
        petId,
        auth,
        'pet.condition.create',
      );
      if (!exists) return null;
      const res = await client.query<GetByIdQueryRow4>(CREATE_CONDITION_INSERT_PET_CONDITIONS_SQL, [
        orgId,
        petId,
        dto.name.trim(),
        dto.is_chronic ?? false,
        dto.status ?? 'ACTIVE',
        dto.onset_date ? dto.onset_date.slice(0, 10) : null,
        dto.resolved_date ? dto.resolved_date.slice(0, 10) : null,
        dto.provenance,
        dto.provenance === 'CLINICIAN_VERIFIED' ? auth.userId : null,
        dto.notes?.trim() ?? null,
      ]);
      const c = res.rows[0]!;
      return {
        id: c.id,
        name: c.name,
        is_chronic: c.is_chronic,
        status: c.status,
        onset_date: formatDateOnly(c.onset_date),
        resolved_date: formatDateOnly(c.resolved_date),
        provenance: c.provenance,
        verified_by_user_id: c.verified_by_user_id,
        notes: c.notes,
        created_at: c.created_at.toISOString(),
      };
    });
    if (!created) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return created;
  }

  async updateCondition(
    auth: AuthContext,
    petId: string,
    conditionId: string,
    dto: UpdatePetConditionDto,
  ): Promise<PetConditionView> {
    const orgId = auth.organizationId as string;
    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [conditionId, petId, orgId];
      let idx = 4;

      if (dto.name !== undefined) {
        sets.push(`name = $${idx++}`);
        vals.push(dto.name.trim());
      }
      if (dto.is_chronic !== undefined) {
        sets.push(`is_chronic = $${idx++}`);
        vals.push(dto.is_chronic);
      }
      if (dto.status !== undefined) {
        sets.push(`status = $${idx++}`);
        vals.push(dto.status);
      }
      if (dto.onset_date !== undefined) {
        sets.push(`onset_date = $${idx++}::date`);
        vals.push(dto.onset_date ? dto.onset_date.slice(0, 10) : null);
      }
      if (dto.resolved_date !== undefined) {
        sets.push(`resolved_date = $${idx++}::date`);
        vals.push(dto.resolved_date ? dto.resolved_date.slice(0, 10) : null);
      }
      if (dto.provenance !== undefined) {
        sets.push(`provenance = $${idx++}::"DataProvenance"`);
        vals.push(dto.provenance);
      }
      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes ? dto.notes.trim() : null);
      }

      const res = await client.query<GetByIdQueryRow4>(
        buildUpdateConditionUPDATEPetConditionsSql(sets.join(', ')),
        vals,
      );
      const c = res.rows[0];
      if (!c) return null;
      return {
        id: c.id,
        name: c.name,
        is_chronic: c.is_chronic,
        status: c.status,
        onset_date: formatDateOnly(c.onset_date),
        resolved_date: formatDateOnly(c.resolved_date),
        provenance: c.provenance,
        verified_by_user_id: c.verified_by_user_id,
        notes: c.notes,
        created_at: c.created_at.toISOString(),
      };
    });
    if (!updated) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Catatan kondisi medis tidak ditemukan.',
      });
    }
    return updated;
  }

  async listWeights(
    auth: AuthContext,
    petId: string,
    query: ListPetSubResourceQueryDto = {},
  ): Promise<{ items: PetWeightView[] } | EnvelopedPayload<{ items: PetWeightView[] }>> {
    const orgId = auth.organizationId as string;
    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(client, orgId, petId, auth, 'pet.weight.read');
      if (!exists) return null;
      const { rows, meta } = await queryPaginatedRows<GetByIdQueryRow5>(
        client,
        LIST_WEIGHTS_SELECT_PET_WEIGHT_RECORDS_SQL,
        [orgId, petId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );
      return {
        items: rows.map((w) => ({
          id: w.id,
          encounter_id: w.encounter_id,
          weight_kg: w.weight_kg,
          provenance: w.provenance,
          recorded_by_user_id: w.recorded_by_user_id,
          recorded_by_name: w.recorded_by_name,
          measured_at: w.measured_at.toISOString(),
        })),
        meta,
      };
    });
    if (!result) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return wrapOptionalPagination({ items: result.items }, result.meta);
  }

  async createWeight(
    auth: AuthContext,
    petId: string,
    dto: CreatePetWeightDto,
  ): Promise<PetWeightView> {
    const orgId = auth.organizationId as string;
    if (Number(dto.weight_kg) <= 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Berat badan (weight_kg) harus lebih besar dari 0.',
      });
    }

    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(
        client,
        orgId,
        petId,
        auth,
        'pet.weight.create',
      );
      if (!exists) return null;
      const res = await client.query<CreateWeightQueryRow>(
        CREATE_WEIGHT_INSERT_PET_WEIGHT_RECORDS_SQL,
        [
          orgId,
          petId,
          dto.encounter_id ?? null,
          dto.weight_kg,
          dto.provenance,
          auth.userId,
          dto.measured_at ?? null,
        ],
      );
      const w = res.rows[0]!;
      return {
        id: w.id,
        encounter_id: w.encounter_id,
        weight_kg: w.weight_kg,
        provenance: w.provenance,
        recorded_by_user_id: w.recorded_by_user_id,
        recorded_by_name: null,
        measured_at: w.measured_at.toISOString(),
      };
    });
    if (!created) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return created;
  }

  async listIdentifications(
    auth: AuthContext,
    petId: string,
  ): Promise<{ items: PetIdentificationView[] }> {
    const orgId = auth.organizationId as string;
    const rows = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(client, orgId, petId, auth, 'pet.id.read');
      if (!exists) return null;
      const res = await client.query<GetByIdQueryRow6>(GET_BY_ID_SELECT_PET_IDENTIFICATIONS_SQL, [
        orgId,
        petId,
      ]);
      return res.rows.map((r) => ({
        id: r.id,
        type: r.type,
        identifier: r.identifier,
        issued_by: r.issued_by,
        issued_at: formatDateOnly(r.issued_at),
        created_at: r.created_at.toISOString(),
      }));
    });
    if (!rows) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return { items: rows };
  }

  async createIdentification(
    auth: AuthContext,
    petId: string,
    dto: CreatePetIdentificationDto,
  ): Promise<PetIdentificationView> {
    const orgId = auth.organizationId as string;
    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(client, orgId, petId, auth, 'pet.id.create');
      if (!exists) return null;
      try {
        const res = await client.query<GetByIdQueryRow6>(
          CREATE_IDENTIFICATION_INSERT_PET_IDENTIFICATIONS_SQL,
          [
            orgId,
            petId,
            dto.type,
            dto.identifier.trim(),
            dto.issued_by?.trim() ?? null,
            dto.issued_at ? dto.issued_at.slice(0, 10) : null,
          ],
        );
        const r = res.rows[0]!;
        return {
          id: r.id,
          type: r.type,
          identifier: r.identifier,
          issued_by: r.issued_by,
          issued_at: formatDateOnly(r.issued_at),
          created_at: r.created_at.toISOString(),
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Identifikasi tersebut sudah terdaftar di organisasi ini.',
          });
        }
        throw err;
      }
    });
    if (!created) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return created;
  }

  async linkPhoto(auth: AuthContext, petId: string, dto: LinkPetPhotoDto): Promise<PetPhotoView> {
    const orgId = auth.organizationId as string;
    const linked = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(client, orgId, petId, auth, 'pet.photo.link');
      if (!exists) return null;

      const file = await this.files.assertReadyFileOwnedByOrg(client, orgId, dto.file_asset_id);
      const ownerType = file.owner_resource_type.trim().toUpperCase();
      const lockRes = await client.query<{ is_locked_by_finalized_record: boolean }>(
        SELECT_FILE_ASSET_LOCK_STATUS_SQL,
        [dto.file_asset_id, orgId],
      );
      if (
        CLINICAL_OWNER_RESOURCE_TYPES.has(ownerType) ||
        lockRes.rows[0]?.is_locked_by_finalized_record === true
      ) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
          message: 'Berkas rekam medis klinis tidak dapat ditautkan sebagai foto profil pasien.',
        });
      }
      if (!ALLOWED_PET_PHOTO_MIMES.has(file.mime_type.trim().toLowerCase())) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
          message: 'Foto profil pasien harus berformat gambar JPEG, PNG, atau WEBP.',
        });
      }

      const isPrimary = dto.is_primary ?? false;
      if (isPrimary) {
        await client.query(LINK_PHOTO_UPDATE_PET_PHOTOS_SQL, [orgId, petId]);
      }

      const res = await client.query<GetByIdQueryRow7>(LINK_PHOTO_INSERT_PET_PHOTOS_SQL, [
        orgId,
        petId,
        dto.file_asset_id,
        isPrimary,
        dto.caption?.trim() ?? null,
      ]);
      const p = res.rows[0]!;
      return {
        id: p.id,
        file_asset_id: p.file_asset_id,
        is_primary: p.is_primary,
        caption: p.caption,
        created_at: p.created_at.toISOString(),
      };
    });
    if (!linked) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return linked;
  }

  async getTimeline(
    auth: AuthContext,
    petId: string,
    query: PetTimelineQueryDto,
    meta?: { correlationId?: string; ipAddress?: string },
  ): Promise<{ items: TimelineEntryView[] } | EnvelopedPayload<{ items: TimelineEntryView[] }>> {
    const orgId = auth.organizationId as string;
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 10,
      maxPageSize: 50,
    });
    const rawLimit = Number(query.limit ?? 25);
    const limit = pag.requested
      ? 200
      : Number.isFinite(rawLimit)
        ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100)
        : 25;

    const requestedTypes = query.types
      ? query.types
          .split(',')
          .map((t) => t.trim().toUpperCase())
          .filter((t) => (TIMELINE_EVENT_TYPES as readonly string[]).includes(t))
      : [...TIMELINE_EVENT_TYPES];
    const typeSet = new Set(requestedTypes.length > 0 ? requestedTypes : TIMELINE_EVENT_TYPES);

    const items = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(
        client,
        orgId,
        petId,
        auth,
        'pet.timeline.read',
        meta?.correlationId,
      );
      if (!exists) return null;

      await this.audit.recordMedicalAccessInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        petId,
        resourceType: 'PATIENT_TIMELINE',
        resourceId: petId,
        accessAction: 'VIEW',
        correlationId: meta?.correlationId,
        ipAddress: meta?.ipAddress,
      });

      const collected: TimelineEntryView[] = [];

      if (typeSet.has('APPOINTMENT')) {
        const res = await client.query<GetTimelineQueryRow>(GET_TIMELINE_SELECT_APPOINTMENTS_SQL, [
          orgId,
          petId,
          limit,
        ]);
        for (const r of res.rows) {
          collected.push({
            id: r.id,
            type: 'APPOINTMENT',
            branch_id: r.branch_id,
            branch_name: r.branch_name,
            occurred_at: r.starts_at.toISOString(),
            title: 'Janji Temu',
            status: r.status,
            summary: r.reason,
          });
        }
      }

      if (typeSet.has('ENCOUNTER')) {
        const res = await client.query<GetTimelineQueryRow2>(GET_TIMELINE_SELECT_ENCOUNTERS_SQL, [
          orgId,
          petId,
          limit,
        ]);
        for (const r of res.rows) {
          collected.push({
            id: r.id,
            type: 'ENCOUNTER',
            branch_id: r.branch_id,
            branch_name: r.branch_name,
            occurred_at: r.occurred_at.toISOString(),
            title: 'Kunjungan Klinis (SOAP)',
            status: r.status,
            summary: r.chief_complaint,
          });
        }
      }

      if (typeSet.has('VACCINATION')) {
        const res = await client.query<GetTimelineQueryRow3>(
          GET_TIMELINE_SELECT_VACCINATION_RECORDS_SQL,
          [orgId, petId, limit],
        );
        for (const r of res.rows) {
          collected.push({
            id: r.id,
            type: 'VACCINATION',
            branch_id: r.branch_id,
            branch_name: r.branch_name,
            occurred_at: r.administered_at.toISOString(),
            title: `Vaksinasi: ${r.vaccine_name}`,
            status: 'ADMINISTERED',
            summary: r.dose_description,
          });
        }
      }

      if (typeSet.has('ADMISSION')) {
        const res = await client.query<GetTimelineQueryRow4>(GET_TIMELINE_SELECT_ADMISSIONS_SQL, [
          orgId,
          petId,
          limit,
        ]);
        for (const r of res.rows) {
          collected.push({
            id: r.id,
            type: 'ADMISSION',
            branch_id: r.branch_id,
            branch_name: r.branch_name,
            occurred_at: r.admitted_at.toISOString(),
            title: 'Rawat Inap',
            status: r.status,
            summary: r.reason,
          });
        }
      }

      if (typeSet.has('SURGERY')) {
        const res = await client.query<GetTimelineQueryRow5>(GET_TIMELINE_SELECT_SURGERIES_SQL, [
          orgId,
          petId,
          limit,
        ]);
        for (const r of res.rows) {
          collected.push({
            id: r.id,
            type: 'SURGERY',
            branch_id: r.branch_id,
            branch_name: r.branch_name,
            occurred_at: r.created_at.toISOString(),
            title: `Pembedahan: ${r.procedure_name}`,
            status: r.status,
            summary: null,
          });
        }
      }

      if (typeSet.has('GROOMING')) {
        const res = await client.query<GetTimelineQueryRow6>(
          GET_TIMELINE_SELECT_GROOMING_BOOKINGS_SQL,
          [orgId, petId, limit],
        );
        for (const r of res.rows) {
          collected.push({
            id: r.id,
            type: 'GROOMING',
            branch_id: r.branch_id,
            branch_name: r.branch_name,
            occurred_at: r.scheduled_starts_at.toISOString(),
            title: 'Grooming',
            status: r.status,
            summary: r.intake_condition_note,
          });
        }
      }

      collected.sort((a, b) => (a.occurred_at < b.occurred_at ? 1 : -1));
      return pag.requested ? collected : collected.slice(0, limit);
    });

    if (!items) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    if (pag.requested) {
      const { slice, pagination } = paginateArray(items, pag.page, pag.pageSize);
      return envelopedPaginated(
        { items: slice },
        pagination.page,
        pagination.page_size,
        pagination.total,
      );
    }
    return { items };
  }

  async listVaccinations(
    auth: AuthContext,
    petId: string,
    query: ListPetSubResourceQueryDto = {},
    meta?: { correlationId?: string; ipAddress?: string },
  ): Promise<{ items: PetVaccinationView[] } | EnvelopedPayload<{ items: PetVaccinationView[] }>> {
    const orgId = auth.organizationId as string;

    const result = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const exists = await this.assertPetExistsInTx(
        client,
        orgId,
        petId,
        auth,
        'pet.vaccinations.read',
        meta?.correlationId,
      );
      if (!exists) return null;

      await this.audit.recordMedicalAccessInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        petId,
        resourceType: 'PATIENT_TIMELINE',
        resourceId: petId,
        accessAction: 'VIEW',
        correlationId: meta?.correlationId,
        ipAddress: meta?.ipAddress,
      });

      const { rows, meta: pagMeta } = await queryPaginatedRows<ListVaccinationsQueryRow>(
        client,
        LIST_VACCINATIONS_SELECT_VACCINATION_RECORDS_SQL,
        [orgId, petId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      return {
        items: rows.map((v) => ({
          id: v.id,
          branch_id: v.branch_id,
          branch_name: v.branch_name,
          encounter_id: v.encounter_id,
          vaccine_name: v.vaccine_name,
          manufacturer: v.manufacturer,
          batch_number: v.batch_number,
          dose_description: v.dose_description,
          administered_at: v.administered_at.toISOString(),
          next_due_date: formatDateOnly(v.next_due_date),
          administered_by_user_id: v.administered_by_user_id,
          administered_by_name: v.administered_by_name,
          provenance: v.provenance,
          notes: v.notes,
        })),
        pagMeta,
      };
    });

    if (!result) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pasien hewan tidak ditemukan.',
      });
    }
    return wrapOptionalPagination({ items: result.items }, result.pagMeta);
  }

  private async assertPetExistsInTx(
    client: PoolClient,
    orgId: string,
    petId: string,
    auth: AuthContext,
    action: string,
    correlationId?: string,
  ): Promise<boolean> {
    const res = await client.query<CreateQueryRow>(ASSERT_PET_EXISTS_IN_TX_SELECT_PETS_SQL, [
      petId,
      orgId,
    ]);
    if (!res.rows[0]) {
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId,
        actorUserId: auth.userId,
        action,
        resourceType: 'PET',
        resourceId: petId,
        outcome: 'DENIED',
        reason: 'RESOURCE_NOT_FOUND',
        correlationId,
      });
      return false;
    }
    return true;
  }
}
