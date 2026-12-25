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
import { toIso, toIsoOrNull } from '../../common/utils/format.util';
import { getPgErrorInfo as getPgErr } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ADMISSION_DISCHARGE_OUTCOMES, ADMISSION_STATUS_TRANSITIONS } from './hospital.constants';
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
  UpdateAdmissionStatusDto,
  UpdateBedDto,
} from './hospital.dto';
import type {
  AdmissionView,
  AssignOrTransferBedQueryRow,
  AssignOrTransferBedQueryRow2,
  BedAssignmentView,
  BedView,
  CreateBedQueryRow,
  CreateEmergencyCaseQueryRow,
  CreateEmergencyCaseQueryRow2,
  CreateRoomQueryRow,
  DischargeAdmissionQueryRow,
  DoctorRoundView,
  EmergencyCaseView,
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
  NursingNoteView,
  PatientMonitoringView,
  RoomView,
  TriageAssessmentView,
  UpdateAdmissionStatusQueryRow,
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
  DISCHARGE_ADMISSION_SELECT_ADMISSIONS_SQL,
  DISCHARGE_ADMISSION_UPDATE_ADMISSIONS_SQL,
  DISCHARGE_ADMISSION_UPDATE_BED_ASSIGNMENTS_SQL,
  ENSURE_ACTIVE_ADMISSION_IN_BRANCH_SELECT_ADMISSIONS_SQL,
  GET_ADMISSION_IN_TX_SELECT_ADMISSIONS_SQL,
  GET_ADMISSION_IN_TX_SELECT_BED_ASSIGNMENTS_SQL,
  GET_ADMISSION_IN_TX_SELECT_DOCTOR_ROUNDS_SQL,
  GET_ADMISSION_IN_TX_SELECT_FEEDING_SCHEDULES_SQL,
  GET_ADMISSION_IN_TX_SELECT_FLUID_THERAPY_RECORDS_SQL,
  GET_ADMISSION_IN_TX_SELECT_HANDOVERS_SQL,
  GET_ADMISSION_IN_TX_SELECT_NURSING_NOTES_SQL,
  GET_ADMISSION_IN_TX_SELECT_PATIENT_MONITORINGS_SQL,
  LIST_EMERGENCY_CASES_SELECT_EMERGENCY_CASES_SQL,
  LIST_EMERGENCY_CASES_SELECT_TRIAGE_ASSESSMENTS_SQL,
  LIST_WARDS_SELECT_BEDS_SQL,
  LIST_WARDS_SELECT_ROOMS_SQL,
  LIST_WARDS_SELECT_WARDS_SQL,
  LOCK_BED_FOR_UPDATE_IN_BRANCH_SQL,
  UPDATE_ADMISSION_STATUS_SELECT_ADMISSIONS_SQL,
  UPDATE_ADMISSION_STATUS_UPDATE_ADMISSIONS_SQL,
  UPDATE_BED_UPDATE_BEDS_SQL,
  VALIDATE_ACTIVE_BED_IN_BRANCH_SELECT_BEDS_SQL,
  buildListAdmissionsSELECTAdmissionsSql,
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

  async listWards(auth: AuthContext): Promise<WardView[]> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const wardRes = await client.query<ListWardsQueryRow>(LIST_WARDS_SELECT_WARDS_SQL, [
        orgId,
        branchId,
      ]);
      if (wardRes.rows.length === 0) return [];

      const wardIds = wardRes.rows.map((w) => w.id);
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

      return wardRes.rows.map((w) => ({
        ...w,
        rooms: roomsByWard.get(w.id) ?? [],
      }));
    });
  }

  async createWard(
    auth: AuthContext,
    dto: CreateWardDto,
    correlationId: string,
  ): Promise<WardView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const ins = await client.query<ListWardsQueryRow>(CREATE_WARD_INSERT_WARDS_SQL, [
          orgId,
          branchId,
          dto.code.trim().toUpperCase(),
          dto.name.trim(),
          dto.is_isolation ?? false,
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
            message: `Kode bangsal ${dto.code} sudah digunakan di cabang ini.`,
          });
        }
        throw err;
      }
    });
  }

  async createRoom(
    auth: AuthContext,
    wardId: string,
    dto: CreateRoomDto,
    correlationId: string,
  ): Promise<RoomView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const wardRes = await client.query<CreateRoomQueryRow>(CREATE_ROOM_SELECT_WARDS_SQL, [
        wardId,
        orgId,
        branchId,
      ]);
      if (wardRes.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Bangsal tidak ditemukan pada cabang ini.',
        });
      }

      try {
        const ins = await client.query<ListWardsQueryRow2>(CREATE_ROOM_INSERT_ROOMS_SQL, [
          orgId,
          wardId,
          dto.code.trim().toUpperCase(),
          dto.name.trim(),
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
            message: `Kode ruang ${dto.code} sudah digunakan di bangsal ini.`,
          });
        }
        throw err;
      }
    });
  }

  async createBed(
    auth: AuthContext,
    roomId: string,
    dto: CreateBedDto,
    correlationId: string,
  ): Promise<BedView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const roomRes = await client.query<CreateRoomQueryRow>(CREATE_BED_SELECT_ROOMS_SQL, [
        roomId,
        orgId,
        branchId,
      ]);
      if (roomRes.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Ruang rawat tidak ditemukan pada cabang ini.',
        });
      }

      try {
        const ins = await client.query<CreateBedQueryRow>(CREATE_BED_INSERT_BEDS_SQL, [
          orgId,
          roomId,
          dto.code.trim().toUpperCase(),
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
            message: `Kode bed ${dto.code} sudah digunakan di ruang ini.`,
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
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const bedCheckRes = await client.query<{ id: string; has_active_assignment: boolean }>(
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

      const upd = await client.query<CreateBedQueryRow>(UPDATE_BED_UPDATE_BEDS_SQL, [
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
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['a.organization_id = $1', 'a.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];
      if (query.status) {
        params.push(query.status);
        clauses.push(`a.status = $${params.length}::"AdmissionStatus"`);
      }
      if (query.acuity_level) {
        params.push(query.acuity_level);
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
        arrival_at: toIso(row.arrival_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
        triages: [],
      };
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
