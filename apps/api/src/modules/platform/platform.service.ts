import { HttpStatus, Injectable } from '@nestjs/common';
import type { ErrorSubCode } from '@petcare/types';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  paginateArray,
  parsePaginationQuery,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import { PrismaService } from '../../database/prisma.service';
import { QueueWorkersService } from '../../queue/workers/queue-workers.service';
import type { MaintenanceCycleSummary } from '../../queue/workers/workers.types';
import { AuditService } from '../audit/audit.service';
import { DEFAULT_BREAK_GLASS_HOURS } from './platform.constants';
import type { CreatePlatformAccessGrantDto } from './platform.dto';
import {
  COUNT_ORG_ACTIVE_BRANCHES_SQL,
  COUNT_ORG_ACTIVE_MEMBERSHIPS_SQL,
  COUNT_ORG_OUTBOX_STATUS_SQL,
  COUNT_ORG_READY_FILES_SQL,
  FIND_ACTIVE_PLATFORM_GRANT_SQL,
  FIND_ORG_BASIC_SQL,
  FIND_ORG_DIAGNOSTICS_PROFILE_SQL,
  FIND_ORG_LATEST_SUBSCRIPTION_SQL,
  INSERT_PLATFORM_GRANT_SQL,
  LIST_OPERATOR_GRANTS_IN_ORG_SQL,
  LIST_ORG_IDS_SQL,
  LIST_ORG_RECENT_AUDITS_SQL,
  LIST_ORGS_BASIC_SQL,
  REVOKE_PLATFORM_GRANT_SQL,
} from './platform.queries';
import type {
  CreateAccessGrantQueryRow,
  GetOrganizationDiagnosticsQueryRow,
  GetOrganizationDiagnosticsQueryRow2,
  GetOrganizationDiagnosticsQueryRow3,
  GetOrganizationDiagnosticsQueryRow4,
  GetOrganizationDiagnosticsQueryRow5,
  GetOrganizationDiagnosticsQueryRow6,
  ListAccessGrantsQueryRow,
  ListAccessGrantsQueryRow2,
  OrganizationDiagnosticsView,
  PlatformAccessGrantView,
  PlatformAccessScopeValue,
  RevokeAccessGrantQueryRow,
  RevokeAccessGrantQueryRow2,
} from './platform.types';

/**
 * Layanan Akses Break-Glass Platform Admin (ADR-0011).
 */
