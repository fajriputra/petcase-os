import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { requireOrgBranchContext } from '../../common/utils/context.util';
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
} from './hospital-advanced.types';
import {
  CREATE_BLOOD_UNIT_INSERT_BLOOD_BANK_UNITS_SQL,
  CREATE_EQUIPMENT_INSERT_MEDICAL_EQUIPMENTS_SQL,
  CREATE_ICU_LOG_INSERT_ICU_VENTILATOR_LOGS_SQL,
  CREATE_ICU_LOG_SELECT_ADMISSION_SQL,
  CREATE_IMAGING_STUDY_INSERT_IMAGING_STUDIES_SQL,
  INGEST_LAB_DEVICE_MESSAGE_INSERT_LAB_DEVICE_MESSAGES_SQL,
  INGEST_LAB_DEVICE_MESSAGE_INSERT_LAB_RESULTS_SQL,
  INGEST_LAB_DEVICE_MESSAGE_SELECT_LAB_ORDERS_SQL,
  INGEST_LAB_DEVICE_MESSAGE_UPDATE_LAB_ORDERS_SQL,
  LIST_BLOOD_UNITS_SELECT_BLOOD_BANK_UNITS_SQL,
  LIST_EQUIPMENTS_SELECT_MEDICAL_EQUIPMENTS_SQL,
  LIST_ICU_LOGS_SELECT_ICU_VENTILATOR_LOGS_SQL,
  LIST_IMAGING_STUDIES_SELECT_IMAGING_STUDIES_SQL,
  LIST_LAB_DEVICE_MESSAGES_SELECT_LAB_DEVICE_MESSAGES_SQL,
  LIST_TRANSFUSIONS_SELECT_BLOOD_TRANSFUSIONS_SQL,
  RECORD_CALIBRATION_INSERT_EQUIPMENT_CALIBRATIONS_SQL,
  RECORD_CALIBRATION_SELECT_MEDICAL_EQUIPMENTS_SQL,
  RECORD_CALIBRATION_UPDATE_MEDICAL_EQUIPMENTS_SQL,
  RECORD_TRANSFUSION_INSERT_BLOOD_TRANSFUSIONS_SQL,
  RECORD_TRANSFUSION_SELECT_BLOOD_BANK_UNITS_SQL,
  RECORD_TRANSFUSION_UPDATE_BLOOD_BANK_UNITS_SQL,
  REPORT_IMAGING_STUDY_SELECT_FOR_UPDATE_SQL,
  REPORT_IMAGING_STUDY_UPDATE_IMAGING_STUDIES_SQL,
} from './hospital-advanced.queries';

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
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(
        CREATE_BLOOD_UNIT_INSERT_BLOOD_BANK_UNITS_SQL,
        [
          orgId,
          branchId,
          dto.unit_code.trim().toUpperCase(),
          dto.species_code.trim().toUpperCase(),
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

      await client.query(RECORD_TRANSFUSION_UPDATE_BLOOD_BANK_UNITS_SQL, [orgId, unitId]);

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
      const row = res.rows[0]!;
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
      if (adm.status === 'DISCHARGED' || adm.status === 'DECEASED' || adm.status === 'TRANSFERRED') {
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
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(
        CREATE_EQUIPMENT_INSERT_MEDICAL_EQUIPMENTS_SQL,
        [
          orgId,
          branchId,
          dto.asset_code.trim().toUpperCase(),
          dto.name.trim(),
          dto.category.trim(),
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

      return {
        id: String(row.id),
        equipment_id: String(row.equipment_id),
        calibrated_at: new Date(String(row.calibrated_at)).toISOString().slice(0, 10),
        next_due_at: new Date(String(row.next_due_at)).toISOString().slice(0, 10),
        technician_name: String(row.technician_name),
        certificate_number: row.certificate_number ? String(row.certificate_number) : null,
        result_status: String(row.result_status),
        notes: row.notes ? String(row.notes) : null,
        created_at: new Date(String(row.created_at)).toISOString(),
      };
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
