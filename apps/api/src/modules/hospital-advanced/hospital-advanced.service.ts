import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import {
  abbreviateCodeSegment,
  generateUniqueCodeInTx,
  normalizeManualCode,
} from '../../common/utils/code-generator.util';
import { requireOrgBranchContext } from '../../common/utils/context.util';
import { getPgErrorInfo, isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  CreateBloodUnitDto,
  CreateIcuVentilatorLogDto,
  CreateImagingStudyDto,
  CreateMedicalEquipmentDto,
  IngestLabDeviceMessageDto,
  RecordCalibrationDto,
  RecordTransfusionDto,
  ReportImagingStudyDto,
  UpdateBloodUnitDto,
  UpdateIcuVentilatorLogDto,
  UpdateImagingStudyDto,
  UpdateMedicalEquipmentDto,
} from './hospital-advanced.dto';
import type {
  BloodBankUnitView,
  BloodTransfusionView,
  CheckActiveAdmissionQueryRow,
  EquipmentCalibrationView,
  IcuVentilatorLogView,
  ImagingStudyView,
  IngestLabDeviceMessageQueryRow,
  LabDeviceMessageView,
  LabDeviceProtocol,
  LockImagingStudyQueryRow,
  MedicalEquipmentView,
  ParsedDeviceResult,
  SelectEntityIdQueryRow,
} from './hospital-advanced.types';
import {
  CREATE_BLOOD_UNIT_INSERT_BLOOD_BANK_UNITS_SQL,
  CREATE_EQUIPMENT_INSERT_MEDICAL_EQUIPMENTS_SQL,
  CREATE_ICU_LOG_INSERT_ICU_VENTILATOR_LOGS_SQL,
  CREATE_ICU_LOG_SELECT_ADMISSION_SQL,
  CREATE_IMAGING_STUDY_INSERT_IMAGING_STUDIES_SQL,
  DELETE_BLOOD_UNIT_SQL,
  DELETE_EQUIPMENT_CALIBRATIONS_BY_EQUIPMENT_SQL,
  DELETE_ICU_LOG_SQL,
  DELETE_IMAGING_STUDY_SQL,
  DELETE_MEDICAL_EQUIPMENT_SQL,
  EXISTS_BLOOD_UNIT_CODE_SQL,
  EXISTS_EQUIPMENT_ASSET_CODE_SQL,
  FIND_DUPLICATE_BLOOD_UNIT_SQL,
  FIND_DUPLICATE_EQUIPMENT_SQL,
  INGEST_LAB_DEVICE_MESSAGE_INSERT_LAB_DEVICE_MESSAGES_SQL,
  INGEST_LAB_DEVICE_MESSAGE_INSERT_LAB_RESULTS_SQL,
  INGEST_LAB_DEVICE_MESSAGE_SELECT_LAB_ORDERS_SQL,
  INGEST_LAB_DEVICE_MESSAGE_UPDATE_LAB_ORDERS_SQL,
  LIST_BLOOD_UNITS_SELECT_BLOOD_BANK_UNITS_SQL,
  LIST_EQUIPMENTS_SELECT_MEDICAL_EQUIPMENTS_SQL,
  LIST_EQUIPMENT_CALIBRATIONS_SQL,
  LIST_ICU_LOGS_SELECT_ICU_VENTILATOR_LOGS_SQL,
  LIST_IMAGING_STUDIES_SELECT_IMAGING_STUDIES_SQL,
  LIST_LAB_DEVICE_MESSAGES_SELECT_LAB_DEVICE_MESSAGES_SQL,
  LIST_TRANSFUSIONS_SELECT_BLOOD_TRANSFUSIONS_SQL,
  LOCK_BLOOD_UNIT_FOR_MUTATION_SQL,
  LOCK_ICU_LOG_FOR_MUTATION_SQL,
  RECORD_CALIBRATION_INSERT_EQUIPMENT_CALIBRATIONS_SQL,
  RECORD_CALIBRATION_SELECT_MEDICAL_EQUIPMENTS_SQL,
  RECORD_CALIBRATION_UPDATE_MEDICAL_EQUIPMENTS_SQL,
  RECORD_TRANSFUSION_INSERT_BLOOD_TRANSFUSIONS_SQL,
  RECORD_TRANSFUSION_SELECT_ADMISSION_SQL,
  RECORD_TRANSFUSION_SELECT_BLOOD_BANK_UNITS_SQL,
  RECORD_TRANSFUSION_SELECT_PET_SQL,
  RECORD_TRANSFUSION_UPDATE_BLOOD_BANK_UNITS_SQL,
  REPORT_IMAGING_STUDY_SELECT_FOR_UPDATE_SQL,
  REPORT_IMAGING_STUDY_UPDATE_IMAGING_STUDIES_SQL,
  SELECT_EQUIPMENT_IN_BRANCH_SQL,
  SELECT_IMAGING_STUDY_IN_BRANCH_SQL,
  buildUpdateBloodUnitSql,
  buildUpdateIcuLogSql,
  buildUpdateImagingStudySql,
  buildUpdateMedicalEquipmentSql,
} from './hospital-advanced.queries';

const TERMINAL_ADMISSION_STATUSES = new Set<string>([
  'DISCHARGED',
  'DECEASED',
  'TRANSFERRED',
  'TRANSFERRED_OUT',
  'AMA',
]);

function normalizeLabFlag(raw?: string): 'NORMAL' | 'LOW' | 'HIGH' | 'CRITICAL' {
  const f = (raw ?? '').trim().toUpperCase();
  if (f === 'L' || f === 'LOW') return 'LOW';
  if (f === 'H' || f === 'HIGH') return 'HIGH';
  if (f === 'LL' || f === 'HH' || f === 'C' || f === 'CRITICAL' || f === 'AA') return 'CRITICAL';
  return 'NORMAL';
}

