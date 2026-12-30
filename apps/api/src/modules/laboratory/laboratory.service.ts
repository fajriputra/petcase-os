import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  envelopedPaginated,
  parsePaginationQuery,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { OutboxService } from '../../common/outbox/outbox.service';
import { DocumentSequenceService } from '../../common/sequences/document-sequence.service';
import { requireOrgBranchContext, requireOrgContext } from '../../common/utils/context.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService, type MedicalAccessLogInput } from '../audit/audit.service';
import type {
  AddLabResultDto,
  AddLabSampleDto,
  CreateLabOrderDto,
  UpdateLabOrderDto,
} from './laboratory.dto';
import {
  ADD_RESULT_UPDATE_LAB_ORDERS_SQL,
  ADD_SAMPLE_UPDATE_LAB_ORDERS_SQL,
  CHECK_LAB_ORDER_DEVICE_MESSAGES_SQL,
  COUNT_LAB_ORDERS_SQL,
  CREATE_ORDER_SELECT_PETS_SQL,
  DELETE_LAB_ORDER_SQL,
  DELETE_LAB_RESULTS_BY_ORDER_SQL,
  DELETE_LAB_SAMPLES_BY_ORDER_SQL,
  INSERT_LAB_ORDER_SQL,
  INSERT_LAB_RESULT_SQL,
  INSERT_LAB_SAMPLE_SQL,
  LIST_LAB_ORDERS_SQL,
  SELECT_LAB_ORDER_BY_ID_FOR_UPDATE_SQL,
  SELECT_LAB_ORDER_BY_ID_SQL,
  SELECT_LAB_RESULTS_SQL,
  SELECT_LAB_SAMPLES_SQL,
  VALIDATE_ENCOUNTER_FOR_PET_IN_BRANCH_SQL,
  VERIFY_ORDER_SELECT_LAB_RESULTS_SQL,
  VERIFY_ORDER_UPDATE_LAB_ORDERS_SQL,
  buildUpdateLabOrderSql,
} from './laboratory.queries';
import type {
  CreateOrderQueryRow,
  LabOrderPriority,
  LabOrderStatus,
  LabOrderView,
  LabResultFlag,
  LabResultView,
  LabSampleStatus,
  LabSampleView,
  VerifyOrderQueryRow,
} from './laboratory.types';

