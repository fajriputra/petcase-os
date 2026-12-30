import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { buildPaginationMeta, parsePaginationQuery } from '../../common/http/pagination.util';
import { requireOrgContext } from '../../common/utils/context.util';
import { parseSafeLimit } from '../../common/utils/format.util';
import { PrismaService } from '../../database/prisma.service';
import { decodeTimeCursor, encodeTimeCursor, sanitizeAuditMetadata } from './audit.helpers';
import {
  buildCountAuditLogsSql,
  buildListAuditLogsSql,
  buildListMedicalAccessLogsSql,
  INSERT_AUDIT_LOG_SQL,
  INSERT_MEDICAL_ACCESS_LOG_SQL,
} from './audit.queries';
import type {
  AuditLogInput,
  AuditLogRow,
  ListAuditLogsQueryInput,
  MedicalAccessLogInput,
  MedicalAccessLogRow,
} from './audit.types';

export type { AuditLogInput, MedicalAccessLogInput } from './audit.types';

const VALID_AUDIT_OUTCOMES = new Set(['SUCCESS', 'DENIED', 'FAILED']);

function validateAuditOutcomeFilter(raw?: string): 'SUCCESS' | 'DENIED' | 'FAILED' | undefined {
  if (!raw || !raw.trim()) return undefined;
  const upper = raw.trim().toUpperCase();
  if (upper === 'ALL') return undefined;
  if (!VALID_AUDIT_OUTCOMES.has(upper)) {
    throw new DomainException({
      status: HttpStatus.BAD_REQUEST,
      code: 'VALIDATION_ERROR',
      message: 'Filter outcome audit tidak valid. Gunakan SUCCESS, DENIED, atau FAILED.',
    });
  }
  return upper as 'SUCCESS' | 'DENIED' | 'FAILED';
}

