import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { OutboxService } from '../../common/outbox/outbox.service';
import { toIso, toIsoOrNull } from '../../common/utils/format.util';
import { getPgErrorInfo } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CalendarSyncService } from '../calendar/calendar-sync.service';
import { InventoryService } from '../inventory/inventory.service';
import { SURGERY_STATUSES } from './surgery.constants';
import type {
  CreateAnesthesiaObservationDto,
  CreateAnesthesiaRecordDto,
  CreateRecoveryRecordDto,
  CreateSurgeryChecklistDto,
  CreateSurgeryDto,
  CreateSurgicalNoteDto,
  RecordSurgeryMaterialDto,
  SetSurgeryTeamDto,
  SurgeryVersionDto,
  UpdateSurgeryDto,
} from './surgery.dto';
import type {
  AddAnesthesiaObservationQueryRow,
  AnesthesiaObservationView,
  AnesthesiaRecordView,
  CreateSurgeryQueryRow,
  GetSurgeryInTxQueryRow,
  GetSurgeryInTxQueryRow2,
  GetSurgeryInTxQueryRow3,
  GetSurgeryInTxQueryRow4,
  GetSurgeryInTxQueryRow5,
  GetSurgeryInTxQueryRow6,
  GetSurgeryInTxQueryRow7,
  GetSurgeryInTxQueryRow8,
  ListSurgeriesQueryRow,
  LockMutableSurgeryQueryRow,
  RecoveryRecordView,
  SetTeamQueryRow,
  SurgeryBatchSafetyRow,
  SurgeryChecklistView,
  SurgeryDeleteDependenciesRow,
  SurgeryMaterialUsageView,
  SurgeryTeamMemberView,
  SurgeryVariantPolicyRow,
  SurgeryView,
  SurgeryWarehouseCheckRow,
  SurgicalNoteView,
} from './surgery.types';
import {
  ADD_ANESTHESIA_OBSERVATION_INSERT_ANESTHESIA_OBSERVATIONS_SQL,
  ADD_ANESTHESIA_OBSERVATION_SELECT_ANESTHESIA_RECORDS_SQL,
  ADD_ANESTHESIA_RECORD_INSERT_ANESTHESIA_RECORDS_SQL,
  ADD_CHECKLIST_INSERT_SURGERY_CHECKLISTS_SQL,
  ADD_CHECKLIST_UPDATE_SURGERIES_SQL,
  ADD_RECOVERY_RECORD_INSERT_RECOVERY_RECORDS_SQL,
  ADD_RECOVERY_RECORD_UPDATE_SURGERIES_SQL,
  ADD_SURGICAL_NOTE_INSERT_SURGICAL_NOTES_SQL,
  CANCEL_SURGERY_UPDATE_SURGERIES_SQL,
  CHECK_SURGERY_DELETE_DEPENDENCIES_SQL,
  COMPLETE_SURGERY_UPDATE_ANESTHESIA_RECORDS_SQL,
  COMPLETE_SURGERY_UPDATE_FILE_ASSETS_SQL,
  COMPLETE_SURGERY_UPDATE_SURGERIES_SQL,
  COMPLETE_SURGERY_UPDATE_SURGICAL_NOTES_SQL,
  CREATE_SURGERY_INSERT_SURGERIES_SQL,
  CREATE_SURGERY_SELECT_PETS_SQL,
  DELETE_SURGERY_CHECKLISTS_SQL,
  DELETE_SURGERY_SQL,
  GET_SURGERY_IN_TX_SELECT_ANESTHESIA_OBSERVATIONS_SQL,
  GET_SURGERY_IN_TX_SELECT_ANESTHESIA_RECORDS_SQL,
  GET_SURGERY_IN_TX_SELECT_CONSENTS_SQL,
  GET_SURGERY_IN_TX_SELECT_RECOVERY_RECORDS_SQL,
  GET_SURGERY_IN_TX_SELECT_SURGERIES_SQL,
  GET_SURGERY_IN_TX_SELECT_SURGERY_CHECKLISTS_SQL,
  GET_SURGERY_IN_TX_SELECT_SURGERY_MATERIAL_USAGES_SQL,
  GET_SURGERY_IN_TX_SELECT_SURGERY_TEAM_MEMBERS_SQL,
  GET_SURGERY_IN_TX_SELECT_SURGICAL_NOTES_SQL,
  LOCK_MUTABLE_SURGERY_SELECT_SURGERIES_SQL,
  RECORD_MATERIAL_USAGE_INSERT_CONTROLLED_LOG_SQL,
  RECORD_MATERIAL_USAGE_INSERT_SURGERY_MATERIAL_USAGES_SQL,
  RECORD_MATERIAL_USAGE_SELECT_BATCH_SAFETY_SQL,
  RECORD_MATERIAL_USAGE_SELECT_VARIANT_POLICY_SQL,
  RECORD_MATERIAL_USAGE_SELECT_WAREHOUSE_SQL,
  SET_TEAM_DELETE_SURGERY_TEAM_MEMBERS_SQL,
  SET_TEAM_INSERT_SURGERY_TEAM_MEMBERS_SQL,
  START_SURGERY_SELECT_SURGERY_CHECKLISTS_SQL,
  START_SURGERY_UPDATE_SURGERIES_SQL,
  VALIDATE_ADMISSION_FOR_PET_IN_BRANCH_SQL,
  VALIDATE_ENCOUNTER_FOR_PET_IN_BRANCH_SQL,
  VALIDATE_OPERATING_ROOM_IN_BRANCH_SQL,
  VALIDATE_ORG_ACTIVE_MEMBERS_BY_IDS_SQL,
  buildListSurgeriesSELECTSurgeriesSql,
  buildUpdateSurgerySql,
} from './surgery.queries';