@Injectable()
export class LaboratoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: DocumentSequenceService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async listOrders(
    auth: AuthContext,
    query?: string | { status?: string; q?: string; page?: string; page_size?: string },
  ): Promise<EnvelopedPayload<LabOrderView[]>> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const opts = typeof query === 'string' ? { status: query } : (query ?? {});
    const pag = parsePaginationQuery(opts.page, opts.page_size, {
      defaultPageSize: 100,
      maxPageSize: 100,
    });
    const statusFilter = opts.status?.trim() || null;
    const searchLike = opts.q?.trim() ? `%${opts.q.trim()}%` : null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const countRes = await client.query<{ total: number }>(COUNT_LAB_ORDERS_SQL, [
        orgId,
        branchId,
        statusFilter,
        searchLike,
      ]);
      const total = Number(countRes.rows[0]?.total ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
      const safePage = Math.min(pag.page, totalPages);
      const safeOffset = (safePage - 1) * pag.pageSize;

      const res = await client.query<Record<string, unknown>>(LIST_LAB_ORDERS_SQL, [
        orgId,
        branchId,
        statusFilter,
        searchLike,
        pag.pageSize,
        safeOffset,
      ]);
      const items: LabOrderView[] = [];
      for (const row of res.rows) {
        items.push(await this.hydrateOrder(client, orgId, row));
      }
      return envelopedPaginated(items, safePage, pag.pageSize, total);
    });
  }

  async getOrder(
    auth: AuthContext,
    orderId: string,
    meta?: { correlationId?: string; ipAddress?: string },
  ): Promise<LabOrderView> {
    const orgId = requireOrgContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<Record<string, unknown>>(SELECT_LAB_ORDER_BY_ID_SQL, [
        orgId,
        orderId,
      ]);
      const row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Order lab tidak ditemukan.',
        });
      }
      await this.audit.recordMedicalAccessInTx(client, {
        organizationId: orgId,
        branchId: auth.activeBranchId ?? String(row.branch_id),
        actorUserId: auth.userId,
        petId: String(row.pet_id),
        resourceType: 'LAB_ORDER' as unknown as MedicalAccessLogInput['resourceType'],
        resourceId: String(row.id),
        accessAction: 'VIEW',
        correlationId: meta?.correlationId,
        ipAddress: meta?.ipAddress,
      });
      return this.hydrateOrder(client, orgId, row);
    });
  }

  async createOrder(
    auth: AuthContext,
    dto: CreateLabOrderDto,
    correlationId: string,
  ): Promise<LabOrderView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const petRes = await client.query<CreateOrderQueryRow>(CREATE_ORDER_SELECT_PETS_SQL, [
        orgId,
        dto.pet_id,
      ]);
      const pet = petRes.rows[0];
      if (!pet) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pasien hewan tidak ditemukan.',
        });
      }

      if (dto.encounter_id) {
        const encRes = await client.query<{ id: string }>(
          VALIDATE_ENCOUNTER_FOR_PET_IN_BRANCH_SQL,
          [dto.encounter_id, orgId, branchId, dto.pet_id],
        );
        if (!encRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message:
              'Kunjungan klinis tidak ditemukan atau tidak sesuai dengan pasien dan cabang aktif.',
          });
        }
      }

      const seq = await this.sequences.nextInTx(client, {
        organizationId: orgId,
        branchId,
        documentType: 'LAB_ORDER',
        periodKey: this.sequences.currentYearMonthPeriod(),
        prefix: 'LAB',
      });

      const res = await client.query<Record<string, unknown>>(INSERT_LAB_ORDER_SQL, [
        orgId,
        branchId,
        seq.formattedCode,
        dto.pet_id,
        dto.encounter_id ?? null,
        auth.userId,
        dto.panel_name.trim(),
        dto.priority ?? 'ROUTINE',
        dto.clinical_notes?.trim() ?? null,
      ]);
      const created = res.rows[0];
      if (!created) {
        throw new DomainException({
          status: HttpStatus.INTERNAL_SERVER_ERROR,
          code: 'INTERNAL_ERROR',
          message: 'Gagal membuat order lab.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'LAB_ORDER_CREATED',
        resourceType: 'LabOrder',
        resourceId: String(created.id),
        outcome: 'SUCCESS',
        correlationId,
        metadata: { order_number: seq.formattedCode, panel_name: dto.panel_name },
      });

      return this.hydrateOrder(client, orgId, { ...created, pet_name: pet.name });
    });
  }

  async updateOrder(
    auth: AuthContext,
    orderId: string,
    dto: UpdateLabOrderDto,
    correlationId: string,
  ): Promise<LabOrderView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const order = await this.requireMutableOrderInTx(client, orgId, branchId, orderId);

      const sets: string[] = ['updated_at = NOW()'];
      const vals: unknown[] = [orgId, orderId];
      let idx = 3;

      if (dto.panel_name !== undefined) {
        sets.push(`panel_name = $${idx++}`);
        vals.push(dto.panel_name.trim());
      }
      if (dto.priority !== undefined) {
        sets.push(`priority = $${idx++}::"LabOrderPriority"`);
        vals.push(dto.priority);
      }
      if (dto.clinical_notes !== undefined) {
        sets.push(`clinical_notes = $${idx++}`);
        vals.push(dto.clinical_notes ? dto.clinical_notes.trim() : null);
      }

      const updRes = await client.query<Record<string, unknown>>(
        buildUpdateLabOrderSql(sets.join(', ')),
        vals,
      );
      const updated = (updRes.rows[0] ?? order) as Record<string, unknown>;

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'LAB_ORDER_UPDATED',
        resourceType: 'LabOrder',
        resourceId: orderId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          order_number: String(order.order_number),
          panel_name: String(updated.panel_name),
          priority: String(updated.priority),
        },
      });

      return this.hydrateOrder(client, orgId, {
        ...updated,
        pet_name: order.pet_name,
        active_invoice_id: order.active_invoice_id,
        invoice_number: order.invoice_number,
        invoice_status: order.invoice_status,
      });
    });
  }

  async deleteOrder(
    auth: AuthContext,
    orderId: string,
    correlationId: string,
  ): Promise<{ id: string; deleted: boolean }> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const order = await this.requireMutableOrderInTx(client, orgId, branchId, orderId);

      if (order.active_invoice_id) {
        const invoiceNumber = order.invoice_number
          ? String(order.invoice_number)
          : String(order.active_invoice_id);
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Order lab ini sudah memiliki faktur aktif (${invoiceNumber}) sehingga tidak dapat dihapus. Batalkan (Void) faktur terlebih dahulu jika ingin menghapus.`,
        });
      }

      const devMsgRes = await client.query<{ has_messages: boolean }>(
        CHECK_LAB_ORDER_DEVICE_MESSAGES_SQL,
        [orgId, orderId],
      );
      if (devMsgRes.rows[0]?.has_messages) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Order laboratorium ini sudah menerima log data otomatis dari alat laboratorium sehingga tidak dapat dihapus.',
        });
      }

      await client.query(DELETE_LAB_RESULTS_BY_ORDER_SQL, [orgId, orderId]);
      await client.query(DELETE_LAB_SAMPLES_BY_ORDER_SQL, [orgId, orderId]);
      await client.query(DELETE_LAB_ORDER_SQL, [orgId, orderId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'LAB_ORDER_DELETED',
        resourceType: 'LabOrder',
        resourceId: orderId,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          order_number: String(order.order_number),
          panel_name: String(order.panel_name),
        },
      });

      return { id: orderId, deleted: true };
    });
  }

  async addSample(
    auth: AuthContext,
    orderId: string,
    dto: AddLabSampleDto,
    correlationId: string,
  ): Promise<LabSampleView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const order = await this.requireMutableOrderInTx(client, orgId, branchId, orderId);
      const sampleCode = `SMP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const res = await client.query<Record<string, unknown>>(INSERT_LAB_SAMPLE_SQL, [
        orgId,
        orderId,
        sampleCode,
        dto.sample_type.trim(),
        dto.status ?? 'COLLECTED',
        dto.notes?.trim() ?? null,
      ]);

      if (String(order.status) === 'ORDERED') {
        await client.query(ADD_SAMPLE_UPDATE_LAB_ORDERS_SQL, [orgId, orderId]);
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'LAB_SAMPLE_RECORDED',
        resourceType: 'LabSample',
        resourceId: String(res.rows[0]?.id ?? orderId),
        outcome: 'SUCCESS',
        correlationId,
      });

      return this.mapSample(res.rows[0] as Record<string, unknown>);
    });
  }

  async addResult(
    auth: AuthContext,
    orderId: string,
    dto: AddLabResultDto,
    correlationId: string,
  ): Promise<LabResultView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.requireMutableOrderInTx(client, orgId, branchId, orderId);

      const res = await client.query<Record<string, unknown>>(INSERT_LAB_RESULT_SQL, [
        orgId,
        orderId,
        dto.parameter_code.trim().toUpperCase(),
        dto.parameter_name.trim(),
        dto.result_value.trim(),
        dto.unit?.trim() ?? null,
        dto.reference_range?.trim() ?? null,
        dto.flag ?? 'NORMAL',
        dto.notes?.trim() ?? null,
      ]);

      await client.query(ADD_RESULT_UPDATE_LAB_ORDERS_SQL, [orgId, orderId]);

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'LAB_RESULT_RECORDED',
        resourceType: 'LabResult',
        resourceId: String(res.rows[0]?.id ?? orderId),
        outcome: 'SUCCESS',
        correlationId,
      });

      return this.mapResult(res.rows[0] as Record<string, unknown>);
    });
  }

  async verifyOrder(
    auth: AuthContext,
    orderId: string,
    correlationId: string,
  ): Promise<LabOrderView> {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const order = await this.requireMutableOrderInTx(client, orgId, branchId, orderId);
      const countRes = await client.query<VerifyOrderQueryRow>(
        VERIFY_ORDER_SELECT_LAB_RESULTS_SQL,
        [orgId, orderId],
      );
      if (Number(countRes.rows[0]?.count ?? 0) === 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Minimal satu hasil parameter laboratorium wajib dicatat sebelum verifikasi.',
        });
      }

      const updatedRes = await client.query<Record<string, unknown>>(
        VERIFY_ORDER_UPDATE_LAB_ORDERS_SQL,
        [orgId, orderId, auth.userId],
      );

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorType: 'USER',
        actorUserId: auth.userId,
        action: 'LAB_ORDER_VERIFIED',
        resourceType: 'LabOrder',
        resourceId: orderId,
        outcome: 'SUCCESS',
        correlationId,
      });

      await this.outbox.publishInTx(client, {
        organizationId: orgId,
        aggregateType: 'LabOrder',
        aggregateId: orderId,
        eventType: 'laboratory.order_verified',
        correlationId,
        payload: {
          lab_order_id: orderId,
          order_number: String(order.order_number),
          branch_id: branchId,
          pet_id: String(order.pet_id),
        },
      });

      return this.hydrateOrder(client, orgId, {
        ...(updatedRes.rows[0] as Record<string, unknown>),
        pet_name: order.pet_name,
        active_invoice_id: order.active_invoice_id,
        invoice_number: order.invoice_number,
        invoice_status: order.invoice_status,
      });
    });
  }

  private async requireMutableOrderInTx(
    client: PoolClient,
    orgId: string,
    branchId: string,
    orderId: string,
  ): Promise<Record<string, unknown>> {
    const res = await client.query<Record<string, unknown>>(SELECT_LAB_ORDER_BY_ID_FOR_UPDATE_SQL, [
      orgId,
      orderId,
    ]);
    const row = res.rows[0];
    if (!row || String(row.branch_id) !== branchId) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Order lab tidak ditemukan.',
      });
    }
    const status = String(row.status);
    if (status === 'VERIFIED' || status === 'CANCELLED') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'ENCOUNTER_FINALIZED',
        message:
          'Order laboratorium yang sudah terverifikasi atau dibatalkan bersifat permanen dan tidak dapat diubah atau dihapus.',
      });
    }
    return row;
  }

  private async hydrateOrder(
    client: PoolClient,
    orgId: string,
    row: Record<string, unknown>,
  ): Promise<LabOrderView> {
    const orderId = String(row.id);
    const samplesRes = await client.query<Record<string, unknown>>(SELECT_LAB_SAMPLES_SQL, [
      orgId,
      orderId,
    ]);
    const resultsRes = await client.query<Record<string, unknown>>(SELECT_LAB_RESULTS_SQL, [
      orgId,
      orderId,
    ]);

    return {
      id: orderId,
      branch_id: String(row.branch_id),
      order_number: String(row.order_number),
      pet_id: String(row.pet_id),
      pet_name: String(row.pet_name ?? ''),
      encounter_id: row.encounter_id ? String(row.encounter_id) : null,
      panel_name: String(row.panel_name),
      priority: String(row.priority) as LabOrderPriority,
      status: String(row.status) as LabOrderStatus,
      clinical_notes: row.clinical_notes ? String(row.clinical_notes) : null,
      invoice_id: row.active_invoice_id ? String(row.active_invoice_id) : null,
      invoice_number: row.invoice_number ? String(row.invoice_number) : null,
      invoice_status: row.invoice_status ? String(row.invoice_status) : null,
      verified_at: row.verified_at ? new Date(String(row.verified_at)).toISOString() : null,
      created_at: new Date(String(row.created_at)).toISOString(),
      updated_at: new Date(String(row.updated_at)).toISOString(),
      samples: samplesRes.rows.map((s) => this.mapSample(s)),
      results: resultsRes.rows.map((r) => this.mapResult(r)),
    };
  }

  private mapSample(row: Record<string, unknown>): LabSampleView {
    return {
      id: String(row.id),
      lab_order_id: String(row.lab_order_id),
      sample_code: String(row.sample_code),
      sample_type: String(row.sample_type),
      status: String(row.status) as LabSampleStatus,
      notes: row.notes ? String(row.notes) : null,
      collected_at: new Date(String(row.collected_at)).toISOString(),
    };
  }

  private mapResult(row: Record<string, unknown>): LabResultView {
    return {
      id: String(row.id),
      lab_order_id: String(row.lab_order_id),
      parameter_code: String(row.parameter_code),
      parameter_name: String(row.parameter_name),
      result_value: String(row.result_value),
      unit: row.unit ? String(row.unit) : null,
      reference_range: row.reference_range ? String(row.reference_range) : null,
      flag: String(row.flag) as LabResultFlag,
      notes: row.notes ? String(row.notes) : null,
      recorded_at: new Date(String(row.recorded_at)).toISOString(),
    };
  }
}
