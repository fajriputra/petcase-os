import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { OutboxService } from '../../common/outbox/outbox.service';
import {
  abbreviateCodeSegment,
  generateUniqueCodeInTx,
  normalizeManualCode,
} from '../../common/utils/code-generator.util';
import { toIso, toIsoOrNull } from '../../common/utils/format.util';
import { getPgErrorInfo as getPgErr } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  ACUITY_LEVELS,
  ADMISSION_DISCHARGE_OUTCOMES,
  ADMISSION_STATUSES,
  ADMISSION_STATUS_TRANSITIONS,
  ADMISSION_TERMINAL_STATUSES,
} from './hospital.constants';
import type {
  AssignBedDto,
  CreateAdmissionDto,
  CreateBedDto,
  CreateDoctorRoundDto,
  CreateEmergencyCaseDto,
  CreateFeedingScheduleDto,
  CreateFluidTherapyDto,
  CreateHandoverDto,
  CreateMonitoringDto,
  CreateNursingNoteDto,
  CreateRoomDto,
  CreateTriageDto,
  CreateWardDto,
  DischargeAdmissionDto,
  UpdateAdmissionDto,
  UpdateAdmissionStatusDto,
  UpdateBedDto,
  UpdateEmergencyCaseDto,
  UpdateRoomDto,
  UpdateWardDto,
} from './hospital.dto';
import type {
  AdmissionView,
  AssignOrTransferBedQueryRow,
  AssignOrTransferBedQueryRow2,
  BedAssignmentView,
  BedView,
  CheckAdmissionDependenciesRow,
  CreateBedQueryRow,
  CreateEmergencyCaseQueryRow,
  CreateEmergencyCaseQueryRow2,
  CreateRoomQueryRow,
  DischargeAdmissionQueryRow,
  DoctorRoundView,
  DuplicateBedCodeRow,
  DuplicateFacilityNameCodeRow,
  EmergencyCaseView,
  ExistsFlagRow,
  FacilityCountRow,
  FacilityOccupancyCheckRow,
  FeedingScheduleView,
  FluidTherapyView,
  GetAdmissionInTxQueryRow,
  GetAdmissionInTxQueryRow2,
  GetAdmissionInTxQueryRow3,
  GetAdmissionInTxQueryRow4,
  GetAdmissionInTxQueryRow5,
  GetAdmissionInTxQueryRow6,
  GetAdmissionInTxQueryRow7,
  GetAdmissionInTxQueryRow8,
  HandoverView,
  ListAdmissionsQueryRow,
  ListEmergencyCasesQueryRow,
  ListEmergencyCasesQueryRow2,
  ListWardsQueryRow,
  ListWardsQueryRow2,
  ListWardsQueryRow3,
  LockAdmissionForMutationRow,
  LockBedForDeleteQueryRow,
  LockBedForUpdateQueryRow,
  LockEmergencyCaseRow,
  LockRoomForUpdateQueryRow,
  NursingNoteView,
  ParentRoomCapacityRow,
  ParentWardCapacityRow,
  PatientMonitoringView,
  RoomView,
  TriageAssessmentView,
  UpdateAdmissionStatusQueryRow,
  UpdateEmergencyCaseQueryRow,
  WardView,
} from './hospital.types';
import {
  ADD_DOCTOR_ROUND_INSERT_DOCTOR_ROUNDS_SQL,
  ADD_FEEDING_SCHEDULE_INSERT_FEEDING_SCHEDULES_SQL,
  ADD_FLUID_THERAPY_INSERT_FLUID_THERAPY_RECORDS_SQL,
  ADD_HANDOVER_INSERT_HANDOVERS_SQL,
  ADD_MONITORING_INSERT_PATIENT_MONITORINGS_SQL,
  ADD_NURSING_NOTE_INSERT_NURSING_NOTES_SQL,
  ADD_TRIAGE_ASSESSMENT_INSERT_TRIAGE_ASSESSMENTS_SQL,
  ADD_TRIAGE_ASSESSMENT_SELECT_EMERGENCY_CASES_SQL,
  ADD_TRIAGE_ASSESSMENT_UPDATE_EMERGENCY_CASES_SQL,
  ASSIGN_OR_TRANSFER_BED_INSERT_BED_ASSIGNMENTS_SQL,
  ASSIGN_OR_TRANSFER_BED_SELECT_ADMISSIONS_SQL,
  ASSIGN_OR_TRANSFER_BED_UPDATE_BED_ASSIGNMENTS_SQL,
  CHECK_ADMISSION_DEPENDENCIES_SQL,
  CHECK_EMERGENCY_CASE_ACTIVE_INVOICE_SQL,
  CHECK_ROOM_OCCUPANCY_SQL,
  CHECK_WARD_OCCUPANCY_SQL,
  COUNT_ACTIVE_ROOM_BEDS_SQL,
  COUNT_ACTIVE_WARD_ROOMS_SQL,
  CREATE_ADMISSION_ADVISORY_LOCK_PET_SQL,
  CREATE_ADMISSION_FIND_ACTIVE_FOR_PET_SQL,
  CREATE_ADMISSION_INSERT_ADMISSIONS_SQL,
  CREATE_ADMISSION_INSERT_BED_ASSIGNMENTS_SQL,
  CREATE_ADMISSION_SELECT_PETS_SQL,
  CREATE_BED_INSERT_BEDS_SQL,
  CREATE_BED_SELECT_ROOMS_SQL,
  CREATE_EMERGENCY_CASE_INSERT_EMERGENCY_CASES_SQL,
  CREATE_EMERGENCY_CASE_SELECT_PETS_SQL,
  CREATE_ROOM_INSERT_ROOMS_SQL,
  CREATE_ROOM_SELECT_WARDS_SQL,
  CREATE_WARD_INSERT_WARDS_SQL,
  DELETE_ADMISSION_SQL,
  DELETE_BED_ASSIGNMENTS_BY_ADMISSION_SQL,
  DELETE_DOCTOR_ROUNDS_BY_ADMISSION_SQL,
  DELETE_EMERGENCY_CASE_SQL,
  DELETE_FEEDING_SCHEDULES_BY_ADMISSION_SQL,
  DELETE_FLUID_THERAPY_RECORDS_BY_ADMISSION_SQL,
  DELETE_NURSING_NOTES_BY_ADMISSION_SQL,
  DELETE_TRIAGE_ASSESSMENTS_BY_EMERGENCY_CASE_SQL,
  DISCHARGE_ADMISSION_SELECT_ADMISSIONS_SQL,
  DISCHARGE_ADMISSION_UPDATE_ADMISSIONS_SQL,
  DISCHARGE_ADMISSION_UPDATE_BED_ASSIGNMENTS_SQL,
  ENSURE_ACTIVE_ADMISSION_IN_BRANCH_SELECT_ADMISSIONS_SQL,
  EXISTS_BED_CODE_ANY_SQL,
  EXISTS_ROOM_CODE_ANY_SQL,
  EXISTS_WARD_CODE_ANY_SQL,
  FIND_DUPLICATE_BED_SQL,
  FIND_DUPLICATE_ROOM_SQL,
  FIND_DUPLICATE_WARD_SQL,
  GET_ADMISSION_IN_TX_SELECT_ADMISSIONS_SQL,
  GET_ADMISSION_IN_TX_SELECT_BED_ASSIGNMENTS_SQL,
  GET_ADMISSION_IN_TX_SELECT_DOCTOR_ROUNDS_SQL,
  GET_ADMISSION_IN_TX_SELECT_FEEDING_SCHEDULES_SQL,
  GET_ADMISSION_IN_TX_SELECT_FLUID_THERAPY_RECORDS_SQL,
  GET_ADMISSION_IN_TX_SELECT_HANDOVERS_SQL,
  GET_ADMISSION_IN_TX_SELECT_NURSING_NOTES_SQL,
  GET_ADMISSION_IN_TX_SELECT_PATIENT_MONITORINGS_SQL,
  HARD_DELETE_BED_SQL,
  HARD_DELETE_ROOM_BEDS_SQL,
  HARD_DELETE_ROOM_SQL,
  HARD_DELETE_WARD_BEDS_SQL,
  HARD_DELETE_WARD_ROOMS_SQL,
  HARD_DELETE_WARD_SQL,
  LIST_EMERGENCY_CASES_SELECT_EMERGENCY_CASES_SQL,
  LIST_EMERGENCY_CASES_SELECT_TRIAGE_ASSESSMENTS_SQL,
  LIST_WARDS_SELECT_BEDS_SQL,
  LIST_WARDS_SELECT_ROOMS_SQL,
  LOCK_ADMISSION_FOR_MUTATION_SQL,
  LOCK_BED_FOR_DELETE_IN_BRANCH_SQL,
  LOCK_BED_FOR_UPDATE_IN_BRANCH_SQL,
  LOCK_EMERGENCY_CASE_FOR_MUTATION_SQL,
  LOCK_ROOM_BEDS_FOR_UPDATE_SQL,
  LOCK_ROOM_FOR_UPDATE_IN_BRANCH_SQL,
  LOCK_WARD_BEDS_FOR_UPDATE_SQL,
  LOCK_WARD_FOR_UPDATE_IN_BRANCH_SQL,
  LOCK_WARD_ROOMS_FOR_UPDATE_SQL,
  SOFT_DELETE_BED_SQL,
  SOFT_DELETE_ROOM_BEDS_SQL,
  SOFT_DELETE_ROOM_SQL,
  SOFT_DELETE_WARD_BEDS_SQL,
  SOFT_DELETE_WARD_ROOMS_SQL,
  SOFT_DELETE_WARD_SQL,
  UNLINK_EMERGENCY_CASES_BY_ADMISSION_SQL,
  UPDATE_ADMISSION_STATUS_SELECT_ADMISSIONS_SQL,
  UPDATE_ADMISSION_STATUS_UPDATE_ADMISSIONS_SQL,
  UPDATE_BED_UPDATE_BEDS_SQL,
  UPDATE_EMERGENCY_CASE_SQL,
  UPDATE_ROOM_UPDATE_ROOMS_SQL,
  UPDATE_WARD_UPDATE_WARDS_SQL,
  VALIDATE_ACTIVE_BED_IN_BRANCH_SELECT_BEDS_SQL,
  VALIDATE_ADMISSION_FOR_PET_IN_BRANCH_SQL,
  VALIDATE_ORG_ACTIVE_MEMBER_SQL,
  buildListAdmissionsSELECTAdmissionsSql,
  buildListWardsSql,
  buildUpdateAdmissionSql,
} from './hospital.queries';