@Injectable()
export class SurgeryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly calendarSync: CalendarSyncService,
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

  async listSurgeries(
    auth: AuthContext,
    query: { status?: string; pet_id?: string; page?: string; page_size?: string },
  ): Promise<SurgeryView[] | EnvelopedPayload<SurgeryView[]>> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const status = query.status?.trim();
    if (status && !(SURGERY_STATUSES as readonly string[]).includes(status)) {
      throw new DomainException({
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_ERROR',
        message: 'Filter status pembedahan tidak valid.',
      });
    }
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['s.organization_id = $1', 's.branch_id = $2'];
      const params: unknown[] = [orgId, branchId];
      if (status) {
        params.push(status);
        clauses.push(`s.status = $${params.length}::"SurgeryStatus"`);
      }
      if (query.pet_id) {
        params.push(query.pet_id);
        clauses.push(`s.pet_id = $${params.length}`);
      }

      const { rows, meta } = await queryPaginatedRows<ListSurgeriesQueryRow>(
        client,
        buildListSurgeriesSELECTSurgeriesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 200 },
      );

      const items = rows.map((r) => ({
        ...r,
        invoice_id: r.invoice_id ?? null,
        invoice_number: r.invoice_number ?? null,
        invoice_status: r.invoice_status ?? null,
        scheduled_at: toIsoOrNull(r.scheduled_at),
        started_at: toIsoOrNull(r.started_at),
        completed_at: toIsoOrNull(r.completed_at),
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  private async validateOperatingRoomInBranch(
    client: PoolClient,
    orgId: string,
    branchId: string,
    operatingRoomId: string,
  ): Promise<void> {
    const roomRes = await client.query<{ id: string }>(VALIDATE_OPERATING_ROOM_IN_BRANCH_SQL, [
      operatingRoomId,
      orgId,
      branchId,
    ]);
    if (roomRes.rows.length === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INACTIVE_FACILITY_RESOURCE',
        message: 'Ruang operasi tidak ditemukan, tidak aktif, atau bukan milik cabang ini.',
      });
    }
  }

  async createSurgery(
    auth: AuthContext,
    dto: CreateSurgeryDto,
    correlationId: string,
  ): Promise<SurgeryView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const created = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const petRes = await client.query<CreateSurgeryQueryRow>(CREATE_SURGERY_SELECT_PETS_SQL, [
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

      if (dto.operating_room_id) {
        await this.validateOperatingRoomInBranch(client, orgId, branchId, dto.operating_room_id);
      }

      if (dto.encounter_id) {
        const encRes = await client.query<CreateSurgeryQueryRow>(
          VALIDATE_ENCOUNTER_FOR_PET_IN_BRANCH_SQL,
          [dto.encounter_id, orgId, branchId, dto.pet_id],
        );
        if (encRes.rows.length === 0) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message:
              'Kunjungan klinis tidak ditemukan atau tidak sesuai dengan pasien dan cabang aktif.',
          });
        }
      }

      if (dto.admission_id) {
        const admRes = await client.query<CreateSurgeryQueryRow>(
          VALIDATE_ADMISSION_FOR_PET_IN_BRANCH_SQL,
          [dto.admission_id, orgId, branchId, dto.pet_id],
        );
        if (admRes.rows.length === 0) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message:
              'Sesi rawat inap tidak ditemukan atau tidak sesuai dengan pasien dan cabang aktif.',
          });
        }
      }

      const initialStatus = dto.scheduled_at ? 'SCHEDULED' : 'REQUESTED';
      let ins;
      try {
        ins = await client.query<CreateSurgeryQueryRow>(CREATE_SURGERY_INSERT_SURGERIES_SQL, [
          orgId,
          branchId,
          dto.pet_id,
          dto.encounter_id ?? null,
          dto.admission_id ?? null,
          dto.operating_room_id ?? null,
          initialStatus,
          dto.procedure_name.trim(),
          dto.scheduled_at ?? null,
          dto.notes ?? null,
        ]);
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INACTIVE_FACILITY_RESOURCE',
            message:
              'Referensi ruang operasi, kunjungan, atau rawat inap tidak valid untuk cabang ini.',
          });
        }
        throw err;
      }

      const surgeryId = ins.rows[0]!.id;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'surgery.created',
        resourceType: 'Surgery',
        resourceId: surgeryId,
        correlationId,
        metadata: { pet_id: dto.pet_id, procedure_name: dto.procedure_name },
      });

      return this.getSurgeryInTx(client, orgId, surgeryId);
    });

    if (created.scheduled_at) {
      this.calendarSync.dispatchSurgeryBestEffort(orgId, created.id, 'UPSERT');
    }
    return created;
  }

  async updateSurgery(
    auth: AuthContext,
    surgeryId: string,
    dto: UpdateSurgeryDto,
    correlationId: string,
  ): Promise<SurgeryView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);

    const effectiveScheduledAt =
      dto.scheduled_at !== undefined ? dto.scheduled_at : dto.scheduled_start_at;
    const effectiveNotes = dto.notes !== undefined ? dto.notes : dto.anesthesia_plan;

    if (effectiveScheduledAt && dto.scheduled_end_at) {
      const startMs = new Date(effectiveScheduledAt).getTime();
      const endMs = new Date(dto.scheduled_end_at).getTime();
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs <= startMs) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_TIME_RANGE',
          message: 'Waktu selesai jadwal bedah harus lebih besar dari waktu mulai.',
        });
      }
    }

    const updated = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const cur = await this.lockMutableSurgery(client, orgId, branchId, surgeryId);
      if (!['REQUESTED', 'SCHEDULED', 'PREPARATION'].includes(cur.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Pembedahan berstatus ${cur.status} tidak dapat diubah setelah tindakan dimulai.`,
        });
      }
      if (cur.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Data pembedahan telah berubah. Muat ulang terlebih dahulu.',
        });
      }

      const sets = ['version = version + 1', 'updated_at = NOW()'];
      const vals: unknown[] = [surgeryId, orgId, branchId];
      let idx = 4;

      if (dto.procedure_name !== undefined) {
        sets.push(`procedure_name = $${idx++}`);
        vals.push(dto.procedure_name.trim());
      }
      if (effectiveScheduledAt !== undefined) {
        sets.push(`scheduled_at = $${idx++}::timestamptz`);
        vals.push(effectiveScheduledAt);
        if (cur.status === 'REQUESTED' && effectiveScheduledAt !== null) {
          sets.push(`status = 'SCHEDULED'::"SurgeryStatus"`);
        }
      }
      if (effectiveNotes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(effectiveNotes?.trim() || null);
      }
      if (dto.operating_room_id !== undefined) {
        if (dto.operating_room_id) {
          await this.validateOperatingRoomInBranch(client, orgId, branchId, dto.operating_room_id);
        }
        sets.push(`operating_room_id = $${idx++}`);
        vals.push(dto.operating_room_id);
      }

      try {
        await client.query(buildUpdateSurgerySql(sets.join(', ')), vals);
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INACTIVE_FACILITY_RESOURCE',
            message: 'Ruang operasi tidak ditemukan, tidak aktif, atau bukan milik cabang ini.',
          });
        }
        throw err;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'surgery.updated',
        resourceType: 'Surgery',
        resourceId: surgeryId,
        correlationId,
        metadata: {
          procedure_name: dto.procedure_name?.trim() ?? undefined,
          scheduled_end_at: dto.scheduled_end_at ?? undefined,
        },
      });

      return this.getSurgeryInTx(client, orgId, surgeryId);
    });

    if (updated.scheduled_at) {
      this.calendarSync.dispatchSurgeryBestEffort(orgId, updated.id, 'UPSERT');
    }
    return updated;
  }

  async deleteSurgery(
    auth: AuthContext,
    surgeryId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const { result, cancelCalendarPayload } = await this.prisma.withTenantTransaction(
      orgId,
      async (client) => {
        const res = await client.query<LockMutableSurgeryQueryRow>(
          LOCK_MUTABLE_SURGERY_SELECT_SURGERIES_SQL,
          [surgeryId, orgId, branchId],
        );
        const cur = res.rows[0];
        if (!cur) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Data pembedahan tidak ditemukan pada cabang ini.',
          });
        }

        if (!['REQUESTED', 'SCHEDULED', 'PREPARATION'].includes(cur.status)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'INVALID_STATE_TRANSITION',
            message:
              'Tindakan bedah yang sudah berjalan atau selesai tidak dapat dihapus karena merupakan bagian dari rekam medis permanen.',
          });
        }

        const depRes = await client.query<SurgeryDeleteDependenciesRow>(
          CHECK_SURGERY_DELETE_DEPENDENCIES_SQL,
          [orgId, surgeryId],
        );
        const deps = depRes.rows[0];
        if (deps?.has_anesthesia || deps?.has_notes || deps?.has_recovery) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'INVALID_STATE_TRANSITION',
            message:
              'Tindakan bedah yang sudah berjalan atau selesai tidak dapat dihapus karena merupakan bagian dari rekam medis permanen.',
          });
        }
        if (deps?.has_materials || deps?.has_consents) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'INVALID_STATE_TRANSITION',
            message:
              'Tindakan bedah yang sudah memiliki catatan pemakaian material atau persetujuan tindakan tidak dapat dihapus karena merupakan bagian dari rekam medis permanen.',
          });
        }

        const cancelPayload = await this.calendarSync
          .prepareSurgeryCancelPayloadInTx(client, orgId, surgeryId)
          .catch(() => null);

        await client.query(SET_TEAM_DELETE_SURGERY_TEAM_MEMBERS_SQL, [orgId, surgeryId]);
        await client.query(DELETE_SURGERY_CHECKLISTS_SQL, [orgId, surgeryId]);
        await client.query(DELETE_SURGERY_SQL, [orgId, surgeryId, branchId]);

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorUserId: auth.userId,
          action: 'surgery.deleted',
          resourceType: 'Surgery',
          resourceId: surgeryId,
          correlationId,
          metadata: { pet_id: cur.pet_id, previous_status: cur.status },
        });

        return {
          result: { deleted: true as const, id: surgeryId },
          cancelCalendarPayload: cancelPayload,
        };
      },
    );

    if (cancelCalendarPayload) {
      this.calendarSync.dispatchPrebuiltEventBestEffort(cancelCalendarPayload);
    }
    return result;
  }

  async getSurgery(
    auth: AuthContext,
    surgeryId: string,
    correlationId: string,
    ipAddress?: string,
  ): Promise<SurgeryView> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const view = await this.getSurgeryInTx(client, orgId, surgeryId);
      await this.audit.recordMedicalAccessInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? view.branch_id,
        actorUserId: auth.userId,
        petId: view.pet_id,
        resourceType: 'SURGERY',
        resourceId: view.id,
        accessAction: 'VIEW',
        correlationId,
        ipAddress,
      });
      return view;
    });
  }

  private async getSurgeryInTx(
    client: PoolClient,
    orgId: string,
    surgeryId: string,
  ): Promise<SurgeryView> {
    const res = await client.query<ListSurgeriesQueryRow>(GET_SURGERY_IN_TX_SELECT_SURGERIES_SQL, [
      surgeryId,
      orgId,
    ]);
    const row = res.rows[0];
    if (!row) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Data pembedahan tidak ditemukan.',
      });
    }

    const [teamRes, clRes, anesRes, noteRes, recRes, matRes, consentRes] = await Promise.all([
      client.query<GetSurgeryInTxQueryRow>(GET_SURGERY_IN_TX_SELECT_SURGERY_TEAM_MEMBERS_SQL, [
        surgeryId,
        orgId,
      ]),
      client.query<GetSurgeryInTxQueryRow2>(GET_SURGERY_IN_TX_SELECT_SURGERY_CHECKLISTS_SQL, [
        surgeryId,
        orgId,
      ]),
      client.query<GetSurgeryInTxQueryRow3>(GET_SURGERY_IN_TX_SELECT_ANESTHESIA_RECORDS_SQL, [
        surgeryId,
        orgId,
      ]),
      client.query<GetSurgeryInTxQueryRow4>(GET_SURGERY_IN_TX_SELECT_SURGICAL_NOTES_SQL, [
        surgeryId,
        orgId,
      ]),
      client.query<GetSurgeryInTxQueryRow5>(GET_SURGERY_IN_TX_SELECT_RECOVERY_RECORDS_SQL, [
        surgeryId,
        orgId,
      ]),
      client.query<GetSurgeryInTxQueryRow6>(GET_SURGERY_IN_TX_SELECT_SURGERY_MATERIAL_USAGES_SQL, [
        surgeryId,
        orgId,
      ]),
      client.query<GetSurgeryInTxQueryRow7>(GET_SURGERY_IN_TX_SELECT_CONSENTS_SQL, [
        orgId,
        surgeryId,
      ]),
    ]);

    const anesIds = anesRes.rows.map((a) => a.id);
    const obsByRecord = new Map<string, AnesthesiaObservationView[]>();
    if (anesIds.length > 0) {
      const obsRes = await client.query<GetSurgeryInTxQueryRow8>(
        GET_SURGERY_IN_TX_SELECT_ANESTHESIA_OBSERVATIONS_SQL,
        [orgId, anesIds],
      );
      for (const o of obsRes.rows) {
        const list = obsByRecord.get(o.anesthesia_record_id) ?? [];
        list.push({ ...o, observed_at: toIso(o.observed_at) });
        obsByRecord.set(o.anesthesia_record_id, list);
      }
    }

    return {
      ...row,
      invoice_id: row.invoice_id ?? null,
      invoice_number: row.invoice_number ?? null,
      invoice_status: row.invoice_status ?? null,
      scheduled_at: toIsoOrNull(row.scheduled_at),
      started_at: toIsoOrNull(row.started_at),
      completed_at: toIsoOrNull(row.completed_at),
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
      signed_consents_count: Number(consentRes.rows[0]?.cnt ?? 0),
      team_members: teamRes.rows.map((t) => ({
        id: t.id,
        surgery_id: t.surgery_id,
        user_id: t.user_id,
        user_name: t.user_name ?? undefined,
        role_in_surgery: t.role_in_surgery,
        created_at: toIso(t.created_at),
      })),
      checklists: clRes.rows.map((c) => ({ ...c, completed_at: toIso(c.completed_at) })),
      anesthesia_records: anesRes.rows.map((a) => ({
        ...a,
        induction_at: toIsoOrNull(a.induction_at),
        extubation_at: toIsoOrNull(a.extubation_at),
        finalized_at: toIsoOrNull(a.finalized_at),
        created_at: toIso(a.created_at),
        observations: obsByRecord.get(a.id) ?? [],
      })),
      surgical_notes: noteRes.rows.map((n) => ({
        ...n,
        finalized_at: toIsoOrNull(n.finalized_at),
        created_at: toIso(n.created_at),
      })),
      recovery_records: recRes.rows.map((r) => ({ ...r, recorded_at: toIso(r.recorded_at) })),
      material_usages: matRes.rows.map((m) => ({ ...m, created_at: toIso(m.created_at) })),
    };
  }

  private async lockMutableSurgery(
    client: PoolClient,
    orgId: string,
    branchId: string,
    surgeryId: string,
  ): Promise<{ status: string; version: number; pet_id: string }> {
    const res = await client.query<LockMutableSurgeryQueryRow>(
      LOCK_MUTABLE_SURGERY_SELECT_SURGERIES_SQL,
      [surgeryId, orgId, branchId],
    );
    const cur = res.rows[0];
    if (!cur) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Data pembedahan tidak ditemukan pada cabang ini.',
      });
    }
    if (cur.status === 'COMPLETED' || cur.status === 'CANCELLED') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_STATE_TRANSITION',
        message: `Pembedahan berstatus ${cur.status} telah dibekukan dan tidak dapat diubah.`,
      });
    }
    return cur;
  }

  async setTeam(
    auth: AuthContext,
    surgeryId: string,
    dto: SetSurgeryTeamDto,
    correlationId: string,
  ): Promise<SurgeryTeamMemberView[]> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const teamMembers = await this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.lockMutableSurgery(client, orgId, branchId, surgeryId);

      const uniqueUserIds = [...new Set(dto.members.map((m) => m.user_id))];
      const memberRes = await client.query<{ user_id: string }>(
        VALIDATE_ORG_ACTIVE_MEMBERS_BY_IDS_SQL,
        [orgId, uniqueUserIds],
      );
      const activeUserIds = new Set(memberRes.rows.map((r) => r.user_id));
      for (const uid of uniqueUserIds) {
        if (!activeUserIds.has(uid)) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message:
              'Salah satu anggota tim bedah tidak ditemukan sebagai staf aktif pada organisasi ini.',
          });
        }
      }

      await client.query(SET_TEAM_DELETE_SURGERY_TEAM_MEMBERS_SQL, [orgId, surgeryId]);

      const inserted: SurgeryTeamMemberView[] = [];
      for (const m of dto.members) {
        const ins = await client.query<SetTeamQueryRow>(SET_TEAM_INSERT_SURGERY_TEAM_MEMBERS_SQL, [
          orgId,
          surgeryId,
          m.user_id,
          m.role_in_surgery,
        ]);
        const r = ins.rows[0]!;
        inserted.push({ ...r, created_at: toIso(r.created_at) });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'surgery.team.updated',
        resourceType: 'Surgery',
        resourceId: surgeryId,
        correlationId,
        metadata: { member_count: inserted.length },
      });

      return inserted;
    });

    this.calendarSync.dispatchSurgeryBestEffort(orgId, surgeryId, 'UPSERT');
    return teamMembers;
  }

  async addChecklist(
    auth: AuthContext,
    surgeryId: string,
    dto: CreateSurgeryChecklistDto,
    correlationId: string,
  ): Promise<SurgeryChecklistView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const cur = await this.lockMutableSurgery(client, orgId, branchId, surgeryId);

      if (dto.phase === 'PRE_OP') {
        const preOpRes = await client.query<GetSurgeryInTxQueryRow7>(
          START_SURGERY_SELECT_SURGERY_CHECKLISTS_SQL,
          [orgId, surgeryId],
        );
        if (Number(preOpRes.rows[0]?.cnt ?? 0) > 0) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: 'Daftar periksa Pra-Operasi sudah dilengkapi untuk tindakan ini.',
          });
        }
      }

      const ins = await client.query<GetSurgeryInTxQueryRow2>(
        ADD_CHECKLIST_INSERT_SURGERY_CHECKLISTS_SQL,
        [orgId, surgeryId, dto.phase, JSON.stringify(dto.items_json), auth.userId],
      );

      if (dto.phase === 'PRE_OP' && (cur.status === 'REQUESTED' || cur.status === 'SCHEDULED')) {
        await client.query(ADD_CHECKLIST_UPDATE_SURGERIES_SQL, [surgeryId, orgId]);
      }

      const r = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'surgery.checklist.recorded',
        resourceType: 'SurgeryChecklist',
        resourceId: r.id,
        correlationId,
        metadata: { surgery_id: surgeryId, phase: dto.phase },
      });
      return { ...r, completed_at: toIso(r.completed_at) };
    });
  }

  async startSurgery(
    auth: AuthContext,
    surgeryId: string,
    dto: SurgeryVersionDto,
    correlationId: string,
  ): Promise<SurgeryView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const cur = await this.lockMutableSurgery(client, orgId, branchId, surgeryId);
      if (cur.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Data pembedahan telah berubah. Muat ulang terlebih dahulu.',
        });
      }
      if (!['REQUESTED', 'SCHEDULED', 'PREPARATION'].includes(cur.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Pembedahan berstatus ${cur.status} tidak dapat dimulai ulang.`,
        });
      }

      // Gerbang pra-operasi: wajib minimal 1 consent SIGNED ATAU checklist PRE_OP lengkap
      const [consentCheck, preOpCheck] = await Promise.all([
        client.query<GetSurgeryInTxQueryRow7>(GET_SURGERY_IN_TX_SELECT_CONSENTS_SQL, [
          orgId,
          surgeryId,
        ]),
        client.query<GetSurgeryInTxQueryRow7>(START_SURGERY_SELECT_SURGERY_CHECKLISTS_SQL, [
          orgId,
          surgeryId,
        ]),
      ]);

      const hasConsent = Number(consentCheck.rows[0]?.cnt ?? 0) > 0;
      const hasPreOp = Number(preOpCheck.rows[0]?.cnt ?? 0) > 0;
      if (!hasConsent && !hasPreOp) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'SURGERY_PREOP_GATE_UNMET',
          message:
            'Gerbang pra-operasi belum terpenuhi: lengkapi checklist PRE_OP atau persetujuan tindakan (consent) yang ditandatangani terlebih dahulu.',
        });
      }

      await client.query(START_SURGERY_UPDATE_SURGERIES_SQL, [surgeryId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'surgery.started',
        resourceType: 'Surgery',
        resourceId: surgeryId,
        correlationId,
      });

      return this.getSurgeryInTx(client, orgId, surgeryId);
    });
  }

  async addAnesthesiaRecord(
    auth: AuthContext,
    surgeryId: string,
    dto: CreateAnesthesiaRecordDto,
    correlationId: string,
  ): Promise<AnesthesiaRecordView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.lockMutableSurgery(client, orgId, branchId, surgeryId);
      if (dto.clinician_user_id) {
        const memberRes = await client.query<{ user_id: string }>(
          VALIDATE_ORG_ACTIVE_MEMBERS_BY_IDS_SQL,
          [orgId, [dto.clinician_user_id]],
        );
        if (memberRes.rows.length === 0) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Dokter anestesi tidak ditemukan sebagai staf aktif pada organisasi ini.',
          });
        }
      }
      const ins = await client.query<GetSurgeryInTxQueryRow3>(
        ADD_ANESTHESIA_RECORD_INSERT_ANESTHESIA_RECORDS_SQL,
        [
          orgId,
          surgeryId,
          dto.clinician_user_id ?? auth.userId,
          dto.protocol_summary,
          dto.induction_at ?? null,
          dto.extubation_at ?? null,
          dto.complications ?? null,
        ],
      );
      const r = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'surgery.anesthesia.recorded',
        resourceType: 'AnesthesiaRecord',
        resourceId: r.id,
        correlationId,
        metadata: { surgery_id: surgeryId },
      });
      return {
        ...r,
        induction_at: toIsoOrNull(r.induction_at),
        extubation_at: toIsoOrNull(r.extubation_at),
        finalized_at: toIsoOrNull(r.finalized_at),
        created_at: toIso(r.created_at),
        observations: [],
      };
    });
  }

  async addAnesthesiaObservation(
    auth: AuthContext,
    anesthesiaRecordId: string,
    dto: CreateAnesthesiaObservationDto,
  ): Promise<AnesthesiaObservationView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const recRes = await client.query<AddAnesthesiaObservationQueryRow>(
        ADD_ANESTHESIA_OBSERVATION_SELECT_ANESTHESIA_RECORDS_SQL,
        [anesthesiaRecordId, orgId, branchId],
      );
      const rec = recRes.rows[0];
      if (!rec) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Rekam anestesi tidak ditemukan.',
        });
      }
      if (
        rec.finalized_at ||
        rec.surgery_status === 'COMPLETED' ||
        rec.surgery_status === 'CANCELLED'
      ) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Rekam anestesi telah dibekukan karena pembedahan sudah selesai atau dibatalkan.',
        });
      }

      const ins = await client.query<GetSurgeryInTxQueryRow8>(
        ADD_ANESTHESIA_OBSERVATION_INSERT_ANESTHESIA_OBSERVATIONS_SQL,
        [
          orgId,
          anesthesiaRecordId,
          dto.metric_code.trim().toUpperCase(),
          dto.numeric_value ?? null,
          dto.text_value ?? null,
          dto.unit ?? null,
          dto.observed_at ?? null,
          auth.userId,
        ],
      );
      const r = ins.rows[0]!;
      return { ...r, observed_at: toIso(r.observed_at) };
    });
  }

  async addSurgicalNote(
    auth: AuthContext,
    surgeryId: string,
    dto: CreateSurgicalNoteDto,
    correlationId: string,
  ): Promise<SurgicalNoteView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.lockMutableSurgery(client, orgId, branchId, surgeryId);
      const ins = await client.query<GetSurgeryInTxQueryRow4>(
        ADD_SURGICAL_NOTE_INSERT_SURGICAL_NOTES_SQL,
        [
          orgId,
          surgeryId,
          auth.userId,
          dto.findings,
          dto.procedure_steps,
          dto.closure_notes ?? null,
        ],
      );
      const r = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'surgery.note.recorded',
        resourceType: 'SurgicalNote',
        resourceId: r.id,
        correlationId,
        metadata: { surgery_id: surgeryId },
      });
      return { ...r, finalized_at: toIsoOrNull(r.finalized_at), created_at: toIso(r.created_at) };
    });
  }

  async recordMaterialUsage(
    auth: AuthContext,
    surgeryId: string,
    dto: RecordSurgeryMaterialDto,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<SurgeryMaterialUsageView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);

    const result = await this.prisma.withTenantTransaction(orgId, (client) =>
      this.idempotency.executeInTenantTx<SurgeryMaterialUsageView>(client, {
        organizationId: orgId,
        idempotencyKey,
        endpointKey: `POST:/api/v1/surgeries/${surgeryId}/materials`,
        payload: dto,
        statusCode: HttpStatus.CREATED,
        handler: async () => {
          await this.lockMutableSurgery(client, orgId, branchId, surgeryId);

          // Validasi gudang milik cabang aktif & aktif
          const whRes = await client.query<SurgeryWarehouseCheckRow>(
            RECORD_MATERIAL_USAGE_SELECT_WAREHOUSE_SQL,
            [dto.warehouse_id, orgId],
          );
          const wh = whRes.rows[0];
          if (!wh) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Gudang material bedah tidak ditemukan atau tidak aktif.',
            });
          }
          if (wh.branch_id !== branchId) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              subCode: 'WAREHOUSE_BRANCH_MISMATCH',
              message: 'Gudang material bedah harus milik cabang aktif.',
            });
          }

          // Cek kebijakan pelacakan batch/kedaluwarsa & status obat terkontrol
          const variantRes = await client.query<SurgeryVariantPolicyRow>(
            RECORD_MATERIAL_USAGE_SELECT_VARIANT_POLICY_SQL,
            [dto.product_variant_id, orgId],
          );
          const variant = variantRes.rows[0];
          if (!variant) {
            throw new DomainException({
              status: HttpStatus.NOT_FOUND,
              code: 'RESOURCE_NOT_FOUND',
              message: 'Varian produk/obat bedah tidak ditemukan.',
            });
          }
          if ((variant.track_batch || variant.track_expiry) && !dto.product_batch_id) {
            throw new DomainException({
              status: HttpStatus.UNPROCESSABLE_ENTITY,
              code: 'BUSINESS_RULE_VIOLATION',
              message:
                'Produk/obat bedah ini mewajibkan pemilihan batch untuk validasi kedaluwarsa dan penarikan.',
            });
          }

          if (dto.product_batch_id) {
            const batchRes = await client.query<SurgeryBatchSafetyRow>(
              RECORD_MATERIAL_USAGE_SELECT_BATCH_SAFETY_SQL,
              [dto.product_batch_id, orgId, dto.warehouse_id, dto.product_variant_id],
            );
            const batch = batchRes.rows[0];
            if (!batch) {
              throw new DomainException({
                status: HttpStatus.NOT_FOUND,
                code: 'RESOURCE_NOT_FOUND',
                message: 'Batch material bedah tidak ditemukan pada gudang yang dipilih.',
              });
            }
            if (batch.is_recalled) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'BATCH_RECALLED',
                message:
                  'Batch material/obat ini sedang dalam status penarikan (recall) dan dilarang digunakan.',
              });
            }
            if (batch.is_expired) {
              throw new DomainException({
                status: HttpStatus.UNPROCESSABLE_ENTITY,
                code: 'BUSINESS_RULE_VIOLATION',
                subCode: 'BATCH_EXPIRED',
                message: 'Batch material/obat ini telah kedaluwarsa dan dilarang digunakan.',
              });
            }
          }

          const ins = await client.query<GetSurgeryInTxQueryRow6>(
            RECORD_MATERIAL_USAGE_INSERT_SURGERY_MATERIAL_USAGES_SQL,
            [
              orgId,
              surgeryId,
              dto.warehouse_id,
              dto.product_variant_id,
              dto.product_batch_id ?? null,
              dto.quantity,
            ],
          );
          const usage = ins.rows[0]!;

          // Pengurangan stok wajib melalui facade InventoryService (ADR-0004)
          const posted = await this.inventory.postMovementsInTx(client, {
            organizationId: orgId,
            actorUserId: auth.userId,
            correlationId,
            lines: [
              {
                warehouseId: dto.warehouse_id,
                branchId,
                productVariantId: dto.product_variant_id,
                batchId: dto.product_batch_id ?? null,
                movementType: 'CONSUMPTION',
                quantityDelta: `-${dto.quantity}`,
                referenceType: 'SURGERY',
                referenceId: surgeryId,
                reason: `Pemakaian material pembedahan ${surgeryId}`,
              },
            ],
          });

          if (variant.is_controlled) {
            await client.query(RECORD_MATERIAL_USAGE_INSERT_CONTROLLED_LOG_SQL, [
              orgId,
              branchId,
              dto.warehouse_id,
              dto.product_variant_id,
              dto.product_batch_id ?? null,
              `-${dto.quantity}`,
              posted[0]?.balance_after ?? '0',
              surgeryId,
              auth.userId,
            ]);
          }

          await this.audit.recordInTx(client, {
            organizationId: orgId,
            branchId,
            actorUserId: auth.userId,
            action: 'surgery.material.consumed',
            resourceType: 'SurgeryMaterialUsage',
            resourceId: usage.id,
            correlationId,
            metadata: {
              surgery_id: surgeryId,
              product_variant_id: dto.product_variant_id,
              quantity: dto.quantity,
            },
          });

          return { ...usage, created_at: toIso(usage.created_at) };
        },
      }),
    );

    return result.body;
  }

  async addRecoveryRecord(
    auth: AuthContext,
    surgeryId: string,
    dto: CreateRecoveryRecordDto,
    correlationId: string,
  ): Promise<RecoveryRecordView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const cur = await this.lockMutableSurgery(client, orgId, branchId, surgeryId);
      const ins = await client.query<GetSurgeryInTxQueryRow5>(
        ADD_RECOVERY_RECORD_INSERT_RECOVERY_RECORDS_SQL,
        [orgId, surgeryId, dto.status_summary, dto.pain_score_notes ?? null, auth.userId],
      );

      if (cur.status === 'IN_PROGRESS') {
        await client.query(ADD_RECOVERY_RECORD_UPDATE_SURGERIES_SQL, [surgeryId, orgId]);
      }

      const r = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'surgery.recovery.recorded',
        resourceType: 'RecoveryRecord',
        resourceId: r.id,
        correlationId,
        metadata: { surgery_id: surgeryId },
      });
      return { ...r, recorded_at: toIso(r.recorded_at) };
    });
  }

  async completeSurgery(
    auth: AuthContext,
    surgeryId: string,
    dto: SurgeryVersionDto,
    correlationId: string,
  ): Promise<SurgeryView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const cur = await this.lockMutableSurgery(client, orgId, branchId, surgeryId);
      if (cur.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Data pembedahan telah berubah. Muat ulang terlebih dahulu.',
        });
      }
      if (!['IN_PROGRESS', 'RECOVERY'].includes(cur.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Pembedahan berstatus ${cur.status} belum dimulai sehingga tidak dapat diselesaikan.`,
        });
      }

      // Pembekuan atomik: Surgery + AnesthesiaRecord + SurgicalNote + FileAsset bedah
      await client.query(COMPLETE_SURGERY_UPDATE_SURGERIES_SQL, [surgeryId, orgId]);

      await client.query(COMPLETE_SURGERY_UPDATE_ANESTHESIA_RECORDS_SQL, [orgId, surgeryId]);

      await client.query(COMPLETE_SURGERY_UPDATE_SURGICAL_NOTES_SQL, [orgId, surgeryId]);

      await client.query(COMPLETE_SURGERY_UPDATE_FILE_ASSETS_SQL, [orgId, surgeryId]);

      await this.outbox.publishInTx(client, {
        organizationId: orgId,
        branchId,
        aggregateType: 'Surgery',
        aggregateId: surgeryId,
        eventType: 'surgery.completed',
        correlationId,
        payload: { surgery_id: surgeryId, pet_id: cur.pet_id, branch_id: branchId },
      });

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'surgery.completed_and_frozen',
        resourceType: 'Surgery',
        resourceId: surgeryId,
        correlationId,
      });

      return this.getSurgeryInTx(client, orgId, surgeryId);
    });
  }

  async cancelSurgery(
    auth: AuthContext,
    surgeryId: string,
    dto: SurgeryVersionDto,
    correlationId: string,
  ): Promise<SurgeryView> {
    const { orgId, branchId } = this.requireOrgBranch(auth);
    const cancelled = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const cur = await this.lockMutableSurgery(client, orgId, branchId, surgeryId);
      if (cur.version !== dto.version) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          subCode: 'STALE_VERSION',
          message: 'Data pembedahan telah berubah. Muat ulang terlebih dahulu.',
        });
      }
      if (!['REQUESTED', 'SCHEDULED', 'PREPARATION'].includes(cur.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: `Pembedahan berstatus ${cur.status} tidak dapat dibatalkan setelah dimulai.`,
        });
      }

      await client.query(CANCEL_SURGERY_UPDATE_SURGERIES_SQL, [surgeryId, orgId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'surgery.cancelled',
        resourceType: 'Surgery',
        resourceId: surgeryId,
        correlationId,
      });

      return this.getSurgeryInTx(client, orgId, surgeryId);
    });

    this.calendarSync.dispatchSurgeryBestEffort(orgId, surgeryId, 'CANCEL');
    return cancelled;
  }
}