function parseDevicePayload(protocol: LabDeviceProtocol, raw: string): ParsedDeviceResult[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const results: ParsedDeviceResult[] = [];

  for (const line of lines) {
    if (protocol === 'HL7' && line.startsWith('OBX|')) {
      const parts = line.split('|');
      const idField = parts[3] ?? '';
      const [codePart, namePart] = idField.split('^');
      const code = (codePart || 'PARAM').trim();
      const name = (namePart || code).trim();
      const val = (parts[5] ?? '').trim();
      if (!val) continue;
      results.push({
        parameter_code: code,
        parameter_name: name,
        result_value: val,
        unit: parts[6]?.trim() || null,
        reference_range: parts[7]?.trim() || null,
        flag: normalizeLabFlag(parts[8]),
      });
    } else if (protocol === 'ASTM' && line.startsWith('R|')) {
      const parts = line.split('|');
      const testField = parts[2] ?? '';
      const code = testField.replace(/^\^+/, '').split('^')[0]?.trim() || 'PARAM';
      const val = (parts[3] ?? '').trim();
      if (!val) continue;
      results.push({
        parameter_code: code,
        parameter_name: code,
        result_value: val,
        unit: parts[4]?.trim() || null,
        reference_range: parts[5]?.trim() || null,
        flag: normalizeLabFlag(parts[6]),
      });
    }
  }
  return results;
}