@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly queueWorkers: QueueWorkersService,
  ) {}

  async listAccessGrants(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<PlatformAccessGrantView[] | EnvelopedPayload<PlatformAccessGrantView[]>> {
    const orgsRes = await this.prisma.queryGlobal<ListAccessGrantsQueryRow2>(LIST_ORGS_BASIC_SQL);
    const allGrants: PlatformAccessGrantView[] = [];
    const now = Date.now();

    for (const org of orgsRes.rows) {
      const rows = await this.prisma.withTenantTransaction(org.id, async (client) => {
        const res = await client.query<ListAccessGrantsQueryRow>(LIST_OPERATOR_GRANTS_IN_ORG_SQL, [
          org.id,
          auth.userId,
        ]);
        return res.rows;
      });

      for (const r of rows) {
        allGrants.push({
          ...r,
          organization_name: org.name,
          organization_slug: org.slug,
          starts_at: r.starts_at.toISOString(),
          expires_at: r.expires_at.toISOString(),
          revoked_at: r.revoked_at?.toISOString() ?? null,
          is_active: r.revoked_at === null && r.expires_at.getTime() > now,
          created_at: r.created_at.toISOString(),
        });
      }
    }

    const qLower = query.q?.trim().toLowerCase() ?? '';
    const filtered = qLower
      ? allGrants.filter(
          (g) =>
            g.organization_name.toLowerCase().includes(qLower) ||
            g.organization_slug.toLowerCase().includes(qLower) ||
            g.reason.toLowerCase().includes(qLower) ||
            g.scope.toLowerCase().includes(qLower) ||
            (g.ticket_ref?.toLowerCase().includes(qLower) ?? false),
        )
      : allGrants;

    const sorted = filtered.sort((a, b) => b.created_at.localeCompare(a.created_at));
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 20,
      maxPageSize: 100,
    });
    if (pag.requested) {
      const { slice, pagination } = paginateArray(sorted, pag.page, pag.pageSize);
      return wrapOptionalPagination(slice, pagination);
    }

    return wrapOptionalPagination(sorted.slice(0, 50), null);
  }

  async createAccessGrant(
    auth: AuthContext,
    dto: CreatePlatformAccessGrantDto,
    correlationId?: string,
  ): Promise<PlatformAccessGrantView> {
    const durationHours = dto.duration_hours ?? DEFAULT_BREAK_GLASS_HOURS;
    const scope: PlatformAccessScopeValue = dto.scope ?? 'METADATA_ONLY';
    const trimmedTicketRef = dto.ticket_ref?.trim() ?? '';

    if (scope === 'CLINICAL_EMERGENCY_APPROVED' && trimmedTicketRef.length < 3) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        subCode: 'TICKET_REF_REQUIRED' as unknown as ErrorSubCode,
        message:
          'Nomor tiket dukungan (minimal 3 karakter) wajib diisi untuk akses darurat klinis.',
      });
    }

    const orgRes = await this.prisma.queryGlobal<ListAccessGrantsQueryRow2>(FIND_ORG_BASIC_SQL, [
      dto.organization_id,
    ]);
    const org = orgRes.rows[0];
    if (!org) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Organisasi target tidak ditemukan.',
      });
    }

    return this.prisma.withTenantTransaction(org.id, async (client) => {
      const res = await client.query<CreateAccessGrantQueryRow>(INSERT_PLATFORM_GRANT_SQL, [
        auth.userId,
        org.id,
        scope,
        dto.reason.trim(),
        trimmedTicketRef || null,
        String(durationHours),
      ]);
      const grant = res.rows[0];
      if (!grant) throw new Error('Gagal membuat grant break-glass.');

      await this.audit.recordInTx(client, {
        organizationId: org.id,
        actorUserId: auth.userId,
        action: 'PLATFORM_BREAK_GLASS_GRANTED',
        resourceType: 'PlatformAdminAccessGrant',
        resourceId: grant.id,
        correlationId,
        metadata: { scope, ticket_ref: trimmedTicketRef || null, duration_hours: durationHours },
      });

      return {
        id: grant.id,
        operator_user_id: auth.userId,
        organization_id: org.id,
        organization_name: org.name,
        organization_slug: org.slug,
        scope,
        reason: dto.reason.trim(),
        ticket_ref: trimmedTicketRef || null,
        starts_at: grant.starts_at.toISOString(),
        expires_at: grant.expires_at.toISOString(),
        revoked_at: null,
        is_active: true,
        created_at: grant.created_at.toISOString(),
      };
    });
  }

  async revokeAccessGrant(auth: AuthContext, grantId: string, correlationId?: string) {
    const orgsRes = await this.prisma.queryGlobal<RevokeAccessGrantQueryRow2>(LIST_ORG_IDS_SQL);
    for (const org of orgsRes.rows) {
      const revoked = await this.prisma.withTenantTransaction(org.id, async (client) => {
        const res = await client.query<RevokeAccessGrantQueryRow>(REVOKE_PLATFORM_GRANT_SQL, [
          grantId,
          org.id,
          auth.userId,
        ]);
        const row = res.rows[0];
        if (!row) return null;

        await this.audit.recordInTx(client, {
          organizationId: org.id,
          actorUserId: auth.userId,
          action: 'PLATFORM_BREAK_GLASS_REVOKED',
          resourceType: 'PlatformAdminAccessGrant',
          resourceId: row.id,
          correlationId,
        });
        return { id: row.id, revoked: true };
      });
      if (revoked) return revoked;
    }

    throw new DomainException({
      status: HttpStatus.NOT_FOUND,
      code: 'RESOURCE_NOT_FOUND',
      message: 'Grant akses break-glass tidak ditemukan.',
    });
  }

  async getOrganizationDiagnosticsFromQuery(
    auth: AuthContext,
    organizationId: string,
    includeClinicalRaw: string | undefined,
    correlationId?: string,
  ): Promise<OrganizationDiagnosticsView> {
    const includeClinical = includeClinicalRaw === 'true' || includeClinicalRaw === '1';
    return this.getOrganizationDiagnostics(auth, organizationId, includeClinical, correlationId);
  }

  async getOrganizationDiagnostics(
    auth: AuthContext,
    organizationId: string,
    includeClinical: boolean,
    correlationId?: string,
  ): Promise<OrganizationDiagnosticsView> {
    const orgRes = await this.prisma.queryGlobal<GetOrganizationDiagnosticsQueryRow6>(
      FIND_ORG_DIAGNOSTICS_PROFILE_SQL,
      [organizationId],
    );
    const org = orgRes.rows[0];
    if (!org) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Organisasi tidak ditemukan.',
      });
    }

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const grantRes = await client.query<GetOrganizationDiagnosticsQueryRow>(
        FIND_ACTIVE_PLATFORM_GRANT_SQL,
        [auth.userId, organizationId],
      );
      const grant = grantRes.rows[0];
      if (!grant) {
        await this.audit.recordBestEffort({
          organizationId,
          actorUserId: auth.userId,
          actorType: 'PLATFORM_ADMIN',
          action: 'PLATFORM_DIAGNOSTICS_DENIED',
          resourceType: 'Organization',
          resourceId: organizationId,
          outcome: 'DENIED',
          reason: 'PLATFORM_GRANT_REQUIRED',
          correlationId,
        });
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'PLATFORM_GRANT_REQUIRED',
          message:
            'Akses diagnostik tenant membutuhkan PlatformAdminAccessGrant aktif berbatas waktu.',
        });
      }

      if (includeClinical && grant.scope === 'METADATA_ONLY') {
        await this.audit.recordBestEffort({
          organizationId,
          actorUserId: auth.userId,
          actorType: 'PLATFORM_ADMIN',
          action: 'PLATFORM_CLINICAL_REDACTED',
          resourceType: 'Organization',
          resourceId: organizationId,
          outcome: 'DENIED',
          reason: 'CLINICAL_CONTENT_REDACTED',
          correlationId,
        });
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'CLINICAL_CONTENT_REDACTED',
          message:
            'Grant aktif hanya mengizinkan METADATA_ONLY. Konten klinis/SOAP disunting dan diblokir (ADR-0011).',
        });
      }

      const [branchesCnt, memCnt, filesCnt, outboxCnt, subRes, auditRes] = await Promise.all([
        client.query<GetOrganizationDiagnosticsQueryRow2>(COUNT_ORG_ACTIVE_BRANCHES_SQL, [
          organizationId,
        ]),
        client.query<GetOrganizationDiagnosticsQueryRow2>(COUNT_ORG_ACTIVE_MEMBERSHIPS_SQL, [
          organizationId,
        ]),
        client.query<GetOrganizationDiagnosticsQueryRow2>(COUNT_ORG_READY_FILES_SQL, [
          organizationId,
        ]),
        client.query<GetOrganizationDiagnosticsQueryRow3>(COUNT_ORG_OUTBOX_STATUS_SQL, [
          organizationId,
        ]),
        client.query<GetOrganizationDiagnosticsQueryRow4>(FIND_ORG_LATEST_SUBSCRIPTION_SQL, [
          organizationId,
        ]),
        client.query<GetOrganizationDiagnosticsQueryRow5>(LIST_ORG_RECENT_AUDITS_SQL, [
          organizationId,
        ]),
      ]);

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'PLATFORM_DIAGNOSTICS_READ',
        resourceType: 'Organization',
        resourceId: organizationId,
        correlationId,
        metadata: { grant_id: grant.id, scope: grant.scope },
      });

      return {
        grant_id: grant.id,
        grant_scope: grant.scope,
        organization: { ...org, created_at: org.created_at.toISOString() },
        counts: {
          active_branches: Number(branchesCnt.rows[0]?.count ?? 0),
          active_memberships: Number(memCnt.rows[0]?.count ?? 0),
          ready_files: Number(filesCnt.rows[0]?.count ?? 0),
          pending_outbox_events: Number(outboxCnt.rows[0]?.pending ?? 0),
          failed_outbox_events: Number(outboxCnt.rows[0]?.failed ?? 0),
        },
        subscription: subRes.rows[0] ?? null,
        recent_audit_actions: auditRes.rows.map((a) => ({
          ...a,
          created_at: a.created_at.toISOString(),
        })),
      };
    });
  }

  async runWorkerMaintenanceCycle(
    auth: AuthContext,
    bypassQuietHoursRaw?: string,
    correlationId?: string,
  ): Promise<MaintenanceCycleSummary> {
    const bypassQuietHours = bypassQuietHoursRaw === 'true' || bypassQuietHoursRaw === '1';
    const result = await this.queueWorkers.runMaintenanceCycle({ bypassQuietHours });

    await this.audit.recordBestEffort({
      actorUserId: auth.userId,
      action: 'PLATFORM_WORKERS_MAINTENANCE_CYCLE',
      resourceType: 'QueueWorkers',
      resourceId: 'maintenance-cycle',
      correlationId,
      metadata: {
        outbox_published: result.outbox.published,
        webhooks_delivered: result.webhooks.delivered,
        whatsapp_sent: result.whatsapp.sent,
        files_orphans_deleted: result.files.orphans_deleted,
      },
    });

    return result;
  }
}