@Injectable()
export class HospitalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  private requireOrgBranch(auth: AuthContext): { orgId: string; branchId: string } {
    if (!auth.organizationId || !auth.activeBranchId) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Konteks organisasi dan cabang wajib diisi.',
      });
    }
    return { orgId: auth.organizationId, branchId: auth.activeBranchId };
  }

  private requireOrg(auth: AuthContext): string {
    if (!auth.organizationId) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Konteks organisasi wajib diisi.',
      });
    }
    return auth.organizationId;
  }

  // ===========================================================================
  // FACILITIES (Wards -> Rooms -> Beds)
  // ===========================================================================

  async listWards(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<WardView[] | EnvelopedPayload<WardView[]>> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['organization_id = $1', 'branch_id = $2', 'deleted_at IS NULL'];
      const params: unknown[] = [orgId, branchId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(`(code ILIKE $${idx} OR name ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<ListWardsQueryRow>(
        client,
        buildListWardsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      if (rows.length === 0) return wrapOptionalPagination([], meta);

      const wardIds = rows.map((w) => w.id);
      const roomRes = await client.query<ListWardsQueryRow2>(LIST_WARDS_SELECT_ROOMS_SQL, [
        orgId,
        wardIds,
      ]);

      const roomIds = roomRes.rows.map((r) => r.id);
      const bedsByRoom = new Map<string, BedView[]>();
      if (roomIds.length > 0) {
        const bedRes = await client.query<ListWardsQueryRow3>(LIST_WARDS_SELECT_BEDS_SQL, [
          orgId,
          roomIds,
        ]);

        for (const b of bedRes.rows) {
          const list = bedsByRoom.get(b.room_id) ?? [];
          list.push({
            id: b.id,
            room_id: b.room_id,
            code: b.code,
            daily_rate: b.daily_rate,
            is_active: b.is_active,
            is_occupied: b.active_admission_id !== null,
            active_admission_id: b.active_admission_id,
            active_pet_name: b.active_pet_name,
          });
          bedsByRoom.set(b.room_id, list);
        }
      }

      const roomsByWard = new Map<string, RoomView[]>();
      for (const r of roomRes.rows) {
        const list = roomsByWard.get(r.ward_id) ?? [];
        list.push({
          ...r,
          beds: bedsByRoom.get(r.id) ?? [],
        });
        roomsByWard.set(r.ward_id, list);
      }

      const items = rows.map((w) => ({
        ...w,
        rooms: roomsByWard.get(w.id) ?? [],
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createWard(
    auth: AuthContext,
    dto: CreateWardDto,
    correlationId: string,
  ): Promise<WardView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const manualCode = normalizeManualCode(dto.code);
    const normalizedName = dto.name.trim();
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const dupRes = await client.query<DuplicateFacilityNameCodeRow>(FIND_DUPLICATE_WARD_SQL, [
        orgId,
        branchId,
        null,
        manualCode,
        normalizedName,
      ]);
      if (
        manualCode !== null &&
        dupRes.rows.some((r) => r.code.trim().toLowerCase() === manualCode.toLowerCase())
      ) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode bangsal '${manualCode}' sudah terdaftar di cabang ini.`,
        });
      }
      if (dupRes.rows.some((r) => r.name.trim().toLowerCase() === normalizedName.toLowerCase())) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Nama bangsal '${normalizedName}' sudah terdaftar di cabang ini.`,
        });
      }

      const finalCode =
        manualCode ??
        (await generateUniqueCodeInTx(client, {
          prefix: 'BGS',
          segment: abbreviateCodeSegment(normalizedName, 3, 'BGS'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 40,
          existsCheck: async (candidate, tx) => {
            const existsRes = await tx.query<ExistsFlagRow>(EXISTS_WARD_CODE_ANY_SQL, [
              orgId,
              branchId,
              candidate,
            ]);
            return existsRes.rows.length > 0;
          },
        }));

      try {
        const ins = await client.query<ListWardsQueryRow>(CREATE_WARD_INSERT_WARDS_SQL, [
          orgId,
          branchId,
          finalCode,
          normalizedName,
          dto.is_isolation ?? false,
          dto.max_rooms ?? null,
        ]);
        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'hospital.ward.created',
          resourceType: 'Ward',
          resourceId: row.id,
          correlationId,
        });
        return { ...row, rooms: [] };
      } catch (err) {
        if (getPgErr(err).code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode bangsal '${finalCode}' sudah terdaftar di cabang ini.`,
          });
        }
        throw err;
      }
    });
  }

  async updateWard(
    auth: AuthContext,
    wardId: string,
    dto: UpdateWardDto,
    correlationId: string,
  ): Promise<WardView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const nextCode = dto.code !== undefined ? dto.code.trim().toUpperCase() : null;
    const nextName = dto.name !== undefined ? dto.name.trim() : null;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<CreateRoomQueryRow>(LOCK_WARD_FOR_UPDATE_IN_BRANCH_SQL, [
        wardId,
        orgId,
        branchId,
      ]);
      if (lockRes.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Bangsal tidak ditemukan pada cabang ini.',
        });
      }

      if (nextCode !== null || nextName !== null) {
        const dupRes = await client.query<DuplicateFacilityNameCodeRow>(FIND_DUPLICATE_WARD_SQL, [
          orgId,
          branchId,
          wardId,
          nextCode,
          nextName,
        ]);
        if (
          nextCode !== null &&
          dupRes.rows.some((r) => r.code.trim().toLowerCase() === nextCode.toLowerCase())
        ) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode bangsal '${nextCode}' sudah terdaftar di cabang ini.`,
          });
        }
        if (
          nextName !== null &&
          dupRes.rows.some((r) => r.name.trim().toLowerCase() === nextName.toLowerCase())
        ) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Nama bangsal '${nextName}' sudah terdaftar di cabang ini.`,
          });
        }
      }

      if (dto.max_rooms !== undefined && dto.max_rooms !== null) {
        const countRes = await client.query<FacilityCountRow>(COUNT_ACTIVE_WARD_ROOMS_SQL, [
          orgId,
          wardId,
        ]);
        const activeRoomCount = countRes.rows[0]?.count ?? 0;
        if (dto.max_rooms < activeRoomCount) {
          const message = `Batas maksimal ruang tidak boleh lebih kecil dari jumlah ruang aktif saat ini (${activeRoomCount} ruang).`;
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message,
            details: [
              {
                field: 'max_rooms',
                code: 'WARD_CAPACITY_BELOW_CURRENT',
                message,
                current: activeRoomCount,
                limit: dto.max_rooms,
              },
            ],
          });
        }
      }

      if (dto.is_active === false) {
        await client.query(LOCK_WARD_BEDS_FOR_UPDATE_SQL, [orgId, wardId]);
        const occRes = await client.query<FacilityOccupancyCheckRow>(CHECK_WARD_OCCUPANCY_SQL, [
          orgId,
          wardId,
        ]);
        if (occRes.rows[0]?.has_active_occupancy) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'BED_ALREADY_OCCUPIED',
            message:
              'Bangsal masih memiliki pasien rawat inap aktif dan tidak dapat dinonaktifkan sebelum seluruh pasien dipindahkan atau dipulangkan.',
          });
        }
      }

      const hasMaxRooms = dto.max_rooms !== undefined;
      try {
        const upd = await client.query<ListWardsQueryRow>(UPDATE_WARD_UPDATE_WARDS_SQL, [
          nextCode,
          nextName,
          dto.is_isolation ?? null,
          dto.is_active ?? null,
          hasMaxRooms,
          dto.max_rooms ?? null,
          wardId,
          orgId,
          branchId,
        ]);
        const row = upd.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Bangsal tidak ditemukan pada cabang ini.',
          });
        }

        const roomRes = await client.query<ListWardsQueryRow2>(LIST_WARDS_SELECT_ROOMS_SQL, [
          orgId,
          [wardId],
        ]);
        const roomIds = roomRes.rows.map((r) => r.id);
        const bedsByRoom = new Map<string, BedView[]>();
        if (roomIds.length > 0) {
          const bedRes = await client.query<ListWardsQueryRow3>(LIST_WARDS_SELECT_BEDS_SQL, [
            orgId,
            roomIds,
          ]);
          for (const b of bedRes.rows) {
            const list = bedsByRoom.get(b.room_id) ?? [];
            list.push({
              id: b.id,
              room_id: b.room_id,
              code: b.code,
              daily_rate: b.daily_rate,
              is_active: b.is_active,
              is_occupied: b.active_admission_id !== null,
              active_admission_id: b.active_admission_id,
              active_pet_name: b.active_pet_name,
            });
            bedsByRoom.set(b.room_id, list);
          }
        }

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'hospital.ward.updated',
          resourceType: 'Ward',
          resourceId: row.id,
          correlationId,
        });

        return {
          ...row,
          rooms: roomRes.rows.map((r) => ({
            ...r,
            beds: bedsByRoom.get(r.id) ?? [],
          })),
        };
      } catch (err) {
        if (getPgErr(err).code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode bangsal '${nextCode ?? ''}' sudah terdaftar di cabang ini.`,
          });
        }
        throw err;
      }
    });
  }

  async deleteWard(
    auth: AuthContext,
    wardId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<CreateRoomQueryRow>(LOCK_WARD_FOR_UPDATE_IN_BRANCH_SQL, [
        wardId,
        orgId,
        branchId,
      ]);
      if (lockRes.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Bangsal tidak ditemukan pada cabang ini.',
        });
      }

      await client.query(LOCK_WARD_ROOMS_FOR_UPDATE_SQL, [orgId, wardId]);
      await client.query(LOCK_WARD_BEDS_FOR_UPDATE_SQL, [orgId, wardId]);

      const occRes = await client.query<FacilityOccupancyCheckRow>(CHECK_WARD_OCCUPANCY_SQL, [
        orgId,
        wardId,
      ]);
      const occ = occRes.rows[0];
      if (occ?.has_active_occupancy) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'BED_ALREADY_OCCUPIED',
          message:
            'Bangsal tidak dapat dihapus karena masih memiliki pasien rawat inap aktif atau bed yang sedang terisi.',
        });
      }

      const mode = occ?.has_any_assignment ? 'soft_delete' : 'hard_delete';
      if (occ?.has_any_assignment) {
        await client.query(SOFT_DELETE_WARD_BEDS_SQL, [orgId, wardId]);
        await client.query(SOFT_DELETE_WARD_ROOMS_SQL, [orgId, wardId]);
        await client.query(SOFT_DELETE_WARD_SQL, [orgId, wardId, branchId]);
      } else {
        await client.query(HARD_DELETE_WARD_BEDS_SQL, [orgId, wardId]);
        await client.query(HARD_DELETE_WARD_ROOMS_SQL, [orgId, wardId]);
        await client.query(HARD_DELETE_WARD_SQL, [orgId, wardId, branchId]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.ward.deleted',
        resourceType: 'Ward',
        resourceId: wardId,
        correlationId,
        metadata: { mode },
      });

      return { deleted: true, id: wardId };
    });
  }

  async createRoom(
    auth: AuthContext,
    wardId: string,
    dto: CreateRoomDto,
    correlationId: string,
  ): Promise<RoomView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const manualCode = normalizeManualCode(dto.code);
    const normalizedName = dto.name.trim();
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const wardRes = await client.query<ParentWardCapacityRow>(CREATE_ROOM_SELECT_WARDS_SQL, [
        wardId,
        orgId,
        branchId,
      ]);
      const parentWard = wardRes.rows[0];
      if (!parentWard) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Bangsal tidak ditemukan pada cabang ini.',
        });
      }

      if (parentWard.max_rooms !== null) {
        const countRes = await client.query<FacilityCountRow>(COUNT_ACTIVE_WARD_ROOMS_SQL, [
          orgId,
          wardId,
        ]);
        const activeRoomCount = countRes.rows[0]?.count ?? 0;
        if (activeRoomCount >= parentWard.max_rooms) {
          const message = `Kapasitas ruang pada bangsal ini sudah penuh (${activeRoomCount}/${parentWard.max_rooms} ruang). Tingkatkan batas maksimal bangsal atau gunakan bangsal lain.`;
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message,
            details: [
              {
                field: 'ward_id',
                code: 'WARD_CAPACITY_FULL',
                message,
                current: activeRoomCount,
                limit: parentWard.max_rooms,
              },
            ],
          });
        }
      }

      const dupRes = await client.query<DuplicateFacilityNameCodeRow>(FIND_DUPLICATE_ROOM_SQL, [
        orgId,
        wardId,
        null,
        manualCode,
        normalizedName,
      ]);
      if (
        manualCode !== null &&
        dupRes.rows.some((r) => r.code.trim().toLowerCase() === manualCode.toLowerCase())
      ) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode ruang '${manualCode}' sudah terdaftar di bangsal ini.`,
        });
      }
      if (dupRes.rows.some((r) => r.name.trim().toLowerCase() === normalizedName.toLowerCase())) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Nama ruang '${normalizedName}' sudah terdaftar di bangsal ini.`,
        });
      }

      const finalCode =
        manualCode ??
        (await generateUniqueCodeInTx(client, {
          prefix: 'RG',
          segment: abbreviateCodeSegment(normalizedName, 3, 'RNG'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 40,
          existsCheck: async (candidate, tx) => {
            const existsRes = await tx.query<ExistsFlagRow>(EXISTS_ROOM_CODE_ANY_SQL, [
              orgId,
              wardId,
              candidate,
            ]);
            return existsRes.rows.length > 0;
          },
        }));

      try {
        const ins = await client.query<ListWardsQueryRow2>(CREATE_ROOM_INSERT_ROOMS_SQL, [
          orgId,
          wardId,
          finalCode,
          normalizedName,
          dto.max_beds ?? null,
        ]);
        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'hospital.room.created',
          resourceType: 'Room',
          resourceId: row.id,
          correlationId,
        });
        return { ...row, beds: [] };
      } catch (err) {
        if (getPgErr(err).code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode ruang '${finalCode}' sudah terdaftar di bangsal ini.`,
          });
        }
        throw err;
      }
    });
  }

  async updateRoom(
    auth: AuthContext,
    roomId: string,
    dto: UpdateRoomDto,
    correlationId: string,
  ): Promise<RoomView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const nextCode = dto.code !== undefined ? dto.code.trim().toUpperCase() : null;
    const nextName = dto.name !== undefined ? dto.name.trim() : null;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<LockRoomForUpdateQueryRow>(
        LOCK_ROOM_FOR_UPDATE_IN_BRANCH_SQL,
        [roomId, orgId, branchId],
      );
      const lockedRoom = lockRes.rows[0];
      if (!lockedRoom) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Ruang rawat tidak ditemukan pada cabang ini.',
        });
      }

      if (nextCode !== null || nextName !== null) {
        const dupRes = await client.query<DuplicateFacilityNameCodeRow>(FIND_DUPLICATE_ROOM_SQL, [
          orgId,
          lockedRoom.ward_id,
          roomId,
          nextCode,
          nextName,
        ]);
        if (
          nextCode !== null &&
          dupRes.rows.some((r) => r.code.trim().toLowerCase() === nextCode.toLowerCase())
        ) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode ruang '${nextCode}' sudah terdaftar di bangsal ini.`,
          });
        }
        if (
          nextName !== null &&
          dupRes.rows.some((r) => r.name.trim().toLowerCase() === nextName.toLowerCase())
        ) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Nama ruang '${nextName}' sudah terdaftar di bangsal ini.`,
          });
        }
      }

      if (dto.max_beds !== undefined && dto.max_beds !== null) {
        const countRes = await client.query<FacilityCountRow>(COUNT_ACTIVE_ROOM_BEDS_SQL, [
          orgId,
          roomId,
        ]);
        const activeBedCount = countRes.rows[0]?.count ?? 0;
        if (dto.max_beds < activeBedCount) {
          const message = `Batas maksimal tempat tidur tidak boleh lebih kecil dari jumlah tempat tidur aktif saat ini (${activeBedCount} tempat tidur).`;
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message,
            details: [
              {
                field: 'max_beds',
                code: 'ROOM_CAPACITY_BELOW_CURRENT',
                message,
                current: activeBedCount,
                limit: dto.max_beds,
              },
            ],
          });
        }
      }

      const hasMaxBeds = dto.max_beds !== undefined;
      try {
        const upd = await client.query<ListWardsQueryRow2>(UPDATE_ROOM_UPDATE_ROOMS_SQL, [
          nextCode,
          nextName,
          hasMaxBeds,
          dto.max_beds ?? null,
          roomId,
          orgId,
          branchId,
        ]);
        const row = upd.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Ruang rawat tidak ditemukan pada cabang ini.',
          });
        }

        const bedRes = await client.query<ListWardsQueryRow3>(LIST_WARDS_SELECT_BEDS_SQL, [
          orgId,
          [roomId],
        ]);
        const beds: BedView[] = bedRes.rows.map((b) => ({
          id: b.id,
          room_id: b.room_id,
          code: b.code,
          daily_rate: b.daily_rate,
          is_active: b.is_active,
          is_occupied: b.active_admission_id !== null,
          active_admission_id: b.active_admission_id,
          active_pet_name: b.active_pet_name,
        }));

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'hospital.room.updated',
          resourceType: 'Room',
          resourceId: row.id,
          correlationId,
        });

        return { ...row, beds };
      } catch (err) {
        if (getPgErr(err).code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode ruang '${nextCode ?? ''}' sudah terdaftar di bangsal ini.`,
          });
        }
        throw err;
      }
    });
  }

  async deleteRoom(
    auth: AuthContext,
    roomId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<CreateRoomQueryRow>(LOCK_ROOM_FOR_UPDATE_IN_BRANCH_SQL, [
        roomId,
        orgId,
        branchId,
      ]);
      if (lockRes.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Ruang rawat tidak ditemukan pada cabang ini.',
        });
      }

      await client.query(LOCK_ROOM_BEDS_FOR_UPDATE_SQL, [orgId, roomId]);
      const occRes = await client.query<FacilityOccupancyCheckRow>(CHECK_ROOM_OCCUPANCY_SQL, [
        orgId,
        roomId,
      ]);
      const occ = occRes.rows[0];
      if (occ?.has_active_occupancy) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'BED_ALREADY_OCCUPIED',
          message:
            'Ruang rawat tidak dapat dihapus karena masih memiliki bed yang sedang terisi atau dipakai penempatan aktif.',
        });
      }

      const mode = occ?.has_any_assignment ? 'soft_delete' : 'hard_delete';
      if (occ?.has_any_assignment) {
        await client.query(SOFT_DELETE_ROOM_BEDS_SQL, [orgId, roomId]);
        await client.query(SOFT_DELETE_ROOM_SQL, [orgId, roomId]);
      } else {
        await client.query(HARD_DELETE_ROOM_BEDS_SQL, [orgId, roomId]);
        await client.query(HARD_DELETE_ROOM_SQL, [orgId, roomId]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.room.deleted',
        resourceType: 'Room',
        resourceId: roomId,
        correlationId,
        metadata: { mode },
      });

      return { deleted: true, id: roomId };
    });
  }

  async createBed(
    auth: AuthContext,
    roomId: string,
    dto: CreateBedDto,
    correlationId: string,
  ): Promise<BedView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const manualCode = normalizeManualCode(dto.code);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const roomRes = await client.query<ParentRoomCapacityRow>(CREATE_BED_SELECT_ROOMS_SQL, [
        roomId,
        orgId,
        branchId,
      ]);
      const parentRoom = roomRes.rows[0];
      if (!parentRoom) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Ruang rawat tidak ditemukan pada cabang ini.',
        });
      }

      if (parentRoom.max_beds !== null) {
        const countRes = await client.query<FacilityCountRow>(COUNT_ACTIVE_ROOM_BEDS_SQL, [
          orgId,
          roomId,
        ]);
        const activeBedCount = countRes.rows[0]?.count ?? 0;
        if (activeBedCount >= parentRoom.max_beds) {
          const message = `Kapasitas tempat tidur pada ruang ini sudah penuh (${activeBedCount}/${parentRoom.max_beds} tempat tidur).`;
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message,
            details: [
              {
                field: 'room_id',
                code: 'ROOM_CAPACITY_FULL',
                message,
                current: activeBedCount,
                limit: parentRoom.max_beds,
              },
            ],
          });
        }
      }

      if (manualCode !== null) {
        const dupRes = await client.query<DuplicateBedCodeRow>(FIND_DUPLICATE_BED_SQL, [
          orgId,
          roomId,
          null,
          manualCode,
        ]);
        if (dupRes.rows.length > 0) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode tempat tidur '${manualCode}' sudah terdaftar di ruang ini.`,
          });
        }
      }

      let finalCode = manualCode;
      if (!finalCode) {
        const roomNameRes = await client.query<{ name: string | null }>(
          'SELECT name FROM rooms WHERE id = $1 AND organization_id = $2 LIMIT 1',
          [roomId, orgId],
        );
        const roomLabel = roomNameRes.rows[0]?.name?.trim() || parentRoom.code;
        finalCode = await generateUniqueCodeInTx(client, {
          prefix: 'BD',
          segment: abbreviateCodeSegment(roomLabel, 3, 'BED'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 40,
          existsCheck: async (candidate, tx) => {
            const existsRes = await tx.query<ExistsFlagRow>(EXISTS_BED_CODE_ANY_SQL, [
              orgId,
              roomId,
              candidate,
            ]);
            return existsRes.rows.length > 0;
          },
        });
      }

      try {
        const ins = await client.query<CreateBedQueryRow>(CREATE_BED_INSERT_BEDS_SQL, [
          orgId,
          roomId,
          finalCode,
          dto.daily_rate ?? null,
        ]);
        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'hospital.bed.created',
          resourceType: 'Bed',
          resourceId: row.id,
          correlationId,
        });
        return {
          ...row,
          is_occupied: false,
          active_admission_id: null,
          active_pet_name: null,
        };
      } catch (err) {
        if (getPgErr(err).code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode tempat tidur '${finalCode}' sudah terdaftar di ruang ini.`,
          });
        }
        throw err;
      }
    });
  }

  async updateBed(
    auth: AuthContext,
    bedId: string,
    dto: UpdateBedDto,
    correlationId: string,
  ): Promise<BedView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const nextCode = dto.code !== undefined ? dto.code.trim().toUpperCase() : null;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const bedCheckRes = await client.query<LockBedForUpdateQueryRow>(
        LOCK_BED_FOR_UPDATE_IN_BRANCH_SQL,
        [bedId, orgId, branchId],
      );
      const bedCheck = bedCheckRes.rows[0];
      if (!bedCheck) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Bed rawat inap tidak ditemukan.',
        });
      }
      if (dto.is_active === false && bedCheck.has_active_assignment) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'BED_ALREADY_OCCUPIED',
          message:
            'Bed rawat inap sedang ditempati pasien aktif dan tidak dapat dinonaktifkan sebelum pasien dipindahkan atau dipulangkan.',
        });
      }

      if (nextCode !== null) {
        const dupRes = await client.query<DuplicateBedCodeRow>(FIND_DUPLICATE_BED_SQL, [
          orgId,
          bedCheck.room_id,
          bedId,
          nextCode,
        ]);
        if (dupRes.rows.length > 0) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode tempat tidur '${nextCode}' sudah terdaftar di ruang ini.`,
          });
        }
      }

      try {
        const upd = await client.query<CreateBedQueryRow>(UPDATE_BED_UPDATE_BEDS_SQL, [
          nextCode,
          dto.daily_rate ?? null,
          dto.is_active ?? null,
          bedId,
          orgId,
          branchId,
        ]);
        const row = upd.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Bed rawat inap tidak ditemukan.',
          });
        }
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'hospital.bed.updated',
          resourceType: 'Bed',
          resourceId: row.id,
          correlationId,
        });
        return {
          ...row,
          is_occupied: bedCheck.has_active_assignment,
          active_admission_id: null,
          active_pet_name: null,
        };
      } catch (err) {
        if (getPgErr(err).code === '23505') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode tempat tidur '${nextCode ?? ''}' sudah terdaftar di ruang ini.`,
          });
        }
        throw err;
      }
    });
  }

  async deleteBed(
    auth: AuthContext,
    bedId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const bedCheckRes = await client.query<LockBedForDeleteQueryRow>(
        LOCK_BED_FOR_DELETE_IN_BRANCH_SQL,
        [bedId, orgId, branchId],
      );
      const bedCheck = bedCheckRes.rows[0];
      if (!bedCheck) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Bed rawat inap tidak ditemukan.',
        });
      }
      if (bedCheck.has_active_assignment) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'BED_ALREADY_OCCUPIED',
          message:
            'Bed rawat inap sedang ditempati pasien aktif dan tidak dapat dihapus sebelum pasien dipindahkan atau dipulangkan.',
        });
      }

      const mode = bedCheck.has_any_assignment ? 'soft_delete' : 'hard_delete';
      if (bedCheck.has_any_assignment) {
        await client.query(SOFT_DELETE_BED_SQL, [orgId, bedId]);
      } else {
        await client.query(HARD_DELETE_BED_SQL, [orgId, bedId]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.bed.deleted',
        resourceType: 'Bed',
        resourceId: bedId,
        correlationId,
        metadata: { mode },
      });

      return { deleted: true, id: bedId };
    });
  }

  // ===========================================================================
  // ADMISSIONS, WARD BOARD & BED ASSIGNMENTS
  // ===========================================================================

  async listAdmissions(
    auth: AuthContext,
    query: {
      ward_id?: string;
      status?: string;
      acuity_level?: string;
      page?: string;
      page_size?: string;
    },
  ): Promise<AdmissionView[] | EnvelopedPayload<AdmissionView[]>> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const status = query.status?.trim();
    if (status && !(ADMISSION_STATUSES as readonly string[]).includes(status)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter status rawat inap tidak valid.',
      });
    }
    const acuityLevel = query.acuity_level?.trim();
    if (acuityLevel && !(ACUITY_LEVELS as readonly string[]).includes(acuityLevel)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter tingkat kegawatan (acuity_level) tidak valid.',
      });
    }
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['a.organization_id = $1', 'a.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];
      if (status) {
        params.push(status);
        clauses.push(`a.status = $${params.length}::"AdmissionStatus"`);
      }
      if (acuityLevel) {
        params.push(acuityLevel);
        clauses.push(`a.acuity_level = $${params.length}::"AcuityLevel"`);
      }
      if (query.ward_id) {
        params.push(query.ward_id);
        clauses.push(`w.id = $${params.length}`);
      }

      const { rows, meta } = await queryPaginatedRows<ListAdmissionsQueryRow>(
        client,
        buildListAdmissionsSELECTAdmissionsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const items = rows.map((row) => ({
        ...row,
        admitted_at: toIso(row.admitted_at),
        discharged_at: toIsoOrNull(row.discharged_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  private async validateActiveBedInBranch(
    client: PoolClient,
    orgId: string,
    branchId: string,
    bedId: string,
  ): Promise<void> {
    const res = await client.query<CreateRoomQueryRow>(
      VALIDATE_ACTIVE_BED_IN_BRANCH_SELECT_BEDS_SQL,
      [bedId, orgId, branchId],
    );
    if (res.rows.length === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INACTIVE_FACILITY_RESOURCE',
        message: 'Bed, ruang, atau bangsal tidak aktif atau bukan milik cabang ini.',
      });
    }
  }

  async createAdmission(
    auth: AuthContext,
    dto: CreateAdmissionDto,
    correlationId: string,
  ): Promise<AdmissionView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const petRes = await client.query<CreateRoomQueryRow>(CREATE_ADMISSION_SELECT_PETS_SQL, [
        dto.pet_id,
        orgId,
      ]);
      if (petRes.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pasien hewan tidak ditemukan.',
        });
      }

      // Cegah admisi ganda aktif secara konkuren untuk pasien yang sama
      await client.query(CREATE_ADMISSION_ADVISORY_LOCK_PET_SQL, [orgId, dto.pet_id]);
      const activeAdmRes = await client.query<CreateRoomQueryRow>(
        CREATE_ADMISSION_FIND_ACTIVE_FOR_PET_SQL,
        [orgId, dto.pet_id],
      );
      if (activeAdmRes.rows.length > 0) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: 'Pasien hewan ini sudah memiliki sesi rawat inap yang masih aktif.',
        });
      }

      if (dto.attending_user_id) {
        const memberRes = await client.query<{ ok: number }>(VALIDATE_ORG_ACTIVE_MEMBER_SQL, [
          orgId,
          dto.attending_user_id,
        ]);
        if (memberRes.rows.length === 0) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Dokter penanggung jawab tidak ditemukan pada organisasi aktif.',
          });
        }
      }

      const ins = await client.query<CreateRoomQueryRow>(CREATE_ADMISSION_INSERT_ADMISSIONS_SQL, [
        orgId,
        branchId,
        dto.pet_id,
        dto.attending_user_id ?? auth.userId,
        dto.acuity_level ?? 'STABLE',
        dto.reason ?? null,
      ]);
      const admissionId = ins.rows[0]!.id;

      if (dto.bed_id) {
        await this.validateActiveBedInBranch(client, orgId, branchId, dto.bed_id);
        try {
          await client.query(CREATE_ADMISSION_INSERT_BED_ASSIGNMENTS_SQL, [
            orgId,
            admissionId,
            dto.bed_id,
          ]);
        } catch (err) {
          const pg = getPgErr(err);
          if (pg.code === '23505' && pg.constraint === 'uq_bed_assignments_active_bed') {
            throw new DomainException({
              status: HttpStatus.CONFLICT,
              code: 'CONFLICT',
              subCode: 'BED_ALREADY_OCCUPIED',
              message: 'Bed rawat inap tersebut sedang ditempati pasien lain.',
            });
          }
          if (pg.code === '23503') {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'INACTIVE_FACILITY_RESOURCE',
              message: 'Bed, ruang, atau bangsal tidak aktif atau sudah dihapus.',
            });
          }
          throw err;
        }
      }

      await this.outbox.publishInTx(client, {
        organizationId: orgId,
        branchId,
        aggregateType: 'Admission',
        aggregateId: admissionId,
        eventType: 'patient.admitted',
        correlationId,
        payload: {
          admission_id: admissionId,
          pet_id: dto.pet_id,
          branch_id: branchId,
          acuity_level: dto.acuity_level ?? 'STABLE',
        },
      });

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.admission.created',
        resourceType: 'Admission',
        resourceId: admissionId,
        correlationId,
        metadata: { pet_id: dto.pet_id, bed_id: dto.bed_id ?? null },
      });

      return this.getAdmissionInTx(client, orgId, admissionId);
    });
  }

  async getAdmission(
    auth: AuthContext,
    admissionId: string,
    correlationId: string,
    ipAddress?: string,
  ): Promise<AdmissionView> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const view = await this.getAdmissionInTx(client, orgId, admissionId);
      await this.audit.recordMedicalAccessInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? view.branch_id,
        actorUserId: auth.userId,
        petId: view.pet_id,
        resourceType: 'ADMISSION',
        resourceId: view.id,
        accessAction: 'VIEW',
        correlationId,
        ipAddress,
      });
      return view;
    });
  }

  private async getAdmissionInTx(
    client: PoolClient,
    orgId: string,
    admissionId: string,
  ): Promise<AdmissionView> {
    const res = await client.query<GetAdmissionInTxQueryRow>(
      GET_ADMISSION_IN_TX_SELECT_ADMISSIONS_SQL,
      [admissionId, orgId],
    );
    const row = res.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Data rawat inap (admission) tidak ditemukan.',
      });
    }

    const [baRes, monRes, nnRes, drRes, hoRes, fsRes, ftRes] = await Promise.all([
      client.query<GetAdmissionInTxQueryRow2>(GET_ADMISSION_IN_TX_SELECT_BED_ASSIGNMENTS_SQL, [
        admissionId,
        orgId,
      ]),
      client.query<GetAdmissionInTxQueryRow3>(GET_ADMISSION_IN_TX_SELECT_PATIENT_MONITORINGS_SQL, [
        admissionId,
        orgId,
      ]),
      client.query<GetAdmissionInTxQueryRow4>(GET_ADMISSION_IN_TX_SELECT_NURSING_NOTES_SQL, [
        admissionId,
        orgId,
      ]),
      client.query<GetAdmissionInTxQueryRow5>(GET_ADMISSION_IN_TX_SELECT_DOCTOR_ROUNDS_SQL, [
        admissionId,
        orgId,
      ]),
      client.query<GetAdmissionInTxQueryRow6>(GET_ADMISSION_IN_TX_SELECT_HANDOVERS_SQL, [
        admissionId,
        orgId,
      ]),
      client.query<GetAdmissionInTxQueryRow7>(GET_ADMISSION_IN_TX_SELECT_FEEDING_SCHEDULES_SQL, [
        admissionId,
        orgId,
      ]),
      client.query<GetAdmissionInTxQueryRow8>(
        GET_ADMISSION_IN_TX_SELECT_FLUID_THERAPY_RECORDS_SQL,
        [admissionId, orgId],
      ),
    ]);

    const activeBa = baRes.rows.find((b) => b.released_at === null);

    return {
      ...row,
      admitted_at: toIso(row.admitted_at),
      discharged_at: toIsoOrNull(row.discharged_at),
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
      active_bed_id: activeBa?.bed_id ?? null,
      active_bed_code: activeBa?.bed_code ?? null,
      active_ward_id: activeBa?.ward_id ?? null,
      active_ward_name: activeBa?.ward_name ?? null,
      bed_assignments: baRes.rows.map((b) => ({
        id: b.id,
        admission_id: b.admission_id,
        bed_id: b.bed_id,
        bed_code: b.bed_code,
        room_name: b.room_name,
        ward_name: b.ward_name,
        assigned_at: toIso(b.assigned_at),
        released_at: toIsoOrNull(b.released_at),
        transfer_reason: b.transfer_reason,
      })),
      monitorings: monRes.rows.map((m) => ({
        ...m,
        observed_at: toIso(m.observed_at),
        created_at: toIso(m.created_at),
      })),
      nursing_notes: nnRes.rows.map((n) => ({
        ...n,
        recorded_at: toIso(n.recorded_at),
      })),
      doctor_rounds: drRes.rows.map((d) => ({
        ...d,
        rounded_at: toIso(d.rounded_at),
      })),
      handovers: hoRes.rows.map((h) => ({
        ...h,
        handed_over_at: toIso(h.handed_over_at),
      })),
      feeding_schedules: fsRes.rows.map((f) => ({
        ...f,
        created_at: toIso(f.created_at),
      })),
      fluid_therapies: ftRes.rows.map((ft) => ({
        ...ft,
        started_at: toIso(ft.started_at),
        ended_at: toIsoOrNull(ft.ended_at),
      })),
    };
  }

  async updateAdmission(
    auth: AuthContext,
    admissionId: string,
    dto: UpdateAdmissionDto,
    correlationId: string,
  ): Promise<AdmissionView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<LockAdmissionForMutationRow>(
        LOCK_ADMISSION_FOR_MUTATION_SQL,
        [admissionId, orgId, branchId],
      );
      const cur = existing.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data rawat inap tidak ditemukan pada cabang ini.',
        });
      }
      if (cur.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Data rawat inap telah berubah. Muat ulang terlebih dahulu.',
        });
      }
      if ((ADMISSION_DISCHARGE_OUTCOMES as readonly string[]).includes(cur.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Sesi rawat inap yang sudah pulang, dirujuk, atau meninggal tidak dapat diubah lagi.',
        });
      }

      if (dto.attending_user_id) {
        const memberRes = await client.query<{ ok: number }>(VALIDATE_ORG_ACTIVE_MEMBER_SQL, [
          orgId,
          dto.attending_user_id,
        ]);
        if (memberRes.rows.length === 0) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Dokter penanggung jawab tidak ditemukan pada organisasi aktif.',
          });
        }
      }

      const sets = ['version = version + 1', 'updated_at = NOW()'];
      const vals: unknown[] = [admissionId, orgId, branchId];
      let idx = 4;

      if (dto.acuity_level !== undefined) {
        sets.push(`acuity_level = $${idx++}::"AcuityLevel"`);
        vals.push(dto.acuity_level);
      }
      if (dto.reason !== undefined) {
        sets.push(`reason = $${idx++}`);
        vals.push(dto.reason === null ? null : dto.reason.trim() || null);
      }
      if (dto.attending_user_id !== undefined) {
        sets.push(`attending_user_id = $${idx++}::uuid`);
        vals.push(dto.attending_user_id);
      }

      try {
        await client.query(buildUpdateAdmissionSql(sets.join(', ')), vals);
      } catch (err) {
        if (getPgErr(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Dokter penanggung jawab tidak ditemukan.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.admission.updated',
        resourceType: 'Admission',
        resourceId: admissionId,
        correlationId,
        metadata: {
          acuity_level: dto.acuity_level ?? null,
          reason_updated: dto.reason !== undefined,
          attending_user_id_updated: dto.attending_user_id !== undefined,
        },
      });

      return this.getAdmissionInTx(client, orgId, admissionId);
    });
  }

  async deleteAdmission(
    auth: AuthContext,
    admissionId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<LockAdmissionForMutationRow>(
        LOCK_ADMISSION_FOR_MUTATION_SQL,
        [admissionId, orgId, branchId],
      );
      const cur = existing.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data rawat inap tidak ditemukan pada cabang ini.',
        });
      }
      if (ADMISSION_TERMINAL_STATUSES.has(cur.status)) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Sesi rawat inap yang sudah selesai (pulang/dirujuk/meninggal) bersifat permanen demi keutuhan rekam medis dan tidak dapat dihapus.',
        });
      }

      const depRes = await client.query<CheckAdmissionDependenciesRow>(
        CHECK_ADMISSION_DEPENDENCIES_SQL,
        [orgId, admissionId],
      );
      const deps = depRes.rows[0];
      if (deps?.has_active_invoice) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Sesi rawat inap ini sudah memiliki faktur atau tagihan aktif sehingga tidak dapat dihapus. Batalkan (Void) faktur terlebih dahulu jika ingin menghapus.',
        });
      }
      if (
        deps?.has_clinical_dependencies ||
        deps?.has_monitorings ||
        deps?.has_handovers ||
        deps?.has_icu_logs
      ) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Sesi rawat inap ini sudah memiliki catatan pemantauan klinis, serah terima shift, log ICU, rekam medis, bedah, persetujuan, atau transfusi sehingga tidak dapat dihapus.',
        });
      }

      try {
        await client.query(UNLINK_EMERGENCY_CASES_BY_ADMISSION_SQL, [orgId, admissionId]);
        await client.query(DELETE_BED_ASSIGNMENTS_BY_ADMISSION_SQL, [orgId, admissionId]);
        await client.query(DELETE_NURSING_NOTES_BY_ADMISSION_SQL, [orgId, admissionId]);
        await client.query(DELETE_DOCTOR_ROUNDS_BY_ADMISSION_SQL, [orgId, admissionId]);
        await client.query(DELETE_FEEDING_SCHEDULES_BY_ADMISSION_SQL, [orgId, admissionId]);
        await client.query(DELETE_FLUID_THERAPY_RECORDS_BY_ADMISSION_SQL, [orgId, admissionId]);
        await client.query(DELETE_ADMISSION_SQL, [orgId, admissionId, branchId]);
      } catch (err) {
        if (getPgErr(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Sesi rawat inap ini sudah terhubung dengan rekam medis, tindakan bedah, persetujuan, atau transfusi sehingga tidak dapat dihapus.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.admission.deleted',
        resourceType: 'Admission',
        resourceId: admissionId,
        correlationId,
        metadata: { pet_id: cur.pet_id, status: cur.status },
      });

      return { deleted: true, id: admissionId };
    });
  }

  async updateAdmissionStatus(
    auth: AuthContext,
    admissionId: string,
    dto: UpdateAdmissionStatusDto,
    correlationId: string,
  ): Promise<AdmissionView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<UpdateAdmissionStatusQueryRow>(
        UPDATE_ADMISSION_STATUS_SELECT_ADMISSIONS_SQL,
        [admissionId, orgId, branchId],
      );
      const cur = existing.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data rawat inap tidak ditemukan.',
        });
      }
      if (cur.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Data rawat inap telah berubah. Muat ulang terlebih dahulu.',
        });
      }
      if (dto.status && dto.status !== cur.status) {
        const allowed = ADMISSION_STATUS_TRANSITIONS[cur.status] ?? [];
        if (!allowed.includes(dto.status)) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INVALID_STATE_TRANSITION',
            message: `Transisi rawat inap dari ${cur.status} ke ${dto.status} tidak diizinkan.`,
          });
        }
      }

      await client.query(UPDATE_ADMISSION_STATUS_UPDATE_ADMISSIONS_SQL, [
        dto.status ?? null,
        dto.acuity_level ?? null,
        admissionId,
        orgId,
      ]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.admission.updated',
        resourceType: 'Admission',
        resourceId: admissionId,
        correlationId,
        metadata: { status: dto.status ?? cur.status, acuity_level: dto.acuity_level ?? null },
      });

      return this.getAdmissionInTx(client, orgId, admissionId);
    });
  }

  async assignOrTransferBed(
    auth: AuthContext,
    admissionId: string,
    dto: AssignBedDto,
    correlationId: string,
  ): Promise<BedAssignmentView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const admRes = await client.query<AssignOrTransferBedQueryRow>(
        ASSIGN_OR_TRANSFER_BED_SELECT_ADMISSIONS_SQL,
        [admissionId, orgId, branchId],
      );
      const adm = admRes.rows[0];
      if (!adm) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data rawat inap tidak ditemukan pada cabang ini.',
        });
      }
      if ((ADMISSION_DISCHARGE_OUTCOMES as readonly string[]).includes(adm.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Tidak dapat menempatkan bed untuk pasien rawat inap yang sudah pulang.',
        });
      }

      await this.validateActiveBedInBranch(client, orgId, branchId, dto.bed_id);

      // Default: lepaskan bed aktif sebelumnya secara atomik saat pemindahan (kecuali release_current === false)
      if (dto.release_current !== false) {
        await client.query(ASSIGN_OR_TRANSFER_BED_UPDATE_BED_ASSIGNMENTS_SQL, [
          dto.transfer_reason ?? null,
          orgId,
          admissionId,
        ]);
      }

      try {
        const ins = await client.query<AssignOrTransferBedQueryRow2>(
          ASSIGN_OR_TRANSFER_BED_INSERT_BED_ASSIGNMENTS_SQL,
          [orgId, admissionId, dto.bed_id, dto.transfer_reason ?? null],
        );

        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'hospital.bed_assignment.assigned',
          resourceType: 'BedAssignment',
          resourceId: row.id,
          correlationId,
          metadata: { admission_id: admissionId, bed_id: dto.bed_id },
        });

        return {
          ...row,
          assigned_at: toIso(row.assigned_at),
          released_at: toIsoOrNull(row.released_at),
        };
      } catch (err) {
        const pg = getPgErr(err);
        if (pg.code === '23505' && pg.constraint === 'uq_bed_assignments_active_bed') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'BED_ALREADY_OCCUPIED',
            message: 'Bed tujuan sedang ditempati pasien lain.',
          });
        }
        if (pg.code === '23505' && pg.constraint === 'uq_bed_assignments_active_admission') {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'PATIENT_ALREADY_ASSIGNED_BED',
            message: 'Pasien masih menempati bed aktif lainnya.',
          });
        }
        if (pg.code === '23503') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INACTIVE_FACILITY_RESOURCE',
            message: 'Bed, ruang, atau bangsal tidak aktif atau sudah dihapus.',
          });
        }
        throw err;
      }
    });
  }

  // ===========================================================================
  // INPATIENT CARE LOGS (Append-only monitorings & handovers, notes, rounds, feeding, fluid)
  // ===========================================================================

  private async ensureActiveAdmissionInBranch(
    client: PoolClient,
    orgId: string,
    branchId: string,
    admissionId: string,
  ): Promise<void> {
    const res = await client.query<AssignOrTransferBedQueryRow>(
      ENSURE_ACTIVE_ADMISSION_IN_BRANCH_SELECT_ADMISSIONS_SQL,
      [admissionId, orgId, branchId],
    );
    const adm = res.rows[0];
    if (!adm) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Data rawat inap tidak ditemukan pada cabang ini.',
      });
    }
    if ((ADMISSION_DISCHARGE_OUTCOMES as readonly string[]).includes(adm.status)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_STATE_TRANSITION',
        message: 'Tidak dapat mencatat perawatan untuk pasien yang sudah pulang.',
      });
    }
  }

  async addMonitoring(
    auth: AuthContext,
    admissionId: string,
    dto: CreateMonitoringDto,
  ): Promise<PatientMonitoringView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.ensureActiveAdmissionInBranch(client, orgId, branchId, admissionId);
      const ins = await client.query<GetAdmissionInTxQueryRow3>(
        ADD_MONITORING_INSERT_PATIENT_MONITORINGS_SQL,
        [
          orgId,
          admissionId,
          dto.observation_code.trim().toUpperCase(),
          dto.numeric_value ?? null,
          dto.text_value ?? null,
          dto.unit ?? null,
          dto.observed_at ?? null,
          auth.userId,
        ],
      );
      const r = ins.rows[0]!;
      return { ...r, observed_at: toIso(r.observed_at), created_at: toIso(r.created_at) };
    });
  }

  async addNursingNote(
    auth: AuthContext,
    admissionId: string,
    dto: CreateNursingNoteDto,
  ): Promise<NursingNoteView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.ensureActiveAdmissionInBranch(client, orgId, branchId, admissionId);
      const ins = await client.query<GetAdmissionInTxQueryRow4>(
        ADD_NURSING_NOTE_INSERT_NURSING_NOTES_SQL,
        [orgId, admissionId, auth.userId, dto.content],
      );
      const r = ins.rows[0]!;
      return { ...r, recorded_at: toIso(r.recorded_at) };
    });
  }

  async addDoctorRound(
    auth: AuthContext,
    admissionId: string,
    dto: CreateDoctorRoundDto,
  ): Promise<DoctorRoundView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.ensureActiveAdmissionInBranch(client, orgId, branchId, admissionId);
      const ins = await client.query<GetAdmissionInTxQueryRow5>(
        ADD_DOCTOR_ROUND_INSERT_DOCTOR_ROUNDS_SQL,
        [orgId, admissionId, auth.userId, dto.assessment, dto.plan_update ?? null],
      );
      const r = ins.rows[0]!;
      return { ...r, rounded_at: toIso(r.rounded_at) };
    });
  }

  async addHandover(
    auth: AuthContext,
    admissionId: string,
    dto: CreateHandoverDto,
  ): Promise<HandoverView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.ensureActiveAdmissionInBranch(client, orgId, branchId, admissionId);
      if (dto.to_user_id) {
        const memberRes = await client.query<{ ok: number }>(VALIDATE_ORG_ACTIVE_MEMBER_SQL, [
          orgId,
          dto.to_user_id,
        ]);
        if (memberRes.rows.length === 0) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Staf penerima serah terima tidak ditemukan sebagai anggota aktif pada organisasi ini.',
          });
        }
      }
      const ins = await client.query<GetAdmissionInTxQueryRow6>(ADD_HANDOVER_INSERT_HANDOVERS_SQL, [
        orgId,
        admissionId,
        auth.userId,
        dto.to_user_id ?? null,
        dto.summary,
        dto.pending_tasks ?? null,
      ]);
      const r = ins.rows[0]!;
      return { ...r, handed_over_at: toIso(r.handed_over_at) };
    });
  }

  async addFeedingSchedule(
    auth: AuthContext,
    admissionId: string,
    dto: CreateFeedingScheduleDto,
  ): Promise<FeedingScheduleView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.ensureActiveAdmissionInBranch(client, orgId, branchId, admissionId);
      const ins = await client.query<GetAdmissionInTxQueryRow7>(
        ADD_FEEDING_SCHEDULE_INSERT_FEEDING_SCHEDULES_SQL,
        [orgId, admissionId, dto.diet_description, dto.amount_notes ?? null, dto.frequency_notes],
      );
      const r = ins.rows[0]!;
      return { ...r, created_at: toIso(r.created_at) };
    });
  }

  async addFluidTherapy(
    auth: AuthContext,
    admissionId: string,
    dto: CreateFluidTherapyDto,
  ): Promise<FluidTherapyView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.ensureActiveAdmissionInBranch(client, orgId, branchId, admissionId);
      const ins = await client.query<GetAdmissionInTxQueryRow8>(
        ADD_FLUID_THERAPY_INSERT_FLUID_THERAPY_RECORDS_SQL,
        [
          orgId,
          admissionId,
          dto.fluid_type,
          dto.rate_ml_per_hour ?? null,
          dto.volume_ml ?? null,
          dto.started_at ?? null,
          dto.ended_at ?? null,
          auth.userId,
          dto.notes ?? null,
        ],
      );
      const r = ins.rows[0]!;
      return { ...r, started_at: toIso(r.started_at), ended_at: toIsoOrNull(r.ended_at) };
    });
  }

  async dischargeAdmission(
    auth: AuthContext,
    admissionId: string,
    dto: DischargeAdmissionDto,
    correlationId: string,
  ): Promise<AdmissionView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const outcome = dto.outcome_status ?? 'DISCHARGED';
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<DischargeAdmissionQueryRow>(
        DISCHARGE_ADMISSION_SELECT_ADMISSIONS_SQL,
        [admissionId, orgId, branchId],
      );
      const cur = existing.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data rawat inap tidak ditemukan.',
        });
      }
      if (cur.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Data rawat inap telah berubah. Muat ulang terlebih dahulu.',
        });
      }
      if ((ADMISSION_DISCHARGE_OUTCOMES as readonly string[]).includes(cur.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Pasien sudah berada pada status terminal ${cur.status}.`,
        });
      }

      // Lepaskan bed aktif secara atomik
      await client.query(DISCHARGE_ADMISSION_UPDATE_BED_ASSIGNMENTS_SQL, [orgId, admissionId]);

      await client.query(DISCHARGE_ADMISSION_UPDATE_ADMISSIONS_SQL, [outcome, admissionId, orgId]);

      await this.outbox.publishInTx(client, {
        organizationId: orgId,
        branchId,
        aggregateType: 'Admission',
        aggregateId: admissionId,
        eventType: 'patient.discharged',
        correlationId,
        payload: {
          admission_id: admissionId,
          pet_id: cur.pet_id,
          branch_id: branchId,
          outcome_status: outcome,
          discharge_summary_id: dto.discharge_summary_id ?? null,
        },
      });

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.admission.discharged',
        resourceType: 'Admission',
        resourceId: admissionId,
        correlationId,
        metadata: { outcome_status: outcome },
      });

      return this.getAdmissionInTx(client, orgId, admissionId);
    });
  }

  // ===========================================================================
  // EMERGENCY & TRIAGE
  // ===========================================================================

  async listEmergencyCases(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<EmergencyCaseView[] | EnvelopedPayload<EmergencyCaseView[]>> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<ListEmergencyCasesQueryRow>(
        client,
        LIST_EMERGENCY_CASES_SELECT_EMERGENCY_CASES_SQL,
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );

      const caseIds = rows.map((r) => r.id);
      const triagesByCase = new Map<string, TriageAssessmentView[]>();
      if (caseIds.length > 0) {
        const triRes = await client.query<ListEmergencyCasesQueryRow2>(
          LIST_EMERGENCY_CASES_SELECT_TRIAGE_ASSESSMENTS_SQL,
          [orgId, caseIds],
        );
        for (const t of triRes.rows) {
          const list = triagesByCase.get(t.emergency_case_id) ?? [];
          list.push({ ...t, assessed_at: toIso(t.assessed_at) });
          triagesByCase.set(t.emergency_case_id, list);
        }
      }

      const items = rows.map((r) => ({
        ...r,
        arrival_at: toIso(r.arrival_at),
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
        triages: triagesByCase.get(r.id) ?? [],
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createEmergencyCase(
    auth: AuthContext,
    dto: CreateEmergencyCaseDto,
    correlationId: string,
  ): Promise<EmergencyCaseView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const petRes = await client.query<CreateEmergencyCaseQueryRow>(
        CREATE_EMERGENCY_CASE_SELECT_PETS_SQL,
        [dto.pet_id, orgId],
      );
      const pet = petRes.rows[0];
      if (!pet) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pasien hewan tidak ditemukan.',
        });
      }

      if (dto.admission_id) {
        const admRes = await client.query<CreateRoomQueryRow>(
          VALIDATE_ADMISSION_FOR_PET_IN_BRANCH_SQL,
          [dto.admission_id, orgId, branchId, dto.pet_id],
        );
        if (admRes.rows.length === 0) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Sesi rawat inap tidak ditemukan atau tidak sesuai dengan pasien dan cabang aktif.',
          });
        }
      }

      const ins = await client.query<CreateEmergencyCaseQueryRow2>(
        CREATE_EMERGENCY_CASE_INSERT_EMERGENCY_CASES_SQL,
        [
          orgId,
          branchId,
          dto.pet_id,
          dto.admission_id ?? null,
          dto.chief_complaint,
          dto.acuity_level ?? 'SERIOUS',
        ],
      );

      const row = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.emergency.created',
        resourceType: 'EmergencyCase',
        resourceId: row.id,
        correlationId,
      });

      return {
        ...row,
        pet_name: pet.name,
        invoice_id: null,
        invoice_number: null,
        invoice_status: null,
        arrival_at: toIso(row.arrival_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
        triages: [],
      };
    });
  }

  async updateEmergencyCase(
    auth: AuthContext,
    emergencyCaseId: string,
    dto: UpdateEmergencyCaseDto,
    correlationId: string,
  ): Promise<EmergencyCaseView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<LockEmergencyCaseRow>(
        LOCK_EMERGENCY_CASE_FOR_MUTATION_SQL,
        [emergencyCaseId, orgId, branchId],
      );
      const locked = lockRes.rows[0];
      if (!locked) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kasus gawat darurat tidak ditemukan pada cabang ini.',
        });
      }

      const upd = await client.query<UpdateEmergencyCaseQueryRow>(UPDATE_EMERGENCY_CASE_SQL, [
        dto.chief_complaint !== undefined ? dto.chief_complaint.trim() : null,
        dto.acuity_level ?? null,
        dto.status ?? null,
        emergencyCaseId,
        orgId,
        branchId,
      ]);
      const row = upd.rows[0]!;

      const triRes = await client.query<ListEmergencyCasesQueryRow2>(
        LIST_EMERGENCY_CASES_SELECT_TRIAGE_ASSESSMENTS_SQL,
        [orgId, [emergencyCaseId]],
      );

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.emergency_case.updated',
        resourceType: 'EmergencyCase',
        resourceId: emergencyCaseId,
        correlationId,
        metadata: { status: row.status, acuity_level: row.acuity_level },
      });

      return {
        ...row,
        pet_name: locked.pet_name,
        arrival_at: toIso(row.arrival_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
        triages: triRes.rows.map((t) => ({ ...t, assessed_at: toIso(t.assessed_at) })),
      };
    });
  }

  async deleteEmergencyCase(
    auth: AuthContext,
    emergencyCaseId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const lockRes = await client.query<LockEmergencyCaseRow>(
        LOCK_EMERGENCY_CASE_FOR_MUTATION_SQL,
        [emergencyCaseId, orgId, branchId],
      );
      const locked = lockRes.rows[0];
      if (!locked) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kasus gawat darurat tidak ditemukan pada cabang ini.',
        });
      }

      const activeInvRes = await client.query<{ invoice_number: string }>(
        CHECK_EMERGENCY_CASE_ACTIVE_INVOICE_SQL,
        [emergencyCaseId, orgId, branchId],
      );
      const activeInvoice = activeInvRes.rows[0];
      if (activeInvoice) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kasus IGD ini sudah memiliki faktur aktif (${activeInvoice.invoice_number}) sehingga tidak dapat dihapus. Batalkan (Void) faktur terlebih dahulu jika ingin menghapus.`,
        });
      }

      await client.query(DELETE_TRIAGE_ASSESSMENTS_BY_EMERGENCY_CASE_SQL, [orgId, emergencyCaseId]);
      await client.query(DELETE_EMERGENCY_CASE_SQL, [orgId, emergencyCaseId, branchId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.emergency_case.deleted',
        resourceType: 'EmergencyCase',
        resourceId: emergencyCaseId,
        correlationId,
        metadata: { pet_id: locked.pet_id, status: locked.status },
      });

      return { deleted: true, id: emergencyCaseId };
    });
  }

  async addTriageAssessment(
    auth: AuthContext,
    emergencyCaseId: string,
    dto: CreateTriageDto,
    correlationId: string,
  ): Promise<TriageAssessmentView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const check = await client.query<CreateRoomQueryRow>(
        ADD_TRIAGE_ASSESSMENT_SELECT_EMERGENCY_CASES_SQL,
        [emergencyCaseId, orgId, branchId],
      );
      if (check.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kasus gawat darurat tidak ditemukan.',
        });
      }

      const ins = await client.query<ListEmergencyCasesQueryRow2>(
        ADD_TRIAGE_ASSESSMENT_INSERT_TRIAGE_ASSESSMENTS_SQL,
        [
          orgId,
          emergencyCaseId,
          dto.acuity_level,
          dto.vitals_summary ? JSON.stringify(dto.vitals_summary) : null,
          dto.notes ?? null,
          auth.userId,
        ],
      );

      await client.query(ADD_TRIAGE_ASSESSMENT_UPDATE_EMERGENCY_CASES_SQL, [
        dto.acuity_level,
        emergencyCaseId,
        orgId,
      ]);

      const row = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'hospital.triage.recorded',
        resourceType: 'TriageAssessment',
        resourceId: row.id,
        correlationId,
        metadata: { emergency_case_id: emergencyCaseId, acuity_level: dto.acuity_level },
      });

      return { ...row, assessed_at: toIso(row.assessed_at) };
    });
  }
}