@Injectable()
export class HospitalAdvancedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listBloodUnits(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<BloodBankUnitView[] | EnvelopedPayload<BloodBankUnitView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        LIST_BLOOD_UNITS_SELECT_BLOOD_BANK_UNITS_SQL,
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );
      return wrapOptionalPagination(
        rows.map((r) => this.mapBloodUnit(r)),
        meta,
      );
    });
  }

  async createBloodUnit(
    auth: AuthContext,
    dto: CreateBloodUnitDto,
    correlationId: string,
  ): Promise<BloodBankUnitView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const expiresAtMs = new Date(dto.expires_at).getTime();
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Tanggal kedaluwarsa kantong darah harus di masa mendatang.',
      });
    }
    const manualUnitCode = normalizeManualCode(dto.unit_code);
    const normalizedSpeciesCode = dto.species_code.trim().toUpperCase();
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      if (manualUnitCode !== null) {
        const dupRes = await client.query<{ id: string; unit_code: string }>(
          FIND_DUPLICATE_BLOOD_UNIT_SQL,
          [orgId, manualUnitCode, null],
        );
        if (dupRes.rows.length > 0) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode kantong darah '${manualUnitCode}' sudah terdaftar. Gunakan kode kantong yang berbeda.`,
          });
        }
      }

      const finalUnitCode =
        manualUnitCode ??
        (await generateUniqueCodeInTx(client, {
          prefix: 'BB',
          segment: abbreviateCodeSegment(normalizedSpeciesCode, 3, 'PET', false),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 40,
          existsCheck: async (candidate, tx) => {
            const existsRes = await tx.query<{ exists_flag: number }>(
              EXISTS_BLOOD_UNIT_CODE_SQL,
              [orgId, candidate],
            );
            return existsRes.rows.length > 0;
          },
        }));

      try {
        const res = await client.query<Record<string, unknown>>(
          CREATE_BLOOD_UNIT_INSERT_BLOOD_BANK_UNITS_SQL,
          [
            orgId,
            branchId,
            finalUnitCode,
            normalizedSpeciesCode,
            dto.blood_type.trim(),
            dto.component_type.trim(),
            dto.volume_ml,
            dto.donor_pet_name?.trim() ?? null,
            dto.expires_at,
            dto.notes?.trim() ?? null,
          ],
        );
        const row = res.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: 'BLOOD_UNIT_REGISTERED',
          resourceType: 'BloodBankUnit',
          resourceId: String(row.id),
          outcome: 'SUCCESS',
          correlationId,
        });
        return this.mapBloodUnit(row);
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode kantong darah '${finalUnitCode}' sudah terdaftar. Gunakan kode kantong yang berbeda.`,
          });
        }
        const pgCode = getPgErrorInfo(err).code;
        if (pgCode === '22001' || pgCode === '22007' || pgCode === '22008') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Format tanggal kedaluwarsa atau panjang data kantong darah tidak valid.',
          });
        }
        throw err;
      }
    });
  }

  async updateBloodUnit(
    auth: AuthContext,
    unitId: string,
    dto: UpdateBloodUnitDto,
    correlationId: string,
  ): Promise<BloodBankUnitView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    if (dto.expires_at !== undefined) {
      const expiresAtMs = new Date(dto.expires_at).getTime();
      if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Tanggal kedaluwarsa kantong darah harus di masa mendatang.',
        });
      }
    }
    const nextUnitCode = dto.unit_code !== undefined ? dto.unit_code.trim().toUpperCase() : null;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const unitRes = await client.query<Record<string, unknown>>(
        LOCK_BLOOD_UNIT_FOR_MUTATION_SQL,
        [orgId, unitId],
      );
      const unit = unitRes.rows[0];
      if (!unit || String(unit.branch_id) !== branchId) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Unit kantong darah tidak ditemukan.',
        });
      }

      const status = String(unit.status);
      if (status === 'TRANSFUSED' || status === 'USED' || unit.has_transfusion === true) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Unit kantong darah yang sudah ditransfusikan tidak dapat diubah demi keutuhan rekam medis.',
        });
      }

      if (nextUnitCode !== null) {
        const dupRes = await client.query<{ id: string; unit_code: string }>(
          FIND_DUPLICATE_BLOOD_UNIT_SQL,
          [orgId, nextUnitCode, unitId],
        );
        if (dupRes.rows.length > 0) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode kantong darah '${nextUnitCode}' sudah terdaftar. Gunakan kode kantong yang berbeda.`,
          });
        }
      }

      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [orgId, unitId, branchId];
      let idx = 4;

      if (nextUnitCode !== null) {
        sets.push(`unit_code = $${idx++}`);
        vals.push(nextUnitCode);
      }
      if (dto.species_code !== undefined) {
        sets.push(`species_code = $${idx++}`);
        vals.push(dto.species_code.trim().toUpperCase());
      }
      if (dto.blood_type !== undefined) {
        sets.push(`blood_type = $${idx++}`);
        vals.push(dto.blood_type.trim());
      }
      if (dto.component_type !== undefined) {
        sets.push(`component_type = $${idx++}`);
        vals.push(dto.component_type.trim());
      }
      if (dto.volume_ml !== undefined) {
        sets.push(`volume_ml = $${idx++}`);
        vals.push(dto.volume_ml);
      }
      if (dto.donor_pet_name !== undefined) {
        sets.push(`donor_pet_name = $${idx++}`);
        vals.push(dto.donor_pet_name?.trim() || null);
      }
      if (dto.expires_at !== undefined) {
        sets.push(`expires_at = $${idx++}::timestamptz`);
        vals.push(dto.expires_at);
      }
      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes?.trim() || null);
      }

      try {
        const res = await client.query<Record<string, unknown>>(
          buildUpdateBloodUnitSql(sets.join(', ')),
          vals,
        );
        const row = res.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: 'BLOOD_UNIT_UPDATED',
          resourceType: 'BloodBankUnit',
          resourceId: unitId,
          outcome: 'SUCCESS',
          correlationId,
        });
        return this.mapBloodUnit(row);
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode kantong darah '${nextUnitCode ?? ''}' sudah terdaftar. Gunakan kode kantong yang berbeda.`,
          });
        }
        const pgCode = getPgErrorInfo(err).code;
        if (pgCode === '22001' || pgCode === '22007' || pgCode === '22008') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: 'Format tanggal kedaluwarsa atau panjang data kantong darah tidak valid.',
          });
        }
        throw err;
      }
    });
  }

  async deleteBloodUnit(
    auth: AuthContext,
    unitId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const unitRes = await client.query<Record<string, unknown>>(
        LOCK_BLOOD_UNIT_FOR_MUTATION_SQL,
        [orgId, unitId],
      );
      const unit = unitRes.rows[0];
      if (!unit || String(unit.branch_id) !== branchId) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Unit kantong darah tidak ditemukan.',
        });
      }

      if (String(unit.status) !== 'AVAILABLE' || unit.has_transfusion === true) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Unit kantong darah dengan status selain AVAILABLE atau yang sudah ditransfusikan tidak dapat dihapus demi keutuhan rekam medis.',
        });
      }

      await client.query(DELETE_BLOOD_UNIT_SQL, [orgId, unitId, branchId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'BLOOD_UNIT_DELETED',
        resourceType: 'BloodBankUnit',
        resourceId: unitId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { unit_code: String(unit.unit_code) },
      });

      return { deleted: true, id: unitId };
    });
  }

  async recordTransfusion(
    auth: AuthContext,
    unitId: string,
    dto: RecordTransfusionDto,
    correlationId: string,
  ): Promise<BloodTransfusionView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const unitRes = await client.query<Record<string, unknown>>(
        RECORD_TRANSFUSION_SELECT_BLOOD_BANK_UNITS_SQL,
        [orgId, unitId],
      );
      const unit = unitRes.rows[0];
      if (!unit || String(unit.branch_id) !== branchId) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Unit kantong darah tidak ditemukan.',
        });
      }
      if (String(unit.status) !== 'AVAILABLE' && String(unit.status) !== 'RESERVED') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Kantong darah sudah digunakan atau tidak tersedia lagi.',
        });
      }
      if (unit.is_expired === true) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: 'Kantong darah telah melewati masa kedaluwarsa dan dilarang ditransfusikan.',
        });
      }
      if (dto.volume_administered_ml > Number(unit.volume_ml)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message: `Volume transfusi (${dto.volume_administered_ml} ml) melebihi kapasitas kantong darah (${Number(unit.volume_ml)} ml).`,
        });
      }
      if (/incompatible|failed/i.test(dto.crossmatch_result)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Hasil uji silang (crossmatch) tidak kompatibel atau gagal. Transfusi tidak boleh dilakukan.',
        });
      }

      const petRes = await client.query<SelectEntityIdQueryRow>(
        RECORD_TRANSFUSION_SELECT_PET_SQL,
        [orgId, dto.pet_id],
      );
      if (!petRes.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pasien hewan tidak ditemukan.',
        });
      }

      if (dto.admission_id) {
        const admRes = await client.query<SelectEntityIdQueryRow>(
          RECORD_TRANSFUSION_SELECT_ADMISSION_SQL,
          [orgId, dto.admission_id, branchId, dto.pet_id],
        );
        if (!admRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Sesi rawat inap tidak ditemukan atau bukan milik pasien dan cabang aktif.',
          });
        }
      }

      await client.query(RECORD_TRANSFUSION_UPDATE_BLOOD_BANK_UNITS_SQL, [orgId, unitId]);

      let row: Record<string, unknown>;
      try {
        const res = await client.query<Record<string, unknown>>(
          RECORD_TRANSFUSION_INSERT_BLOOD_TRANSFUSIONS_SQL,
          [
            orgId,
            branchId,
            unitId,
            dto.pet_id,
            dto.admission_id ?? null,
            dto.crossmatch_result.trim(),
            dto.volume_administered_ml,
            dto.reaction_notes?.trim() ?? null,
            auth.userId,
          ],
        );
        row = res.rows[0]!;
      } catch (err) {
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Pasien hewan atau sesi rawat inap tidak ditemukan.',
          });
        }
        throw err;
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'BLOOD_TRANSFUSION_RECORDED',
        resourceType: 'BloodTransfusion',
        resourceId: String(row.id),
        outcome: 'SUCCESS',
        correlationId,
        metadata: { blood_unit_id: unitId, pet_id: dto.pet_id },
      });
      return this.mapTransfusion(row);
    });
  }

  async listTransfusions(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<BloodTransfusionView[] | EnvelopedPayload<BloodTransfusionView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        LIST_TRANSFUSIONS_SELECT_BLOOD_TRANSFUSIONS_SQL,
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );
      return wrapOptionalPagination(
        rows.map((r) => this.mapTransfusion(r)),
        meta,
      );
    });
  }

  async listIcuLogs(
    auth: AuthContext,
    admissionId?: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<IcuVentilatorLogView[] | EnvelopedPayload<IcuVentilatorLogView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        LIST_ICU_LOGS_SELECT_ICU_VENTILATOR_LOGS_SQL,
        [orgId, branchId, admissionId ?? null],
        query.page,
        query.page_size,
        { defaultPageSize: 15, maxPageSize: 100, legacyLimit: 100 },
      );
      return wrapOptionalPagination(
        rows.map((r) => this.mapIcuLog(r)),
        meta,
      );
    });
  }

  async createIcuLog(
    auth: AuthContext,
    dto: CreateIcuVentilatorLogDto,
    correlationId: string,
  ): Promise<IcuVentilatorLogView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const admRes = await client.query<CheckActiveAdmissionQueryRow>(
        CREATE_ICU_LOG_SELECT_ADMISSION_SQL,
        [orgId, dto.admission_id, branchId],
      );
      const adm = admRes.rows[0];
      if (!adm) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Data rawat inap tidak ditemukan pada cabang ini.',
        });
      }
      if (TERMINAL_ADMISSION_STATUSES.has(adm.status)) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Tidak dapat mencatat log ventilator ICU pada pasien yang sudah selesai rawat inap.',
        });
      }

      const res = await client.query<Record<string, unknown>>(
        CREATE_ICU_LOG_INSERT_ICU_VENTILATOR_LOGS_SQL,
        [
          orgId,
          branchId,
          dto.admission_id,
          dto.ventilation_mode.trim(),
          dto.fio2_percent ?? null,
          dto.peep_cmh2o ?? null,
          dto.tidal_volume_ml ?? null,
          dto.respiratory_rate ?? null,
          dto.spo2_percent ?? null,
          dto.etco2_mmhg ?? null,
          dto.map_mmhg ?? null,
          dto.notes?.trim() ?? null,
          auth.userId,
        ],
      );
      const row = res.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'ICU_VENTILATOR_LOG_RECORDED',
        resourceType: 'IcuVentilatorLog',
        resourceId: String(row.id),
        outcome: 'SUCCESS',
        correlationId,
      });
      return this.mapIcuLog(row);
    });
  }

  async updateIcuLog(
    auth: AuthContext,
    logId: string,
    dto: UpdateIcuVentilatorLogDto,
    correlationId: string,
  ): Promise<IcuVentilatorLogView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<Record<string, unknown>>(
        LOCK_ICU_LOG_FOR_MUTATION_SQL,
        [orgId, logId, branchId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Log pemantauan ICU tidak ditemukan pada cabang ini.',
        });
      }
      if (TERMINAL_ADMISSION_STATUSES.has(String(existing.admission_status ?? ''))) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Log pemantauan ICU pada sesi rawat inap yang sudah selesai (pulang/dirujuk/meninggal) bersifat permanen dan tidak dapat diubah.',
        });
      }

      const sets: string[] = [];
      const vals: unknown[] = [orgId, logId, branchId];
      let idx = 4;

      if (dto.ventilation_mode !== undefined) {
        sets.push(`ventilation_mode = $${idx++}`);
        vals.push(dto.ventilation_mode.trim());
      }
      if (dto.fio2_percent !== undefined) {
        sets.push(`fio2_percent = $${idx++}`);
        vals.push(dto.fio2_percent);
      }
      if (dto.peep_cmh2o !== undefined) {
        sets.push(`peep_cmh2o = $${idx++}`);
        vals.push(dto.peep_cmh2o);
      }
      if (dto.tidal_volume_ml !== undefined) {
        sets.push(`tidal_volume_ml = $${idx++}`);
        vals.push(dto.tidal_volume_ml);
      }
      if (dto.respiratory_rate !== undefined) {
        sets.push(`respiratory_rate = $${idx++}`);
        vals.push(dto.respiratory_rate);
      }
      if (dto.spo2_percent !== undefined) {
        sets.push(`spo2_percent = $${idx++}`);
        vals.push(dto.spo2_percent);
      }
      if (dto.etco2_mmhg !== undefined) {
        sets.push(`etco2_mmhg = $${idx++}`);
        vals.push(dto.etco2_mmhg);
      }
      if (dto.map_mmhg !== undefined) {
        sets.push(`map_mmhg = $${idx++}`);
        vals.push(dto.map_mmhg);
      }
      if (dto.notes !== undefined) {
        sets.push(`notes = $${idx++}`);
        vals.push(dto.notes === null ? null : dto.notes.trim() || null);
      }

      const previousValues = this.mapIcuLog(existing);
      let row = existing;
      if (sets.length > 0) {
        const res = await client.query<Record<string, unknown>>(
          buildUpdateIcuLogSql(sets.join(', ')),
          vals,
        );
        row = res.rows[0]!;
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'ICU_VENTILATOR_LOG_UPDATED',
        resourceType: 'IcuVentilatorLog',
        resourceId: logId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          admission_id: previousValues.admission_id,
          previous: {
            ventilation_mode: previousValues.ventilation_mode,
            fio2_percent: previousValues.fio2_percent,
            peep_cmh2o: previousValues.peep_cmh2o,
            tidal_volume_ml: previousValues.tidal_volume_ml,
            respiratory_rate: previousValues.respiratory_rate,
            spo2_percent: previousValues.spo2_percent,
            etco2_mmhg: previousValues.etco2_mmhg,
            map_mmhg: previousValues.map_mmhg,
            notes: previousValues.notes,
          },
        },
      });

      return this.mapIcuLog(row);
    });
  }

  async deleteIcuLog(
    auth: AuthContext,
    logId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<Record<string, unknown>>(
        LOCK_ICU_LOG_FOR_MUTATION_SQL,
        [orgId, logId, branchId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Log pemantauan ICU tidak ditemukan pada cabang ini.',
        });
      }
      if (TERMINAL_ADMISSION_STATUSES.has(String(existing.admission_status ?? ''))) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Log pemantauan ICU pada sesi rawat inap yang sudah selesai (pulang/dirujuk/meninggal) bersifat permanen dan tidak dapat dihapus.',
        });
      }

      const summary = this.mapIcuLog(existing);
      await client.query(DELETE_ICU_LOG_SQL, [orgId, logId, branchId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'ICU_VENTILATOR_LOG_DELETED',
        resourceType: 'IcuVentilatorLog',
        resourceId: logId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          deleted_summary: {
            admission_id: summary.admission_id,
            ventilation_mode: summary.ventilation_mode,
            fio2_percent: summary.fio2_percent,
            peep_cmh2o: summary.peep_cmh2o,
            tidal_volume_ml: summary.tidal_volume_ml,
            respiratory_rate: summary.respiratory_rate,
            spo2_percent: summary.spo2_percent,
            etco2_mmhg: summary.etco2_mmhg,
            map_mmhg: summary.map_mmhg,
            notes: summary.notes,
            recorded_at: summary.recorded_at,
          },
        },
      });

      return { deleted: true, id: logId };
    });
  }

  async listEquipments(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<MedicalEquipmentView[] | EnvelopedPayload<MedicalEquipmentView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        LIST_EQUIPMENTS_SELECT_MEDICAL_EQUIPMENTS_SQL,
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );
      return wrapOptionalPagination(
        rows.map((r) => this.mapEquipment(r)),
        meta,
      );
    });
  }

  async createEquipment(
    auth: AuthContext,
    dto: CreateMedicalEquipmentDto,
    correlationId: string,
  ): Promise<MedicalEquipmentView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const manualAssetCode = normalizeManualCode(dto.asset_code);
    const trimmedCategory = dto.category.trim();
    const trimmedName = dto.name.trim();
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      if (manualAssetCode !== null) {
        const dupRes = await client.query<{ id: string; asset_code: string }>(
          FIND_DUPLICATE_EQUIPMENT_SQL,
          [orgId, manualAssetCode, null],
        );
        if (dupRes.rows.length > 0) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode aset alat medis '${manualAssetCode}' sudah terdaftar. Gunakan kode aset yang berbeda.`,
          });
        }
      }

      const finalAssetCode =
        manualAssetCode ??
        (await generateUniqueCodeInTx(client, {
          prefix: 'EQ',
          segment: abbreviateCodeSegment(trimmedCategory || trimmedName, 3, 'ALT'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 40,
          existsCheck: async (candidate, tx) => {
            const existsRes = await tx.query<{ exists_flag: number }>(
              EXISTS_EQUIPMENT_ASSET_CODE_SQL,
              [orgId, candidate],
            );
            return existsRes.rows.length > 0;
          },
        }));

      try {
        const res = await client.query<Record<string, unknown>>(
          CREATE_EQUIPMENT_INSERT_MEDICAL_EQUIPMENTS_SQL,
          [
            orgId,
            branchId,
            finalAssetCode,
            trimmedName,
            trimmedCategory,
            dto.serial_number?.trim() ?? null,
            dto.manufacturer?.trim() ?? null,
            dto.calibration_interval_days ?? 180,
          ],
        );
        const row = res.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: 'MEDICAL_EQUIPMENT_REGISTERED',
          resourceType: 'MedicalEquipment',
          resourceId: String(row.id),
          outcome: 'SUCCESS',
          correlationId,
        });
        return this.mapEquipment(row);
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode aset alat medis '${finalAssetCode}' sudah terdaftar. Gunakan kode aset yang berbeda.`,
          });
        }
        throw err;
      }
    });
  }

  async updateEquipment(
    auth: AuthContext,
    equipmentId: string,
    dto: UpdateMedicalEquipmentDto,
    correlationId: string,
  ): Promise<MedicalEquipmentView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const nextAssetCode = dto.asset_code !== undefined ? dto.asset_code.trim().toUpperCase() : null;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const eqRes = await client.query<Record<string, unknown>>(
        RECORD_CALIBRATION_SELECT_MEDICAL_EQUIPMENTS_SQL,
        [orgId, equipmentId],
      );
      const eq = eqRes.rows[0];
      if (!eq || String(eq.branch_id) !== branchId) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Alat medis tidak ditemukan.',
        });
      }

      if (nextAssetCode !== null) {
        const dupRes = await client.query<{ id: string; asset_code: string }>(
          FIND_DUPLICATE_EQUIPMENT_SQL,
          [orgId, nextAssetCode, equipmentId],
        );
        if (dupRes.rows.length > 0) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode aset alat medis '${nextAssetCode}' sudah terdaftar. Gunakan kode aset yang berbeda.`,
          });
        }
      }

      const sets = ['updated_at = NOW()'];
      const vals: unknown[] = [orgId, equipmentId, branchId];
      let idx = 4;

      if (nextAssetCode !== null) {
        sets.push(`asset_code = $${idx++}`);
        vals.push(nextAssetCode);
      }
      if (dto.name !== undefined) {
        sets.push(`name = $${idx++}`);
        vals.push(dto.name.trim());
      }
      if (dto.category !== undefined) {
        sets.push(`category = $${idx++}`);
        vals.push(dto.category.trim());
      }
      if (dto.serial_number !== undefined) {
        sets.push(`serial_number = $${idx++}`);
        vals.push(dto.serial_number?.trim() || null);
      }
      if (dto.manufacturer !== undefined) {
        sets.push(`manufacturer = $${idx++}`);
        vals.push(dto.manufacturer?.trim() || null);
      }
      if (dto.calibration_interval_days !== undefined) {
        sets.push(`calibration_interval_days = $${idx++}`);
        vals.push(dto.calibration_interval_days);
        if (eq.last_calibrated_at) {
          const lastCal = new Date(String(eq.last_calibrated_at));
          const nextDue = new Date(lastCal.getTime() + dto.calibration_interval_days * 86_400_000)
            .toISOString()
            .slice(0, 10);
          sets.push(`next_calibration_due_at = $${idx++}::date`);
          vals.push(nextDue);
        }
      }

      try {
        const res = await client.query<Record<string, unknown>>(
          buildUpdateMedicalEquipmentSql(sets.join(', ')),
          vals,
        );
        const row = res.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: 'MEDICAL_EQUIPMENT_UPDATED',
          resourceType: 'MedicalEquipment',
          resourceId: equipmentId,
          outcome: 'SUCCESS',
          correlationId,
        });
        return this.mapEquipment(row);
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode aset alat medis '${nextAssetCode ?? ''}' sudah terdaftar. Gunakan kode aset yang berbeda.`,
          });
        }
        throw err;
      }
    });
  }

  async deleteEquipment(
    auth: AuthContext,
    equipmentId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const eqRes = await client.query<Record<string, unknown>>(
        RECORD_CALIBRATION_SELECT_MEDICAL_EQUIPMENTS_SQL,
        [orgId, equipmentId],
      );
      const eq = eqRes.rows[0];
      if (!eq || String(eq.branch_id) !== branchId) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Alat medis tidak ditemukan.',
        });
      }

      await client.query(DELETE_EQUIPMENT_CALIBRATIONS_BY_EQUIPMENT_SQL, [orgId, equipmentId]);
      await client.query(DELETE_MEDICAL_EQUIPMENT_SQL, [orgId, equipmentId, branchId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'MEDICAL_EQUIPMENT_DELETED',
        resourceType: 'MedicalEquipment',
        resourceId: equipmentId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: { asset_code: String(eq.asset_code) },
      });

      return { deleted: true, id: equipmentId };
    });
  }

  async listEquipmentCalibrations(
    auth: AuthContext,
    equipmentId: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<EquipmentCalibrationView[] | EnvelopedPayload<EquipmentCalibrationView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const eqCheck = await client.query<{ id: string }>(SELECT_EQUIPMENT_IN_BRANCH_SQL, [
        orgId,
        equipmentId,
        branchId,
      ]);
      if (eqCheck.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Alat medis tidak ditemukan.',
        });
      }

      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        LIST_EQUIPMENT_CALIBRATIONS_SQL,
        [orgId, equipmentId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );

      return wrapOptionalPagination(
        rows.map((r) => this.mapEquipmentCalibration(r)),
        meta,
      );
    });
  }

  async recordCalibration(
    auth: AuthContext,
    equipmentId: string,
    dto: RecordCalibrationDto,
    correlationId: string,
  ): Promise<EquipmentCalibrationView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const eqRes = await client.query<Record<string, unknown>>(
        RECORD_CALIBRATION_SELECT_MEDICAL_EQUIPMENTS_SQL,
        [orgId, equipmentId],
      );
      const eq = eqRes.rows[0];
      if (!eq || String(eq.branch_id) !== branchId) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Alat medis tidak ditemukan.',
        });
      }
      const calDate = new Date(dto.calibrated_at);
      const intervalDays = Number(eq.calibration_interval_days ?? 180);
      const nextDue = new Date(calDate.getTime() + intervalDays * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const calDateStr = calDate.toISOString().slice(0, 10);

      const res = await client.query<Record<string, unknown>>(
        RECORD_CALIBRATION_INSERT_EQUIPMENT_CALIBRATIONS_SQL,
        [
          orgId,
          equipmentId,
          calDateStr,
          nextDue,
          dto.technician_name.trim(),
          dto.certificate_number?.trim() ?? null,
          dto.result_status,
          dto.notes?.trim() ?? null,
          auth.userId,
        ],
      );

      await client.query(RECORD_CALIBRATION_UPDATE_MEDICAL_EQUIPMENTS_SQL, [
        orgId,
        equipmentId,
        calDateStr,
        nextDue,
        dto.result_status === 'FAIL' ? 'OUT_OF_SERVICE' : 'OPERATIONAL',
      ]);

      const row = res.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'MEDICAL_EQUIPMENT_CALIBRATED',
        resourceType: 'EquipmentCalibration',
        resourceId: String(row.id),
        outcome: 'SUCCESS',
        correlationId,
      });

      return this.mapEquipmentCalibration(row);
    });
  }

  async listImagingStudies(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<ImagingStudyView[] | EnvelopedPayload<ImagingStudyView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        LIST_IMAGING_STUDIES_SELECT_IMAGING_STUDIES_SQL,
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );
      return wrapOptionalPagination(
        rows.map((r) => this.mapImagingStudy(r)),
        meta,
      );
    });
  }

  async createImagingStudy(
    auth: AuthContext,
    dto: CreateImagingStudyDto,
    correlationId: string,
  ): Promise<ImagingStudyView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const uid =
      dto.study_instance_uid?.trim() ||
      `1.2.826.0.1.3680043.10.999.${Date.now()}.${Math.floor(Math.random() * 10000)}`;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const res = await client.query<Record<string, unknown>>(
          CREATE_IMAGING_STUDY_INSERT_IMAGING_STUDIES_SQL,
          [
            orgId,
            branchId,
            dto.pet_id,
            dto.encounter_id ?? null,
            dto.modality,
            uid,
            dto.body_part.trim(),
            dto.pacs_viewer_url?.trim() ?? null,
          ],
        );
        const row = res.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: 'IMAGING_STUDY_CREATED',
          resourceType: 'ImagingStudy',
          resourceId: String(row.id),
          outcome: 'SUCCESS',
          correlationId,
        });
        return this.mapImagingStudy(row);
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Study Instance UID '${uid}' sudah terdaftar pada organisasi ini.`,
          });
        }
        if (getPgErrorInfo(err).code === '23503') {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Pasien hewan atau kunjungan medis tidak ditemukan.',
          });
        }
        throw err;
      }
    });
  }

  async updateImagingStudy(
    auth: AuthContext,
    studyId: string,
    dto: UpdateImagingStudyDto,
    correlationId: string,
  ): Promise<ImagingStudyView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<LockImagingStudyQueryRow>(
        REPORT_IMAGING_STUDY_SELECT_FOR_UPDATE_SQL,
        [orgId, studyId, branchId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Studi radiologi tidak ditemukan.',
        });
      }
      if (existing.reported_at !== null) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Studi radiologi yang sudah dilaporkan (REPORTED/final) tidak dapat diubah.',
        });
      }

      const sets: string[] = [];
      const vals: unknown[] = [orgId, studyId, branchId];
      let idx = 4;

      if (dto.modality !== undefined) {
        sets.push(`modality = $${idx++}::"ImagingModality"`);
        vals.push(dto.modality);
      }
      if (dto.body_part !== undefined) {
        sets.push(`body_part = $${idx++}`);
        vals.push(dto.body_part.trim());
      }
      if (dto.study_instance_uid !== undefined) {
        sets.push(`study_instance_uid = $${idx++}`);
        vals.push(dto.study_instance_uid.trim());
      }
      if (dto.pacs_viewer_url !== undefined) {
        sets.push(`pacs_viewer_url = $${idx++}`);
        vals.push(dto.pacs_viewer_url?.trim() || null);
      }

      try {
        let row: Record<string, unknown> | undefined;
        if (sets.length > 0) {
          const upd = await client.query<Record<string, unknown>>(
            buildUpdateImagingStudySql(sets.join(', ')),
            vals,
          );
          row = upd.rows[0];
        } else {
          const cur = await client.query<Record<string, unknown>>(
            SELECT_IMAGING_STUDY_IN_BRANCH_SQL,
            [orgId, studyId, branchId],
          );
          row = cur.rows[0];
        }

        if (!row) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            subCode: 'INVALID_STATE_TRANSITION',
            message: 'Studi radiologi yang sudah dilaporkan (REPORTED/final) tidak dapat diubah.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId,
          actorType: 'USER',
          actorUserId: auth.userId,
          action: 'IMAGING_STUDY_UPDATED',
          resourceType: 'ImagingStudy',
          resourceId: studyId,
          outcome: 'SUCCESS',
          correlationId,
        });
        return this.mapImagingStudy(row);
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Study Instance UID ${dto.study_instance_uid ?? ''} sudah terdaftar pada organisasi ini.`,
          });
        }
        throw err;
      }
    });
  }

  async deleteImagingStudy(
    auth: AuthContext,
    studyId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<LockImagingStudyQueryRow>(
        REPORT_IMAGING_STUDY_SELECT_FOR_UPDATE_SQL,
        [orgId, studyId, branchId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Studi radiologi tidak ditemukan.',
        });
      }
      if (existing.reported_at !== null) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          subCode: 'INVALID_STATE_TRANSITION',
          message:
            'Studi radiologi yang sudah dilaporkan (REPORTED/final) tidak dapat dihapus demi keutuhan rekam medis.',
        });
      }

      await client.query(DELETE_IMAGING_STUDY_SQL, [orgId, studyId, branchId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'IMAGING_STUDY_DELETED',
        resourceType: 'ImagingStudy',
        resourceId: studyId,
        outcome: 'SUCCESS',
        correlationId,
      });

      return { deleted: true, id: studyId };
    });
  }

  async reportImagingStudy(
    auth: AuthContext,
    studyId: string,
    dto: ReportImagingStudyDto,
    correlationId: string,
  ): Promise<ImagingStudyView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<LockImagingStudyQueryRow>(
        REPORT_IMAGING_STUDY_SELECT_FOR_UPDATE_SQL,
        [orgId, studyId, branchId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Studi radiologi tidak ditemukan.',
        });
      }
      if (existing.reported_at !== null) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Laporan studi radiologi sudah diterbitkan dan tidak dapat ditimpa.',
        });
      }

      const res = await client.query<Record<string, unknown>>(
        REPORT_IMAGING_STUDY_UPDATE_IMAGING_STUDIES_SQL,
        [orgId, studyId, dto.findings.trim(), dto.impression.trim(), auth.userId, branchId],
      );
      const row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_STATE_TRANSITION',
          message: 'Laporan studi radiologi sudah diterbitkan dan tidak dapat ditimpa.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'IMAGING_STUDY_REPORTED',
        resourceType: 'ImagingStudy',
        resourceId: studyId,
        outcome: 'SUCCESS',
        correlationId,
      });
      return this.mapImagingStudy(row);
    });
  }

  async listLabDeviceMessages(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<LabDeviceMessageView[] | EnvelopedPayload<LabDeviceMessageView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<Record<string, unknown>>(
        client,
        LIST_LAB_DEVICE_MESSAGES_SELECT_LAB_DEVICE_MESSAGES_SQL,
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 50 },
      );
      return wrapOptionalPagination(
        rows.map((r) => this.mapLabDeviceMessage(r)),
        meta,
      );
    });
  }

  async ingestLabDeviceMessage(
    auth: AuthContext,
    dto: IngestLabDeviceMessageDto,
    correlationId: string,
  ): Promise<LabDeviceMessageView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const parsed = parseDevicePayload(dto.protocol, dto.raw_payload);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      let importedCount = 0;
      if (dto.lab_order_id) {
        const orderRes = await client.query<IngestLabDeviceMessageQueryRow>(
          INGEST_LAB_DEVICE_MESSAGE_SELECT_LAB_ORDERS_SQL,
          [orgId, dto.lab_order_id, branchId],
        );
        const order = orderRes.rows[0];
        if (!order) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Order laboratorium tidak ditemukan pada cabang ini.',
          });
        }
        if (order.status === 'VERIFIED' || order.status === 'CANCELLED') {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'INVALID_STATE_TRANSITION',
            message:
              'Order laboratorium yang sudah terverifikasi atau dibatalkan tidak dapat menerima impor hasil alat.',
          });
        }
        if (parsed.length > 0) {
          for (const item of parsed) {
            await client.query(INGEST_LAB_DEVICE_MESSAGE_INSERT_LAB_RESULTS_SQL, [
              orgId,
              dto.lab_order_id,
              item.parameter_code,
              item.parameter_name,
              item.result_value,
              item.unit,
              item.reference_range,
              item.flag,
              `Impor otomatis ${dto.protocol} dari ${dto.device_name}`,
            ]);
            importedCount += 1;
          }
          await client.query(INGEST_LAB_DEVICE_MESSAGE_UPDATE_LAB_ORDERS_SQL, [
            orgId,
            dto.lab_order_id,
            branchId,
          ]);
        }
      }

      const res = await client.query<Record<string, unknown>>(
        INGEST_LAB_DEVICE_MESSAGE_INSERT_LAB_DEVICE_MESSAGES_SQL,
        [
          orgId,
          branchId,
          dto.lab_order_id ?? null,
          dto.device_name.trim(),
          dto.protocol,
          dto.raw_payload,
          JSON.stringify(parsed),
          importedCount,
          auth.userId,
        ],
      );
      const row = res.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'LAB_DEVICE_MESSAGE_INGESTED',
        resourceType: 'LabDeviceMessage',
        resourceId: String(row.id),
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          protocol: dto.protocol,
          parsed_count: parsed.length,
          imported_count: importedCount,
        },
      });
      return this.mapLabDeviceMessage(row);
    });
  }

  private mapBloodUnit(r: Record<string, unknown>): BloodBankUnitView {
    return {
      id: String(r.id),
      branch_id: String(r.branch_id),
      unit_code: String(r.unit_code),
      species_code: String(r.species_code),
      blood_type: String(r.blood_type),
      component_type: String(r.component_type),
      volume_ml: Number(r.volume_ml),
      donor_pet_name: r.donor_pet_name ? String(r.donor_pet_name) : null,
      collected_at: new Date(String(r.collected_at)).toISOString(),
      expires_at: new Date(String(r.expires_at)).toISOString(),
      status: String(r.status) as BloodBankUnitView['status'],
      notes: r.notes ? String(r.notes) : null,
    };
  }

  private mapTransfusion(r: Record<string, unknown>): BloodTransfusionView {
    return {
      id: String(r.id),
      blood_unit_id: String(r.blood_unit_id),
      pet_id: String(r.pet_id),
      admission_id: r.admission_id ? String(r.admission_id) : null,
      crossmatch_result: String(r.crossmatch_result),
      volume_administered_ml: Number(r.volume_administered_ml),
      reaction_notes: r.reaction_notes ? String(r.reaction_notes) : null,
      administered_by_user_id: String(r.administered_by_user_id),
      started_at: new Date(String(r.started_at)).toISOString(),
    };
  }

  private mapIcuLog(r: Record<string, unknown>): IcuVentilatorLogView {
    return {
      id: String(r.id),
      admission_id: String(r.admission_id),
      ventilation_mode: String(r.ventilation_mode),
      fio2_percent: r.fio2_percent != null ? String(r.fio2_percent) : null,
      peep_cmh2o: r.peep_cmh2o != null ? String(r.peep_cmh2o) : null,
      tidal_volume_ml: r.tidal_volume_ml != null ? Number(r.tidal_volume_ml) : null,
      respiratory_rate: r.respiratory_rate != null ? Number(r.respiratory_rate) : null,
      spo2_percent: r.spo2_percent != null ? String(r.spo2_percent) : null,
      etco2_mmhg: r.etco2_mmhg != null ? String(r.etco2_mmhg) : null,
      map_mmhg: r.map_mmhg != null ? String(r.map_mmhg) : null,
      notes: r.notes ? String(r.notes) : null,
      recorded_by_user_id: String(r.recorded_by_user_id),
      recorded_at: new Date(String(r.recorded_at)).toISOString(),
    };
  }

  private mapEquipment(r: Record<string, unknown>): MedicalEquipmentView {
    return {
      id: String(r.id),
      asset_code: String(r.asset_code),
      name: String(r.name),
      category: String(r.category),
      serial_number: r.serial_number ? String(r.serial_number) : null,
      manufacturer: r.manufacturer ? String(r.manufacturer) : null,
      calibration_interval_days: Number(r.calibration_interval_days),
      last_calibrated_at: r.last_calibrated_at
        ? new Date(String(r.last_calibrated_at)).toISOString().slice(0, 10)
        : null,
      next_calibration_due_at: r.next_calibration_due_at
        ? new Date(String(r.next_calibration_due_at)).toISOString().slice(0, 10)
        : null,
      status: String(r.status),
    };
  }

  private mapEquipmentCalibration(r: Record<string, unknown>): EquipmentCalibrationView {
    return {
      id: String(r.id),
      equipment_id: String(r.equipment_id),
      calibrated_at: new Date(String(r.calibrated_at)).toISOString().slice(0, 10),
      next_due_at: new Date(String(r.next_due_at)).toISOString().slice(0, 10),
      technician_name: String(r.technician_name),
      certificate_number: r.certificate_number ? String(r.certificate_number) : null,
      result_status: String(r.result_status),
      notes: r.notes ? String(r.notes) : null,
      created_at: new Date(String(r.created_at)).toISOString(),
    };
  }

  private mapImagingStudy(r: Record<string, unknown>): ImagingStudyView {
    return {
      id: String(r.id),
      pet_id: String(r.pet_id),
      encounter_id: r.encounter_id ? String(r.encounter_id) : null,
      modality: String(r.modality) as ImagingStudyView['modality'],
      study_instance_uid: String(r.study_instance_uid),
      body_part: String(r.body_part),
      pacs_viewer_url: r.pacs_viewer_url ? String(r.pacs_viewer_url) : null,
      findings: r.findings ? String(r.findings) : null,
      impression: r.impression ? String(r.impression) : null,
      reported_by_user_id: r.reported_by_user_id ? String(r.reported_by_user_id) : null,
      reported_at: r.reported_at ? new Date(String(r.reported_at)).toISOString() : null,
      performed_at: new Date(String(r.performed_at)).toISOString(),
    };
  }

  private mapLabDeviceMessage(r: Record<string, unknown>): LabDeviceMessageView {
    const rawParsed = r.parsed_results_json;
    return {
      id: String(r.id),
      lab_order_id: r.lab_order_id ? String(r.lab_order_id) : null,
      device_name: String(r.device_name),
      protocol: String(r.protocol) as LabDeviceProtocol,
      raw_payload: String(r.raw_payload),
      parsed_results: Array.isArray(rawParsed) ? (rawParsed as ParsedDeviceResult[]) : [],
      imported_count: Number(r.imported_count ?? 0),
      received_at: new Date(String(r.received_at)).toISOString(),
    };
  }
}