/**
 * Layanan Audit Append-Only kanonis (ADR-0002, ADR-0008, ADR-0011).
 * Hanya mendukung INSERT & SELECT baca-saja (tidak pernah UPDATE/DELETE).
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async recordInTx(client: PoolClient, input: AuditLogInput): Promise<void> {
    const cleanMeta = sanitizeAuditMetadata(input.metadata);
    await client.query(INSERT_AUDIT_LOG_SQL, [
      input.organizationId ?? null,
      input.branchId ?? null,
      input.actorType ?? 'USER',
      input.actorUserId ?? null,
      input.action,
      input.resourceType,
      input.resourceId ?? null,
      input.outcome ?? 'SUCCESS',
      input.reason ?? null,
      input.correlationId ?? null,
      input.ipAddress ?? null,
      input.userAgent ?? null,
      cleanMeta ? JSON.stringify(cleanMeta) : null,
    ]);
  }

  async recordBestEffort(input: AuditLogInput): Promise<void> {
    try {
      if (input.organizationId) {
        await this.prisma.withTenantTransaction(input.organizationId, (client) =>
          this.recordInTx(client, input),
        );
      } else {
        await this.prisma.withPlatformSystemTransaction((client) => this.recordInTx(client, input));
      }
    } catch (error) {
      this.logger.warn(
        { err: error instanceof Error ? error.message : String(error), action: input.action },
        'Gagal mencatat audit_log non-blocking',
      );
    }
  }

  async listAuditLogsEnvelope(auth: AuthContext, query: ListAuditLogsQueryInput) {
    const organizationId = requireOrgContext(auth);
    const validatedOutcome = validateAuditOutcomeFilter(query.outcome);
    const pag = parsePaginationQuery(query.page, query.pageSize, {
      defaultPageSize: 10,
      maxPageSize: 100,
    });
    if (pag.requested) {
      return this.prisma.withTenantTransaction(organizationId, async (client) => {
        const conditions: string[] = ['organization_id = $1'];
        const values: unknown[] = [organizationId];
        let idx = 2;

        if (query.action) {
          conditions.push(`action = $${idx++}`);
          values.push(query.action);
        }
        if (validatedOutcome) {
          conditions.push(`outcome = $${idx++}::"AuditOutcome"`);
          values.push(validatedOutcome);
        }
        if (query.q?.trim()) {
          conditions.push(
            `(action ILIKE $${idx} OR resource_type ILIKE $${idx} OR COALESCE(reason, '') ILIKE $${idx})`,
          );
          values.push(`%${query.q.trim()}%`);
          idx++;
        }

        const countRes = await client.query<{ total: number }>(
          buildCountAuditLogsSql(conditions),
          values,
        );
        const total = Number(countRes.rows[0]?.total ?? 0);
        const pagination = buildPaginationMeta(pag.page, pag.pageSize, total);
        const safeOffset = (pagination.page - 1) * pagination.page_size;

        const res = await client.query<AuditLogRow>(
          buildListAuditLogsSql(conditions, idx, idx + 1),
          [...values, pagination.page_size, safeOffset],
        );

        const items = res.rows.map((r) => ({
          id: r.id,
          organization_id: r.organization_id,
          branch_id: r.branch_id,
          actor_type: r.actor_type,
          actor_user_id: r.actor_user_id,
          action: r.action,
          resource_type: r.resource_type,
          resource_id: r.resource_id,
          outcome: r.outcome,
          reason: r.reason,
          correlation_id: r.correlation_id,
          ip_address: r.ip_address,
          metadata: r.metadata,
          created_at: r.created_at.toISOString(),
        }));

        return {
          data: items,
          meta: {
            ...pagination,
          },
        };
      });
    }

    const limit = parseSafeLimit(query.limitRaw, 25, 100);
    const result = await this.listForOrganization({
      organizationId,
      action: query.action,
      outcome: validatedOutcome,
      limit,
      cursor: query.cursor,
    });
    return {
      data: result.items,
      meta: {
        next_cursor: result.next_cursor,
        has_more: result.has_more,
      },
    };
  }

  async listForOrganization(params: {
    organizationId: string;
    action?: string;
    outcome?: string;
    limit: number;
    cursor?: string;
  }) {
    const safeLimit = Math.min(Math.max(params.limit, 1), 100);
    const validatedOutcome = validateAuditOutcomeFilter(params.outcome);
    const decodedCursor = decodeTimeCursor(params.cursor);

    return this.prisma.withTenantTransaction(params.organizationId, async (client) => {
      const conditions: string[] = ['organization_id = $1'];
      const values: unknown[] = [params.organizationId];
      let idx = 2;

      if (params.action) {
        conditions.push(`action = $${idx++}`);
        values.push(params.action);
      }
      if (validatedOutcome) {
        conditions.push(`outcome = $${idx++}::"AuditOutcome"`);
        values.push(validatedOutcome);
      }
      if (decodedCursor) {
        conditions.push(`(created_at, id) < ($${idx++}::timestamptz, $${idx++}::uuid)`);
        values.push(decodedCursor.v, decodedCursor.id);
      }

      values.push(safeLimit + 1);
      const res = await client.query<AuditLogRow>(buildListAuditLogsSql(conditions, idx), values);

      const hasMore = res.rows.length > safeLimit;
      const items = (hasMore ? res.rows.slice(0, safeLimit) : res.rows).map((r) => ({
        id: r.id,
        organization_id: r.organization_id,
        branch_id: r.branch_id,
        actor_type: r.actor_type,
        actor_user_id: r.actor_user_id,
        action: r.action,
        resource_type: r.resource_type,
        resource_id: r.resource_id,
        outcome: r.outcome,
        reason: r.reason,
        correlation_id: r.correlation_id,
        ip_address: r.ip_address,
        metadata: r.metadata,
        created_at: r.created_at.toISOString(),
      }));

      const last = items[items.length - 1];
      const nextCursor = hasMore && last ? encodeTimeCursor(last.created_at, last.id) : null;

      return { items, next_cursor: nextCursor, has_more: hasMore };
    });
  }

  async recordMedicalAccessInTx(client: PoolClient, input: MedicalAccessLogInput): Promise<void> {
    await client.query(INSERT_MEDICAL_ACCESS_LOG_SQL, [
      input.organizationId,
      input.branchId ?? null,
      input.actorUserId,
      input.petId ?? null,
      input.resourceType,
      input.resourceId,
      input.fileAssetId ?? null,
      input.accessAction ?? 'VIEW',
      input.correlationId ?? null,
      input.ipAddress ?? null,
    ]);
  }

  async listMedicalAccessLogs(params: {
    organizationId: string;
    petId?: string;
    actorUserId?: string;
    resourceType?: string;
    limit: number;
    cursor?: string;
  }) {
    const safeLimit = Math.min(Math.max(params.limit, 1), 100);
    const decodedCursor = decodeTimeCursor(params.cursor);

    return this.prisma.withTenantTransaction(params.organizationId, async (client) => {
      const conditions: string[] = ['m.organization_id = $1'];
      const values: unknown[] = [params.organizationId];
      let idx = 2;

      if (params.petId) {
        conditions.push(`m.pet_id = $${idx++}`);
        values.push(params.petId);
      }
      if (params.actorUserId) {
        conditions.push(`m.actor_user_id = $${idx++}`);
        values.push(params.actorUserId);
      }
      if (params.resourceType) {
        conditions.push(`m.resource_type = $${idx++}`);
        values.push(params.resourceType);
      }
      if (decodedCursor) {
        conditions.push(`(m.accessed_at, m.id) < ($${idx++}::timestamptz, $${idx++}::uuid)`);
        values.push(decodedCursor.v, decodedCursor.id);
      }

      values.push(safeLimit + 1);
      const res = await client.query<MedicalAccessLogRow>(
        buildListMedicalAccessLogsSql(conditions, idx),
        values,
      );

      const hasMore = res.rows.length > safeLimit;
      const items = (hasMore ? res.rows.slice(0, safeLimit) : res.rows).map((r) => ({
        id: r.id,
        organization_id: r.organization_id,
        branch_id: r.branch_id,
        actor_user_id: r.actor_user_id,
        actor_name: r.actor_name,
        pet_id: r.pet_id,
        pet_name: r.pet_name,
        resource_type: r.resource_type,
        resource_id: r.resource_id,
        file_asset_id: r.file_asset_id,
        access_action: r.access_action,
        correlation_id: r.correlation_id,
        ip_address: r.ip_address,
        accessed_at: r.accessed_at.toISOString(),
      }));

      const last = items[items.length - 1];
      const nextCursor = hasMore && last ? encodeTimeCursor(last.accessed_at, last.id) : null;

      return { items, next_cursor: nextCursor, has_more: hasMore };
    });
  }
}
