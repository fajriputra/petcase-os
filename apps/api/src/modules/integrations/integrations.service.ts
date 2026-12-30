import { HttpStatus, Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  queryPaginatedRows,
  wrapOptionalPagination,
  type EnvelopedPayload,
} from '../../common/http/pagination.util';
import {
  decryptAesGcm,
  encryptAesGcm,
  generateOpaqueToken,
} from '../../common/security/crypto.util';
import { formatDateOnly, toIso, toIsoOrNull } from '../../common/utils/format.util';
import { getPgErrorInfo, isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  assertNonEmptyCredentialConfig,
  assertPrivacySafeTemplate,
  assertTrimmedMinLength,
  isReachableWhatsappPhone,
  normalizeAndValidateWhatsappPhone,
  normalizeReengagementSegment,
} from './integrations.helpers';
import type {
  CreateIntegrationCredentialDto,
  CreateNotificationTemplateDto,
  CreateWebhookEndpointDto,
  CreateWhatsappChannelDto,
  SendReengagementCampaignDto,
  TestWhatsappSendDto,
  UpdateIntegrationCredentialDto,
  UpdateNotificationTemplateDto,
  UpdateWebhookEndpointDto,
  UpdateWhatsappChannelDto,
  UpsertReengagementAutoScheduleDto,
  UpsertWhatsappAntiBlockDto,
} from './integrations.dto';
import type {
  ActiveStatusRow,
  DeleteCredentialQueryRow,
  ExternalRefMetadataRow,
  IntegrationCredentialView,
  ListCredentialsQueryRow,
  ListNotificationTemplatesQueryRow,
  ListReengagementCampaignsQueryRow,
  ListWebhookDeliveriesQueryRow,
  ListWebhookEndpointsQueryRow,
  ListWhatsappChannelsQueryRow,
  ListWhatsappDeliveriesQueryRow,
  NotificationTemplateView,
  QueryReengagementCandidatesInTxQueryRow,
  ReengagementAutoScheduleView,
  ReengagementCampaignView,
  ReengagementCandidateView,
  ReengagementSendResultView,
  TemplateOwnerRow,
  TenantWhatsappChannelView,
  TestWhatsappChannelQueryRow,
  UpdateNotificationTemplateQueryRow,
  UsageCheckRow,
  WebhookDeliveryView,
  WebhookEndpointForTestRow,
  WebhookEndpointView,
  WebhookTestPingResultView,
  WhatsappAntiBlockConfigView,
  WhatsappChannelLookupRow,
  WhatsappDeliveryLogView,
  WhatsappQrPairingView,
} from './integrations.types';
import {
  assertSafeWebhookUrl,
  assertSafeWebhookUrlWithDns,
  safeFetchWithPinnedDns,
} from './ssrf-guard.util';
import {
  CHECK_ACTIVE_WHATSAPP_CHANNEL_FOR_REENGAGEMENT_SQL,
  CHECK_CREDENTIAL_WHATSAPP_USAGE_SQL,
  CHECK_DUP_ACTIVE_WEBHOOK_URL_SQL,
  CHECK_DUP_NOTIFICATION_TEMPLATE_SQL,
  CHECK_DUP_WHATSAPP_SENDER_SQL,
  CHECK_NOTIFICATION_TEMPLATE_USAGE_SQL,
  CHECK_WEBHOOK_DELIVERY_USAGE_SQL,
  CREATE_CREDENTIAL_INSERT_INTEGRATION_CREDENTIALS_SQL,
  CREATE_NOTIFICATION_TEMPLATE_INSERT_NOTIFICATION_TEMPLATES_SQL,
  CREATE_WEBHOOK_ENDPOINT_INSERT_WEBHOOK_ENDPOINTS_SQL,
  CREATE_WHATSAPP_CHANNEL_INSERT_TENANT_WHATSAPP_CHANNELS_SQL,
  DELETE_CREDENTIAL_DELETE_INTEGRATION_CREDENTIALS_SQL,
  DELETE_NOTIFICATION_TEMPLATE_SQL,
  DELETE_WEBHOOK_ENDPOINT_SQL,
  DELETE_WHATSAPP_ANTI_BLOCK_REF_SQL,
  DELETE_WHATSAPP_CHANNEL_SQL,
  FIND_INTEGRATION_EXT_REF_SQL,
  FIND_WHATSAPP_CHANNEL_BY_ID_SQL,
  GET_NOTIFICATION_TEMPLATE_BY_ID_SQL,
  GET_WEBHOOK_ENDPOINT_BY_ID_SQL,
  GET_WEBHOOK_ENDPOINT_FOR_TEST_SQL,
  INSERT_REENGAGEMENT_CAMPAIGN_SQL,
  INSERT_REENGAGEMENT_WA_DELIVERY_SQL,
  INSERT_WEBHOOK_TEST_DELIVERY_SQL,
  LIST_REENGAGEMENT_CAMPAIGNS_SQL,
  LIST_WEBHOOK_DELIVERIES_SELECT_WEBHOOK_DELIVERIES_SQL,
  LIST_WEBHOOK_DELIVERIES_SELECT_WEBHOOK_ENDPOINTS_SQL,
  MARK_WHATSAPP_CHANNEL_CONNECTED_SQL,
  ROTATE_WEBHOOK_ENDPOINT_SECRET_SQL,
  SEND_REENGAGEMENT_CAMPAIGN_SELECT_BRANCHES_SQL,
  TEST_WHATSAPP_CHANNEL_INSERT_NOTIFICATION_DELIVERIES_SQL,
  TEST_WHATSAPP_CHANNEL_SELECT_TENANT_WHATSAPP_CHANNELS_SQL,
  UPDATE_CREDENTIAL_UPDATE_INTEGRATION_CREDENTIALS_SQL,
  UPDATE_NOTIFICATION_TEMPLATE_SELECT_NOTIFICATION_TEMPLATES_SQL,
  UPDATE_NOTIFICATION_TEMPLATE_UPDATE_NOTIFICATION_TEMPLATES_SQL,
  UPDATE_WEBHOOK_ENDPOINT_UPDATE_WEBHOOK_ENDPOINTS_SQL,
  UPDATE_WHATSAPP_CHANNEL_UPDATE_TENANT_WHATSAPP_CHANNELS_SQL,
  UPSERT_INTEGRATION_EXT_REF_SQL,
  VERIFY_INTEGRATION_BRANCH_SQL,
  VERIFY_INTEGRATION_CREDENTIAL_SQL,
  buildExplicitWhatsappDeliveryBranchClause,
  buildListCredentialsSql,
  buildListNotificationTemplatesSql,
  buildListWebhookEndpointsSql,
  buildListWhatsappChannelsSql,
  buildListWhatsappDeliveriesSql,
  buildSelectReengagementCandidatesSql,
} from './integrations.queries';

const CREDENTIAL_IN_USE_MESSAGE =
  'Kredensial ini masih terhubung dengan kanal WhatsApp. Lepaskan atau hapus kanal WhatsApp terkait terlebih dahulu.';

function isPgForeignKeyViolation(err: unknown): boolean {
  return getPgErrorInfo(err).code === '23503';
}

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
  ) {}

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

  private resolveRequiredExplicitBranchId(
    auth: AuthContext,
    requestedBranchId?: string | null,
  ): string | null {
    const resolvedBranchId = requestedBranchId ?? auth.activeBranchId ?? null;
    if (auth.branchScopeMode === 'EXPLICIT') {
      if (!resolvedBranchId || !auth.allowedBranchIds.includes(resolvedBranchId)) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Pilih cabang aktif yang termasuk dalam hak akses cabang Anda.',
        });
      }
      return resolvedBranchId;
    }
    return resolvedBranchId;
  }

  private assertExplicitBranchAccess(auth: AuthContext, channelBranchId: string | null): void {
    if (auth.branchScopeMode !== 'EXPLICIT') {
      return;
    }
    if (!channelBranchId || !auth.allowedBranchIds.includes(channelBranchId)) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message: 'Anda tidak memiliki akses terhadap kanal WhatsApp di luar cakupan cabang Anda.',
      });
    }
  }

  private validateAndNormalizeWebhookEvents(rawEvents: string[]): string[] {
    const allowed = new Set([...this.listWebhookEventCatalog().map((e) => e.code), '*']);
    const normalized: string[] = [];
    const invalid: string[] = [];
    const seen = new Set<string>();

    for (const raw of rawEvents) {
      const code = typeof raw === 'string' ? raw.trim() : '';
      if (!code) {
        invalid.push('(kosong)');
        continue;
      }
      if (!allowed.has(code)) {
        invalid.push(code);
        continue;
      }
      if (!seen.has(code)) {
        seen.add(code);
        normalized.push(code);
      }
    }

    if (invalid.length > 0 || normalized.length === 0) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message:
          invalid.length > 0
            ? `Event webhook tidak valid: ${invalid.join(', ')}. Pilih event dari katalog resmi atau '*'.`
            : 'Minimal 1 event webhook yang valid harus dipilih.',
      });
    }

    return normalized;
  }

  private shouldSimulateWebhookTarget(rawUrl: string, isTestEnv: boolean): boolean {
    try {
      const host = new URL(rawUrl).hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host.endsWith('.example') ||
        host.endsWith('.test') ||
        host.endsWith('.invalid') ||
        host === 'example.com' ||
        host.endsWith('.example.com') ||
        host === 'example.org' ||
        host.endsWith('.example.org')
      ) {
        return true;
      }
      return isTestEnv;
    } catch {
      return isTestEnv;
    }
  }

  // ===========================================================================
  // ENCRYPTED INTEGRATION CREDENTIALS (AES-256-GCM — NEVER RETURNS PLAINTEXT)
  // ===========================================================================

  async listCredentials(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<IntegrationCredentialView[] | EnvelopedPayload<IntegrationCredentialView[]>> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['organization_id = $1'];
      const params: unknown[] = [orgId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(`(provider ILIKE $${idx} OR label ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<ListCredentialsQueryRow>(
        client,
        buildListCredentialsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      const items = rows.map((r) => ({
        ...r,
        has_encrypted_secret: true,
        rotated_at: toIsoOrNull(r.rotated_at),
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createCredential(
    auth: AuthContext,
    dto: CreateIntegrationCredentialDto,
    correlationId: string,
  ): Promise<IntegrationCredentialView> {
    const orgId = this.requireOrg(auth);
    const label = assertTrimmedMinLength(dto.label, 'Label kredensial', 2);
    assertNonEmptyCredentialConfig(dto.config);

    const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    const encrypted = encryptAesGcm(JSON.stringify(dto.config), masterKey);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const ins = await client.query<ListCredentialsQueryRow>(
          CREATE_CREDENTIAL_INSERT_INTEGRATION_CREDENTIALS_SQL,
          [orgId, dto.provider, label, encrypted],
        );
        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: 'integration.credential.created',
          resourceType: 'IntegrationCredential',
          resourceId: row.id,
          correlationId,
          metadata: { provider: row.provider, label: row.label },
        });
        return {
          ...row,
          has_encrypted_secret: true,
          rotated_at: toIsoOrNull(row.rotated_at),
          created_at: toIso(row.created_at),
          updated_at: toIso(row.updated_at),
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kredensial ${dto.provider} dengan label "${label}" sudah terdaftar.`,
          });
        }
        throw err;
      }
    });
  }

  async updateCredential(
    auth: AuthContext,
    credentialId: string,
    dto: UpdateIntegrationCredentialDto,
    correlationId: string,
  ): Promise<IntegrationCredentialView> {
    const orgId = this.requireOrg(auth);
    const trimmedLabel =
      dto.label !== undefined ? assertTrimmedMinLength(dto.label, 'Label kredensial', 2) : null;
    if (dto.config !== undefined) {
      assertNonEmptyCredentialConfig(dto.config);
    }

    const encrypted = dto.config
      ? encryptAesGcm(
          JSON.stringify(dto.config),
          this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64'),
        )
      : null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      try {
        const upd = await client.query<ListCredentialsQueryRow>(
          UPDATE_CREDENTIAL_UPDATE_INTEGRATION_CREDENTIALS_SQL,
          [trimmedLabel, encrypted, dto.is_active ?? null, credentialId, orgId],
        );
        const row = upd.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kredensial integrasi tidak ditemukan.',
          });
        }
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: encrypted ? 'integration.credential.rotated' : 'integration.credential.updated',
          resourceType: 'IntegrationCredential',
          resourceId: row.id,
          correlationId,
          metadata: { key_version: row.key_version },
        });
        return {
          ...row,
          has_encrypted_secret: true,
          rotated_at: toIsoOrNull(row.rotated_at),
          created_at: toIso(row.created_at),
          updated_at: toIso(row.updated_at),
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Label kredensial "${trimmedLabel ?? ''}" sudah digunakan oleh penyedia yang sama.`,
          });
        }
        throw err;
      }
    });
  }

  async deleteCredential(
    auth: AuthContext,
    credentialId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const used = await client.query<UsageCheckRow>(CHECK_CREDENTIAL_WHATSAPP_USAGE_SQL, [
        orgId,
        credentialId,
      ]);
      if (used.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: CREDENTIAL_IN_USE_MESSAGE,
        });
      }

      try {
        const del = await client.query<DeleteCredentialQueryRow>(
          DELETE_CREDENTIAL_DELETE_INTEGRATION_CREDENTIALS_SQL,
          [credentialId, orgId],
        );
        if (del.rows.length === 0) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kredensial integrasi tidak ditemukan.',
          });
        }
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: 'integration.credential.deleted',
          resourceType: 'IntegrationCredential',
          resourceId: credentialId,
          correlationId,
        });
        return { deleted: true, id: credentialId };
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: CREDENTIAL_IN_USE_MESSAGE,
          });
        }
        throw err;
      }
    });
  }

  // ===========================================================================
  // PER-TENANT WHATSAPP GATEWAY (module.whatsapp)
  // ===========================================================================

  async listWhatsappChannels(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<TenantWhatsappChannelView[] | EnvelopedPayload<TenantWhatsappChannelView[]>> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['c.organization_id = $1'];
      const params: unknown[] = [orgId];
      if (auth.branchScopeMode === 'EXPLICIT') {
        params.push(auth.allowedBranchIds);
        clauses.push(`c.branch_id = ANY($${params.length}::uuid[])`);
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(c.phone_number_display ILIKE $${idx} OR c.sender_identifier ILIKE $${idx} OR c.adapter_type::text ILIKE $${idx} OR COALESCE(b.name, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ListWhatsappChannelsQueryRow>(
        client,
        buildListWhatsappChannelsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      const items = rows.map((r) => ({
        ...r,
        last_connected_at: toIsoOrNull(r.last_connected_at),
        opt_in_policy_accepted_at: toIsoOrNull(r.opt_in_policy_accepted_at),
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async listWhatsappDeliveries(
    auth: AuthContext,
    query: { status?: string; q?: string; page?: string; page_size?: string } = {},
  ): Promise<WhatsappDeliveryLogView[] | EnvelopedPayload<WhatsappDeliveryLogView[]>> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['nd.organization_id = $1', `nd.channel = 'WHATSAPP'::"NotificationChannel"`];
      const params: unknown[] = [orgId];
      if (auth.branchScopeMode === 'EXPLICIT') {
        params.push(auth.allowedBranchIds);
        clauses.push(buildExplicitWhatsappDeliveryBranchClause(params.length));
      }
      const statusFilter = query.status?.trim().toUpperCase();
      if (statusFilter && ['PENDING', 'SENT', 'DELIVERED', 'FAILED'].includes(statusFilter)) {
        params.push(statusFilter);
        clauses.push(`nd.status::text = $${params.length}`);
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(COALESCE(nd.destination, '') ILIKE $${idx} OR nd.rendered_body ILIKE $${idx} OR COALESCE(c.full_name, '') ILIKE $${idx} OR COALESCE(nd.error_detail, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ListWhatsappDeliveriesQueryRow>(
        client,
        buildListWhatsappDeliveriesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 15, maxPageSize: 100, legacyLimit: 200 },
      );
      const items = rows.map((r) => ({
        ...r,
        sent_at: toIsoOrNull(r.sent_at),
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createWhatsappChannel(
    auth: AuthContext,
    dto: CreateWhatsappChannelDto,
    correlationId: string,
  ): Promise<TenantWhatsappChannelView> {
    const orgId = this.requireOrg(auth);
    const phoneDisplay = normalizeAndValidateWhatsappPhone(
      dto.phone_number_display,
      'Nomor WhatsApp',
    );
    const senderIdentifier = assertTrimmedMinLength(dto.sender_identifier, 'ID pengirim', 3);

    if (dto.accept_opt_in_policy !== true) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message:
          'Anda wajib menyetujui kebijakan opt-in pelanggan & privasi rekam medis (ADR-0013) sebelum mendaftarkan kanal WhatsApp.',
      });
    }

    if (
      dto.branch_id &&
      auth.branchScopeMode === 'EXPLICIT' &&
      !auth.allowedBranchIds.includes(dto.branch_id)
    ) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        message: 'Anda tidak memiliki akses terhadap cabang yang dipilih.',
      });
    }

    const adapterType = dto.adapter_type ?? 'WHATSAPP_CLOUD_OFFICIAL';

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      if (dto.branch_id) {
        const brCheck = await client.query<DeleteCredentialQueryRow>(
          VERIFY_INTEGRATION_BRANCH_SQL,
          [orgId, dto.branch_id],
        );
        if (!brCheck.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Cabang tujuan kanal WhatsApp tidak ditemukan atau tidak aktif.',
          });
        }
      }

      let hasVerifiedCredential = false;
      if (dto.credential_id) {
        const credCheck = await client.query<ActiveStatusRow>(VERIFY_INTEGRATION_CREDENTIAL_SQL, [
          dto.credential_id,
          orgId,
        ]);
        const cred = credCheck.rows[0];
        if (!cred || !cred.is_active) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Kredensial integrasi tidak ditemukan atau nonaktif pada organisasi ini.',
          });
        }
        hasVerifiedCredential = true;
      }

      const dup = await client.query<DeleteCredentialQueryRow>(CHECK_DUP_WHATSAPP_SENDER_SQL, [
        orgId,
        senderIdentifier,
      ]);
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `ID pengirim WhatsApp '${senderIdentifier}' sudah terdaftar pada organisasi ini.`,
        });
      }

      const initialStatus =
        dto.connection_status === 'CONNECTED' &&
        adapterType === 'WHATSAPP_CLOUD_OFFICIAL' &&
        hasVerifiedCredential
          ? 'CONNECTED'
          : 'DISCONNECTED';

      try {
        const ins = await client.query<ListWhatsappChannelsQueryRow>(
          CREATE_WHATSAPP_CHANNEL_INSERT_TENANT_WHATSAPP_CHANNELS_SQL,
          [
            orgId,
            dto.branch_id ?? null,
            adapterType,
            phoneDisplay,
            senderIdentifier,
            dto.credential_id ?? null,
            initialStatus,
            true,
          ],
        );
        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          branchId: dto.branch_id ?? null,
          actorUserId: auth.userId,
          action: 'integration.whatsapp.channel_created',
          resourceType: 'TenantWhatsappChannel',
          resourceId: row.id,
          correlationId,
        });
        return {
          ...row,
          last_connected_at: toIsoOrNull(row.last_connected_at),
          opt_in_policy_accepted_at: toIsoOrNull(row.opt_in_policy_accepted_at),
          created_at: toIso(row.created_at),
          updated_at: toIso(row.updated_at),
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `ID pengirim WhatsApp '${senderIdentifier}' sudah terdaftar pada organisasi ini.`,
          });
        }
        throw err;
      }
    });
  }

  async updateWhatsappChannel(
    auth: AuthContext,
    channelId: string,
    dto: UpdateWhatsappChannelDto,
    correlationId: string,
  ): Promise<TenantWhatsappChannelView> {
    const orgId = this.requireOrg(auth);
    const phoneDisplay =
      dto.phone_number_display !== undefined
        ? normalizeAndValidateWhatsappPhone(dto.phone_number_display, 'Nomor WhatsApp')
        : null;

    if (dto.branch_id !== undefined) {
      this.assertExplicitBranchAccess(auth, dto.branch_id);
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<WhatsappChannelLookupRow>(
        FIND_WHATSAPP_CHANNEL_BY_ID_SQL,
        [orgId, channelId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kanal WhatsApp tidak ditemukan.',
        });
      }
      this.assertExplicitBranchAccess(auth, existing.branch_id);

      if (dto.branch_id) {
        const brCheck = await client.query<DeleteCredentialQueryRow>(
          VERIFY_INTEGRATION_BRANCH_SQL,
          [orgId, dto.branch_id],
        );
        if (!brCheck.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Cabang tujuan kanal WhatsApp tidak ditemukan atau tidak aktif.',
          });
        }
      }

      if (dto.credential_id) {
        const credCheck = await client.query<ActiveStatusRow>(VERIFY_INTEGRATION_CREDENTIAL_SQL, [
          dto.credential_id,
          orgId,
        ]);
        const cred = credCheck.rows[0];
        const isKeepingExistingCredential = existing.credential_id === dto.credential_id;
        if (!cred || (!cred.is_active && !isKeepingExistingCredential)) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Kredensial integrasi tidak ditemukan atau nonaktif pada organisasi ini.',
          });
        }
      }

      const clearBranch = dto.branch_id === null;
      const clearCredential = dto.credential_id === null;

      const upd = await client.query<ListWhatsappChannelsQueryRow>(
        UPDATE_WHATSAPP_CHANNEL_UPDATE_TENANT_WHATSAPP_CHANNELS_SQL,
        [
          phoneDisplay,
          dto.connection_status ?? null,
          dto.is_active ?? null,
          dto.accept_opt_in_policy ?? null,
          clearBranch,
          dto.branch_id ?? null,
          clearCredential,
          dto.credential_id ?? null,
          channelId,
          orgId,
        ],
      );
      const row = upd.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kanal WhatsApp tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.whatsapp.channel_updated',
        resourceType: 'TenantWhatsappChannel',
        resourceId: row.id,
        correlationId,
        metadata: { connection_status: row.connection_status, is_active: row.is_active },
      });
      return {
        ...row,
        last_connected_at: toIsoOrNull(row.last_connected_at),
        opt_in_policy_accepted_at: toIsoOrNull(row.opt_in_policy_accepted_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }

  async deleteWhatsappChannel(
    auth: AuthContext,
    channelId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<WhatsappChannelLookupRow>(
        FIND_WHATSAPP_CHANNEL_BY_ID_SQL,
        [orgId, channelId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kanal WhatsApp tidak ditemukan.',
        });
      }
      this.assertExplicitBranchAccess(auth, existing.branch_id);

      const del = await client.query<DeleteCredentialQueryRow>(DELETE_WHATSAPP_CHANNEL_SQL, [
        channelId,
        orgId,
      ]);
      if (!del.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kanal WhatsApp tidak ditemukan.',
        });
      }
      await client.query(DELETE_WHATSAPP_ANTI_BLOCK_REF_SQL, [orgId, channelId]);
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.whatsapp.channel_deleted',
        resourceType: 'TenantWhatsappChannel',
        resourceId: channelId,
        correlationId,
      });
      return { deleted: true, id: channelId };
    });
  }

  async testWhatsappChannel(
    auth: AuthContext,
    channelId: string,
    dto: TestWhatsappSendDto,
    correlationId: string,
  ): Promise<{ delivery_id: string; status: string; provider_message_id: string }> {
    const orgId = this.requireOrg(auth);
    const recipientDisplay = normalizeAndValidateWhatsappPhone(
      dto.recipient_phone,
      'Nomor tujuan uji kirim',
    );
    const messageBody = assertTrimmedMinLength(dto.message, 'Isi pesan uji', 2);
    assertPrivacySafeTemplate('WHATSAPP', messageBody);

    const isTestEnv = this.config.get('NODE_ENV') === 'test';
    const isProd = this.config.get('NODE_ENV') === 'production';
    const gatewayUrl = this.config.get('WHATSAPP_QR_GATEWAY_URL')?.replace(/\/+$/, '') || null;
    const gatewayApiKey = this.config.get('WHATSAPP_QR_GATEWAY_API_KEY') || null;
    const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    const envMetaToken = process.env['WHATSAPP_CLOUD_ACCESS_TOKEN']?.trim() || null;
    let providerMsgId = `wa_test_${generateOpaqueToken(8)}`;
    let modeLabel: 'LIVE_META_CLOUD' | 'LIVE_EVOLUTION' | 'SANDBOX' = 'SANDBOX';

    const channel = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const chRes = await client.query<TestWhatsappChannelQueryRow>(
        TEST_WHATSAPP_CHANNEL_SELECT_TENANT_WHATSAPP_CHANNELS_SQL,
        [channelId, orgId],
      );
      return chRes.rows[0] ?? null;
    });

    if (!channel) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kanal WhatsApp tidak ditemukan.',
      });
    }
    this.assertExplicitBranchAccess(auth, channel.branch_id);
    if (!channel.is_active || channel.connection_status !== 'CONNECTED') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'WHATSAPP_CHANNEL_DISCONNECTED',
        message: `Kanal WhatsApp berstatus ${channel.connection_status}. Hubungkan kanal terlebih dahulu sebelum mengirim pesan uji.`,
      });
    }

    const rawDigits = recipientDisplay.replace(/[^\d]/g, '');
    const normalizedNumber = rawDigits.startsWith('0') ? `62${rawDigits.slice(1)}` : rawDigits;

    if (!isTestEnv) {
      let metaToken = envMetaToken;
      if (channel.encrypted_config) {
        try {
          const parsedCfg = JSON.parse(
            decryptAesGcm(channel.encrypted_config, masterKey),
          ) as Record<string, unknown>;
          const credToken =
            (typeof parsedCfg.access_token === 'string' && parsedCfg.access_token.trim()) ||
            (typeof parsedCfg.token === 'string' && parsedCfg.token.trim()) ||
            (typeof parsedCfg.api_key === 'string' && parsedCfg.api_key.trim()) ||
            null;
          if (credToken) metaToken = credToken;
        } catch {
          // ignore invalid encrypted config
        }
      }

      if (channel.adapter_type === 'WHATSAPP_CLOUD_OFFICIAL' && metaToken) {
        const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(channel.sender_identifier)}/messages`;
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${metaToken}`,
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: normalizedNumber,
            type: 'text',
            text: { preview_url: false, body: messageBody },
          }),
          signal: AbortSignal.timeout(10_000),
        });
        const rawText = await resp.text().catch(() => '');
        if (!resp.ok) {
          throw new DomainException({
            status: HttpStatus.BAD_GATEWAY,
            code: 'INTERNAL_ERROR',
            message: `Meta WhatsApp Cloud API gagal mengirim pesan uji (HTTP ${resp.status}). Detail: ${rawText.slice(0, 200)}`,
          });
        }
        modeLabel = 'LIVE_META_CLOUD';
        providerMsgId = `wamid_test_${generateOpaqueToken(6)}`;
        try {
          const parsed = JSON.parse(rawText) as { messages?: Array<{ id?: string }> };
          if (parsed.messages?.[0]?.id) providerMsgId = parsed.messages[0].id;
        } catch {
          // fallback
        }
      } else if (channel.adapter_type === 'CUSTOM_WEBHOOK_GATEWAY' && gatewayUrl) {
        const sessionName = `pawsnora_${orgId.slice(0, 8)}_${channelId.slice(0, 8)}`;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (gatewayApiKey) headers['apikey'] = gatewayApiKey;

        const resp = await fetch(
          `${gatewayUrl}/message/sendText/${encodeURIComponent(sessionName)}`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              number: normalizedNumber,
              text: messageBody,
            }),
            signal: AbortSignal.timeout(10_000),
          },
        );
        const rawText = await resp.text().catch(() => '');
        if (!resp.ok) {
          throw new DomainException({
            status: HttpStatus.BAD_GATEWAY,
            code: 'INTERNAL_ERROR',
            message: `Evolution API gagal mengirim pesan uji (HTTP ${resp.status}). Pastikan QR WhatsApp pada kanal ini sudah dipindai & tersambung. Detail: ${rawText.slice(0, 200)}`,
          });
        }
        modeLabel = 'LIVE_EVOLUTION';
        providerMsgId = `evo_live_${generateOpaqueToken(6)}`;
        try {
          const parsed = JSON.parse(rawText) as { key?: { id?: string } };
          if (parsed.key?.id) providerMsgId = parsed.key.id;
        } catch {
          // fallback ke generated id
        }
      } else if (isProd) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            channel.adapter_type === 'WHATSAPP_CLOUD_OFFICIAL'
              ? 'Token akses Meta WhatsApp Cloud API belum dikonfigurasi pada kanal atau server produksi.'
              : 'Gateway WhatsApp (Evolution API) belum dikonfigurasi pada server produksi.',
        });
      }
    }

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const ins = await client.query<DeleteCredentialQueryRow>(
        TEST_WHATSAPP_CHANNEL_INSERT_NOTIFICATION_DELIVERIES_SQL,
        [orgId, recipientDisplay, messageBody, providerMsgId],
      );

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: channel.branch_id,
        actorUserId: auth.userId,
        action: 'integration.whatsapp.test_sent',
        resourceType: 'TenantWhatsappChannel',
        resourceId: channelId,
        correlationId,
        metadata: { delivery_id: ins.rows[0]!.id, mode: modeLabel },
      });

      return {
        delivery_id: ins.rows[0]!.id,
        status: 'SENT',
        provider_message_id: providerMsgId,
      };
    });
  }

  // ===========================================================================
  // NOTIFICATION TEMPLATES (Privacy-Safe)
  // ===========================================================================

  async listNotificationTemplates(
    auth: AuthContext,
    query: { q?: string; channel?: string; page?: string; page_size?: string } = {},
  ): Promise<NotificationTemplateView[] | EnvelopedPayload<NotificationTemplateView[]>> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['(organization_id = $1 OR organization_id IS NULL)'];
      const params: unknown[] = [orgId];
      if (query.channel?.trim() && query.channel.trim().toUpperCase() !== 'ALL') {
        params.push(query.channel.trim().toUpperCase());
        clauses.push(`channel::text = $${params.length}`);
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(code ILIKE $${idx} OR channel::text ILIKE $${idx} OR COALESCE(subject, '') ILIKE $${idx} OR body_template ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ListNotificationTemplatesQueryRow>(
        client,
        buildListNotificationTemplatesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      const items = rows.map((r) => ({
        ...r,
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createNotificationTemplate(
    auth: AuthContext,
    dto: CreateNotificationTemplateDto,
    correlationId: string,
  ): Promise<NotificationTemplateView> {
    const orgId = this.requireOrg(auth);
    const code = assertTrimmedMinLength(dto.code, 'Kode templat', 2).toUpperCase();
    const locale = dto.locale?.trim() || 'id-ID';
    const bodyTemplate = assertTrimmedMinLength(dto.body_template, 'Isi templat pesan', 3);
    assertPrivacySafeTemplate(dto.channel, bodyTemplate);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const dup = await client.query<DeleteCredentialQueryRow>(
        CHECK_DUP_NOTIFICATION_TEMPLATE_SQL,
        [orgId, code, dto.channel, locale],
      );
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Templat '${code}' untuk kanal ${dto.channel} (${locale}) sudah terdaftar.`,
        });
      }

      try {
        const ins = await client.query<ListNotificationTemplatesQueryRow>(
          CREATE_NOTIFICATION_TEMPLATE_INSERT_NOTIFICATION_TEMPLATES_SQL,
          [orgId, code, dto.channel, locale, dto.subject?.trim() || null, bodyTemplate],
        );
        const row = ins.rows[0]!;
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: 'notification.template.created',
          resourceType: 'NotificationTemplate',
          resourceId: row.id,
          correlationId,
        });
        return { ...row, created_at: toIso(row.created_at), updated_at: toIso(row.updated_at) };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Templat '${code}' untuk kanal ${dto.channel} (${locale}) sudah terdaftar.`,
          });
        }
        throw err;
      }
    });
  }

  async updateNotificationTemplate(
    auth: AuthContext,
    templateId: string,
    dto: UpdateNotificationTemplateDto,
    correlationId: string,
  ): Promise<NotificationTemplateView> {
    const orgId = this.requireOrg(auth);
    const trimmedBody =
      dto.body_template !== undefined
        ? assertTrimmedMinLength(dto.body_template, 'Isi templat pesan', 3)
        : null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<UpdateNotificationTemplateQueryRow>(
        UPDATE_NOTIFICATION_TEMPLATE_SELECT_NOTIFICATION_TEMPLATES_SQL,
        [templateId, orgId],
      );
      const cur = existing.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Templat notifikasi organisasi tidak ditemukan.',
        });
      }
      if (trimmedBody) {
        assertPrivacySafeTemplate(cur.channel, trimmedBody);
      }

      const clearSubject = dto.subject === null;
      const upd = await client.query<ListNotificationTemplatesQueryRow>(
        UPDATE_NOTIFICATION_TEMPLATE_UPDATE_NOTIFICATION_TEMPLATES_SQL,
        [
          clearSubject,
          dto.subject ? dto.subject.trim() : null,
          trimmedBody,
          dto.is_active ?? null,
          templateId,
          orgId,
        ],
      );
      const row = upd.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'notification.template.updated',
        resourceType: 'NotificationTemplate',
        resourceId: row.id,
        correlationId,
      });
      return { ...row, created_at: toIso(row.created_at), updated_at: toIso(row.updated_at) };
    });
  }

  async deleteNotificationTemplate(
    auth: AuthContext,
    templateId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<TemplateOwnerRow>(
        GET_NOTIFICATION_TEMPLATE_BY_ID_SQL,
        [templateId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Templat notifikasi tidak ditemukan.',
        });
      }
      if (existing.organization_id === null) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Templat standar global tidak dapat dihapus.',
        });
      }
      if (existing.organization_id !== orgId) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Templat notifikasi tidak ditemukan.',
        });
      }

      const used = await client.query<UsageCheckRow>(CHECK_NOTIFICATION_TEMPLATE_USAGE_SQL, [
        templateId,
        orgId,
      ]);
      if (used.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Templat notifikasi ini sudah tercatat pada riwayat pengiriman pesan dan tidak dapat dihapus. Nonaktifkan saja agar log historis tetap terjaga.',
        });
      }

      try {
        const del = await client.query<DeleteCredentialQueryRow>(DELETE_NOTIFICATION_TEMPLATE_SQL, [
          templateId,
          orgId,
        ]);
        if (!del.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Templat notifikasi tidak ditemukan.',
          });
        }
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: 'notification.template.deleted',
          resourceType: 'NotificationTemplate',
          resourceId: templateId,
          correlationId,
        });
        return { deleted: true, id: templateId };
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Templat notifikasi ini masih dirujuk oleh log pengiriman pesan dan tidak dapat dihapus.',
          });
        }
        throw err;
      }
    });
  }

  // ===========================================================================
  // OUTBOUND WEBHOOKS + STRICT SSRF GUARD (module.webhooks — ADR-0013)
  // ===========================================================================

  async listWebhookEndpoints(
    auth: AuthContext,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<WebhookEndpointView[] | EnvelopedPayload<WebhookEndpointView[]>> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const clauses = ['organization_id = $1'];
      const params: unknown[] = [orgId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(`url ILIKE $${idx}`);
      }

      const { rows, meta } = await queryPaginatedRows<ListWebhookEndpointsQueryRow>(
        client,
        buildListWebhookEndpointsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      const items = rows.map((r) => ({
        ...r,
        disabled_at: toIsoOrNull(r.disabled_at),
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createWebhookEndpoint(
    auth: AuthContext,
    dto: CreateWebhookEndpointDto,
    correlationId: string,
  ): Promise<WebhookEndpointView> {
    const orgId = this.requireOrg(auth);
    const validEvents = this.validateAndNormalizeWebhookEvents(dto.subscribed_events);
    const safeUrl = await assertSafeWebhookUrlWithDns(dto.url);
    const rawSigningSecret = `whsec_${generateOpaqueToken(24)}`;
    const encryptedKey = encryptAesGcm(
      rawSigningSecret,
      this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64'),
    );

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const dup = await client.query<DeleteCredentialQueryRow>(CHECK_DUP_ACTIVE_WEBHOOK_URL_SQL, [
        orgId,
        safeUrl,
        null,
      ]);
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Endpoint webhook aktif dengan URL '${safeUrl}' sudah terdaftar.`,
        });
      }

      const ins = await client.query<ListWebhookEndpointsQueryRow>(
        CREATE_WEBHOOK_ENDPOINT_INSERT_WEBHOOK_ENDPOINTS_SQL,
        [orgId, safeUrl, validEvents, encryptedKey],
      );
      const row = ins.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.webhook.created',
        resourceType: 'WebhookEndpoint',
        resourceId: row.id,
        correlationId,
        metadata: { url: safeUrl, event_count: validEvents.length },
      });

      return {
        ...row,
        signing_secret_once: rawSigningSecret,
        disabled_at: toIsoOrNull(row.disabled_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }

  async updateWebhookEndpoint(
    auth: AuthContext,
    endpointId: string,
    dto: UpdateWebhookEndpointDto,
    correlationId: string,
  ): Promise<WebhookEndpointView> {
    const orgId = this.requireOrg(auth);
    const validEvents =
      dto.subscribed_events !== undefined
        ? this.validateAndNormalizeWebhookEvents(dto.subscribed_events)
        : null;
    const safeUrl = dto.url ? await assertSafeWebhookUrlWithDns(dto.url) : null;

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const curRes = await client.query<ListWebhookEndpointsQueryRow>(
        GET_WEBHOOK_ENDPOINT_BY_ID_SQL,
        [endpointId, orgId],
      );
      const cur = curRes.rows[0];
      if (!cur) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Webhook endpoint tidak ditemukan.',
        });
      }

      const targetUrl = safeUrl ?? cur.url;
      const targetActive = dto.is_active ?? cur.is_active;
      if (targetActive) {
        const dup = await client.query<DeleteCredentialQueryRow>(CHECK_DUP_ACTIVE_WEBHOOK_URL_SQL, [
          orgId,
          targetUrl,
          endpointId,
        ]);
        if (dup.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Endpoint webhook aktif dengan URL '${targetUrl}' sudah terdaftar.`,
          });
        }
      }

      const upd = await client.query<ListWebhookEndpointsQueryRow>(
        UPDATE_WEBHOOK_ENDPOINT_UPDATE_WEBHOOK_ENDPOINTS_SQL,
        [safeUrl, validEvents, dto.is_active ?? null, endpointId, orgId],
      );
      const row = upd.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Webhook endpoint tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.webhook.updated',
        resourceType: 'WebhookEndpoint',
        resourceId: row.id,
        correlationId,
        metadata: {
          is_active: row.is_active,
          consecutive_failures: row.consecutive_failures,
        },
      });
      return {
        ...row,
        disabled_at: toIsoOrNull(row.disabled_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }

  async deleteWebhookEndpoint(
    auth: AuthContext,
    endpointId: string,
    correlationId: string,
  ): Promise<{ deleted: true; id: string }> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existing = await client.query<DeleteCredentialQueryRow>(
        LIST_WEBHOOK_DELIVERIES_SELECT_WEBHOOK_ENDPOINTS_SQL,
        [endpointId, orgId],
      );
      if (!existing.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Webhook endpoint tidak ditemukan.',
        });
      }

      const used = await client.query<UsageCheckRow>(CHECK_WEBHOOK_DELIVERY_USAGE_SQL, [
        orgId,
        endpointId,
      ]);
      if (used.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message:
            'Endpoint webhook ini sudah memiliki riwayat pengiriman dan tidak dapat dihapus. Jeda/nonaktifkan endpoint saja agar log audit tetap terjaga.',
        });
      }

      try {
        const del = await client.query<DeleteCredentialQueryRow>(DELETE_WEBHOOK_ENDPOINT_SQL, [
          endpointId,
          orgId,
        ]);
        if (!del.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Webhook endpoint tidak ditemukan.',
          });
        }
        await this.audit.recordInTx(client, {
          organizationId: orgId,
          actorUserId: auth.userId,
          action: 'integration.webhook.deleted',
          resourceType: 'WebhookEndpoint',
          resourceId: endpointId,
          correlationId,
        });
        return { deleted: true, id: endpointId };
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message:
              'Endpoint webhook ini masih memiliki riwayat pengiriman. Nonaktifkan endpoint saja.',
          });
        }
        throw err;
      }
    });
  }

  async rotateWebhookEndpointSecret(
    auth: AuthContext,
    endpointId: string,
    correlationId: string,
  ): Promise<WebhookEndpointView> {
    const orgId = this.requireOrg(auth);
    const rawSigningSecret = `whsec_${generateOpaqueToken(24)}`;
    const encryptedKey = encryptAesGcm(
      rawSigningSecret,
      this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64'),
    );

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const upd = await client.query<ListWebhookEndpointsQueryRow>(
        ROTATE_WEBHOOK_ENDPOINT_SECRET_SQL,
        [endpointId, orgId, encryptedKey],
      );
      const row = upd.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Webhook endpoint tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.webhook.secret_rotated',
        resourceType: 'WebhookEndpoint',
        resourceId: endpointId,
        correlationId,
      });
      return {
        ...row,
        signing_secret_once: rawSigningSecret,
        disabled_at: toIsoOrNull(row.disabled_at),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }

  async testWebhookEndpoint(
    auth: AuthContext,
    endpointId: string,
    correlationId: string,
  ): Promise<WebhookTestPingResultView> {
    const orgId = this.requireOrg(auth);
    const masterKey = this.config.get('CREDENTIAL_ENCRYPTION_KEY_BASE64');
    const isTestEnv = this.config.get('NODE_ENV') === 'test';

    const endpoint = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<WebhookEndpointForTestRow>(GET_WEBHOOK_ENDPOINT_FOR_TEST_SQL, [
        endpointId,
        orgId,
      ]);
      return res.rows[0] ?? null;
    });

    if (!endpoint) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Webhook endpoint tidak ditemukan.',
      });
    }

    const safeUrl = assertSafeWebhookUrl(endpoint.url);
    let signingSecret = endpoint.encrypted_signing_key;
    try {
      signingSecret = decryptAesGcm(endpoint.encrypted_signing_key, masterKey);
    } catch {
      // fallback
    }

    const deliveryId = crypto.randomUUID();
    const timestamp = Math.floor(Date.now() / 1000);
    const bodyStr = JSON.stringify({
      delivery_id: deliveryId,
      event_id: null,
      event_type: 'webhook.test',
      organization_id: orgId,
      occurred_at: new Date().toISOString(),
      data: {
        ping: true,
        source: 'pawsnora_settings_test',
      },
    });
    const signature = crypto
      .createHmac('sha256', signingSecret)
      .update(`${timestamp}.${bodyStr}`)
      .digest('hex');

    let ok = false;
    let httpStatusCode: number | null = null;
    let responseExcerpt = '';
    let durationMs = 1;

    if (this.shouldSimulateWebhookTarget(safeUrl, isTestEnv)) {
      await assertSafeWebhookUrlWithDns(safeUrl);
      ok = true;
      httpStatusCode = 200;
      responseExcerpt = 'SIMULATED_SANDBOX_PING_OK';
      durationMs = 1;
    } else {
      const startedAt = Date.now();
      try {
        const resp = await safeFetchWithPinnedDns(safeUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PetCare-OS-Webhook/1.0',
            'X-PetCare-Event': 'webhook.test',
            'X-PetCare-Delivery-Id': deliveryId,
            'X-PetCare-Signature': `t=${timestamp},v1=${signature}`,
          },
          body: bodyStr,
          timeoutMs: 5_000,
        });
        httpStatusCode = resp.status;
        responseExcerpt =
          `HTTP ${resp.status} ${(resp.statusText || (resp.ok ? 'OK' : 'ERROR')).slice(0, 60)}`.trim();
        ok = resp.ok;
      } catch (err) {
        if (err instanceof DomainException) {
          throw err;
        }
        const msg = err instanceof Error ? err.message : String(err);
        responseExcerpt = `PING_ERROR: ${msg.slice(0, 160)}`;
        ok = false;
      }
      durationMs = Math.max(1, Date.now() - startedAt);
    }

    const deliveryStatus: 'DELIVERED' | 'FAILED' = ok ? 'DELIVERED' : 'FAILED';

    await this.prisma.withTenantTransaction(orgId, async (client) => {
      await client.query(INSERT_WEBHOOK_TEST_DELIVERY_SQL, [
        deliveryId,
        orgId,
        endpointId,
        deliveryStatus,
        httpStatusCode,
        responseExcerpt,
        durationMs,
      ]);
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.webhook.tested',
        resourceType: 'WebhookEndpoint',
        resourceId: endpointId,
        correlationId,
        metadata: {
          delivery_id: deliveryId,
          ok,
          http_status_code: httpStatusCode,
          duration_ms: durationMs,
        },
      });
    });

    return {
      delivery_id: deliveryId,
      event_type: 'webhook.test',
      ok,
      status: deliveryStatus,
      http_status_code: httpStatusCode,
      duration_ms: durationMs,
      response_excerpt: responseExcerpt,
    };
  }

  async listWebhookDeliveries(
    auth: AuthContext,
    endpointId: string,
    query: { page?: string; page_size?: string } = {},
  ): Promise<WebhookDeliveryView[] | EnvelopedPayload<WebhookDeliveryView[]>> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const check = await client.query<DeleteCredentialQueryRow>(
        LIST_WEBHOOK_DELIVERIES_SELECT_WEBHOOK_ENDPOINTS_SQL,
        [endpointId, orgId],
      );
      if (check.rows.length === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Webhook endpoint tidak ditemukan.',
        });
      }

      const { rows, meta } = await queryPaginatedRows<ListWebhookDeliveriesQueryRow>(
        client,
        LIST_WEBHOOK_DELIVERIES_SELECT_WEBHOOK_DELIVERIES_SQL,
        [orgId, endpointId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );
      return wrapOptionalPagination(
        rows.map((r) => ({ ...r, attempted_at: toIso(r.attempted_at) })),
        meta,
      );
    });
  }

  // ===========================================================================
  // AUTOMATED WA RE-ENGAGEMENT CAMPAIGNS
  // ===========================================================================

  async listReengagementCandidates(
    auth: AuthContext,
    inactiveDaysRaw?: string,
    segmentType?: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<
    | { inactive_days: number; segment_type: string; items: ReengagementCandidateView[] }
    | EnvelopedPayload<{
        inactive_days: number;
        segment_type: string;
        items: ReengagementCandidateView[];
      }>
  > {
    const orgId = this.requireOrg(auth);
    const parsedDays = inactiveDaysRaw !== undefined ? Number(inactiveDaysRaw) : 30;
    const inactiveDays =
      Number.isFinite(parsedDays) && parsedDays >= 7
        ? Math.min(Math.trunc(parsedDays), 3650)
        : 30;
    const canonicalSegment = normalizeReengagementSegment(segmentType, 'ALL');
    const branchId = this.resolveRequiredExplicitBranchId(auth);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const outerClauses: string[] = [];
      if (canonicalSegment === 'INACTIVE') {
        outerClauses.push('is_inactive = true');
      } else if (canonicalSegment === 'VACCINE_DUE') {
        outerClauses.push('has_vaccine_due = true');
      } else {
        outerClauses.push('(is_inactive = true OR has_vaccine_due = true)');
      }

      const params: unknown[] = [orgId, inactiveDays, branchId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        outerClauses.push(
          `(full_name ILIKE $${idx} OR customer_code ILIKE $${idx} OR COALESCE(phone, '') ILIKE $${idx} OR COALESCE(email, '') ILIKE $${idx} OR COALESCE(upcoming_vaccine_pet_name, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<QueryReengagementCandidatesInTxQueryRow>(
        client,
        buildSelectReengagementCandidatesSql(outerClauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 250 },
      );

      const items = rows.map((r) => this.mapReengagementCandidate(r));
      return wrapOptionalPagination(
        { inactive_days: inactiveDays, segment_type: canonicalSegment, items },
        meta,
      );
    });
  }

  async listReengagementCampaigns(
    auth: AuthContext,
    query: { page?: string; page_size?: string } = {},
  ): Promise<
    { items: ReengagementCampaignView[] } | EnvelopedPayload<{ items: ReengagementCampaignView[] }>
  > {
    const orgId = this.requireOrg(auth);
    const branchId = this.resolveRequiredExplicitBranchId(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const { rows, meta } = await queryPaginatedRows<ListReengagementCampaignsQueryRow>(
        client,
        LIST_REENGAGEMENT_CAMPAIGNS_SQL,
        [orgId, branchId],
        query.page,
        query.page_size,
        { defaultPageSize: 10, maxPageSize: 100, legacyLimit: 100 },
      );

      const items = rows.map((r) => ({
        ...r,
        executed_at: toIso(r.executed_at),
      }));
      return wrapOptionalPagination({ items }, meta);
    });
  }

  async sendReengagementCampaign(
    auth: AuthContext,
    dto: SendReengagementCampaignDto,
    correlationId: string,
  ): Promise<ReengagementSendResultView> {
    const orgId = this.requireOrg(auth);
    const templateBody = assertTrimmedMinLength(dto.message_template, 'Templat pesan kampanye', 5);
    assertPrivacySafeTemplate('WHATSAPP', templateBody);

    const inactiveDays = dto.inactive_days_threshold ?? 30;
    if (inactiveDays < 7) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Ambang hari tidak aktif (inactive_days_threshold) minimal 7 hari.',
      });
    }
    const segment = normalizeReengagementSegment(dto.segment_type, 'INACTIVE');
    let branchId = this.resolveRequiredExplicitBranchId(auth, dto.branch_id);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      if (branchId) {
        const brCheck = await client.query<DeleteCredentialQueryRow>(
          VERIFY_INTEGRATION_BRANCH_SQL,
          [orgId, branchId],
        );
        if (!brCheck.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Cabang tujuan kampanye tidak ditemukan atau tidak aktif.',
          });
        }
      }
      if (!branchId && auth.branchScopeMode !== 'EXPLICIT') {
        const bRes = await client.query<DeleteCredentialQueryRow>(
          SEND_REENGAGEMENT_CAMPAIGN_SELECT_BRANCHES_SQL,
          [orgId],
        );
        branchId = bRes.rows[0]?.id ?? null;
      }
      if (!branchId) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Organisasi belum memiliki cabang aktif untuk menjalankan kampanye.',
        });
      }

      const activeChannel = await client.query<{ id: string; connection_status: string }>(
        CHECK_ACTIVE_WHATSAPP_CHANNEL_FOR_REENGAGEMENT_SQL,
        [orgId, branchId],
      );
      if (!activeChannel.rows[0]) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'WHATSAPP_CHANNEL_DISCONNECTED',
          message:
            'Belum ada kanal WhatsApp aktif untuk organisasi atau cabang ini. Hubungkan nomor WhatsApp terlebih dahulu di menu WhatsApp Bisnis.',
        });
      }

      const candidates = await this.queryReengagementCandidatesInTx(
        client,
        orgId,
        inactiveDays,
        segment,
        branchId,
      );
      const reachable = candidates.filter((c) => c.has_valid_phone);

      if (reachable.length === 0) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Tidak ada pelanggan sasaran dengan nomor WhatsApp valid pada segmen dan ambang hari ini.',
        });
      }

      const campRes = await client.query<ListReengagementCampaignsQueryRow>(
        INSERT_REENGAGEMENT_CAMPAIGN_SQL,
        [
          orgId,
          branchId,
          segment,
          inactiveDays,
          templateBody,
          candidates.length,
          reachable.length,
          auth.userId,
        ],
      );
      const camp = campRes.rows[0]!;

      const queuedIds: string[] = [];
      for (const candidate of reachable) {
        const rendered = templateBody
          .replace(/\{\{\s*customer_name\s*\}\}/gi, candidate.full_name)
          .replace(
            /\{\{\s*pet_name\s*\}\}/gi,
            candidate.upcoming_vaccine_pet_name ?? 'hewan kesayangan Anda',
          )
          .replace(
            /\{\{\s*vaccine_name\s*\}\}/gi,
            candidate.upcoming_vaccine_name ?? 'vaksinasi rutin',
          );

        const delivRes = await client.query<DeleteCredentialQueryRow>(
          INSERT_REENGAGEMENT_WA_DELIVERY_SQL,
          [
            orgId,
            candidate.customer_id,
            candidate.phone!.trim(),
            rendered,
            `reengage:${camp.id}:${candidate.customer_id}`,
          ],
        );
        if (delivRes.rows[0]) {
          queuedIds.push(delivRes.rows[0].id);
        }
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        action: 'integration.reengagement.campaign_sent',
        resourceType: 'REENGAGEMENT_CAMPAIGN',
        resourceId: camp.id,
        outcome: 'SUCCESS',
        correlationId,
        metadata: {
          segment_type: segment,
          inactive_days_threshold: inactiveDays,
          target_count: candidates.length,
          sent_count: queuedIds.length,
        },
      });

      return {
        campaign: {
          ...camp,
          executed_at: toIso(camp.executed_at),
        },
        queued_delivery_ids: queuedIds,
      };
    });
  }

  private mapReengagementCandidate(
    r: QueryReengagementCandidatesInTxQueryRow,
  ): ReengagementCandidateView {
    const reasons: string[] = [];
    if (r.is_inactive) reasons.push('INACTIVE');
    if (r.has_vaccine_due) reasons.push('VACCINE_DUE');
    return {
      customer_id: r.customer_id,
      customer_code: r.customer_code,
      full_name: r.full_name,
      phone: r.phone,
      email: r.email,
      last_appointment_at: toIsoOrNull(r.last_appointment_at),
      last_sale_at: toIsoOrNull(r.last_sale_at),
      last_activity_at: toIsoOrNull(r.last_activity_at),
      is_inactive: r.is_inactive,
      has_vaccine_due: r.has_vaccine_due,
      upcoming_vaccine_pet_name: r.upcoming_vaccine_pet_name,
      upcoming_vaccine_name: r.upcoming_vaccine_name,
      upcoming_vaccine_due_date: formatDateOnly(r.upcoming_vaccine_due_date),
      reasons,
      has_valid_phone: isReachableWhatsappPhone(r.phone),
    };
  }

  private async queryReengagementCandidatesInTx(
    client: import('pg').PoolClient,
    orgId: string,
    inactiveDays: number,
    segmentType: 'INACTIVE' | 'VACCINE_DUE' | 'ALL',
    branchId: string | null,
  ): Promise<ReengagementCandidateView[]> {
    const outerWhere =
      segmentType === 'INACTIVE'
        ? 'is_inactive = true'
        : segmentType === 'VACCINE_DUE'
          ? 'has_vaccine_due = true'
          : '(is_inactive = true OR has_vaccine_due = true)';
    const res = await client.query<QueryReengagementCandidatesInTxQueryRow>(
      buildSelectReengagementCandidatesSql(outerWhere),
      [orgId, inactiveDays, branchId],
    );
    return res.rows.map((r) => this.mapReengagementCandidate(r));
  }

  // ===========================================================================
  // AUTO-CRON RE-ENGAGEMENT WA HARIAN & WA SCAN QR + PROTEKSI ANTI-BLOKIR
  // ===========================================================================

  async getReengagementAutoSchedule(auth: AuthContext): Promise<ReengagementAutoScheduleView> {
    const orgId = this.requireOrg(auth);
    const scopedBranchId = this.resolveRequiredExplicitBranchId(auth);
    const scopeKey = scopedBranchId ?? orgId;
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<ExternalRefMetadataRow>(FIND_INTEGRATION_EXT_REF_SQL, [
        orgId,
        'REENGAGEMENT_AUTO_SCHEDULE',
        scopeKey,
      ]);
      const meta = res.rows[0]?.metadata ?? {};
      return {
        enabled: Boolean(meta.enabled ?? false),
        inactive_days_threshold: Number(meta.inactive_days_threshold ?? 30),
        run_hour_wib: Number(meta.run_hour_wib ?? 10),
        message_template: String(
          meta.message_template ??
            'Halo Kak {{customer_name}}, sudah lebih dari 30 hari anabul belum berkunjung. Yuk jadwalkan grooming atau cek kesehatan!',
        ),
        last_run_at: meta.last_run_at ? String(meta.last_run_at) : null,
      };
    });
  }

  async upsertReengagementAutoSchedule(
    auth: AuthContext,
    dto: UpsertReengagementAutoScheduleDto,
    correlationId?: string,
  ): Promise<ReengagementAutoScheduleView> {
    const orgId = this.requireOrg(auth);
    const scopedBranchId = this.resolveRequiredExplicitBranchId(auth);
    const scopeKey = scopedBranchId ?? orgId;
    const templateBody = assertTrimmedMinLength(dto.message_template, 'Templat pesan otomatis', 5);
    assertPrivacySafeTemplate('WHATSAPP', templateBody);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<ExternalRefMetadataRow>(FIND_INTEGRATION_EXT_REF_SQL, [
        orgId,
        'REENGAGEMENT_AUTO_SCHEDULE',
        scopeKey,
      ]);
      const existingLastRunAt = existingRes.rows[0]?.metadata?.last_run_at
        ? String(existingRes.rows[0].metadata.last_run_at)
        : null;

      const payload: ReengagementAutoScheduleView = {
        enabled: dto.enabled,
        inactive_days_threshold: dto.inactive_days_threshold ?? 30,
        run_hour_wib: dto.run_hour_wib ?? 10,
        message_template: templateBody,
        last_run_at: existingLastRunAt,
      };

      await client.query(UPSERT_INTEGRATION_EXT_REF_SQL, [
        orgId,
        'REENGAGEMENT_AUTO_SCHEDULE',
        scopeKey,
        scopeKey,
        JSON.stringify(payload),
      ]);
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId: scopedBranchId,
        actorUserId: auth.userId,
        action: 'integrations.reengagement.auto_schedule_updated',
        resourceType: 'ReengagementAutoSchedule',
        resourceId: scopeKey,
        correlationId,
        metadata: { enabled: payload.enabled, inactive_days: payload.inactive_days_threshold },
      });
      return payload;
    });
  }

  async getWhatsappAntiBlockConfig(
    auth: AuthContext,
    channelId: string,
  ): Promise<WhatsappAntiBlockConfigView> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const chRes = await client.query<WhatsappChannelLookupRow>(FIND_WHATSAPP_CHANNEL_BY_ID_SQL, [
        orgId,
        channelId,
      ]);
      const existingChannel = chRes.rows[0];
      if (!existingChannel) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kanal WhatsApp tidak ditemukan.',
        });
      }
      this.assertExplicitBranchAccess(auth, existingChannel.branch_id);
      const res = await client.query<ExternalRefMetadataRow>(FIND_INTEGRATION_EXT_REF_SQL, [
        orgId,
        'WHATSAPP_ANTI_BLOCK_CONFIG',
        channelId,
      ]);
      const meta = res.rows[0]?.metadata ?? {};
      return {
        channel_id: channelId,
        max_messages_per_minute: Number(meta.max_messages_per_minute ?? 15),
        random_delay_min_ms: Number(meta.random_delay_min_ms ?? 2500),
        random_delay_max_ms: Number(meta.random_delay_max_ms ?? 6500),
        daily_cap_per_number: Number(meta.daily_cap_per_number ?? 250),
        quiet_hours_enabled: meta.quiet_hours_enabled !== false,
        quiet_hours_start: Number(meta.quiet_hours_start ?? 21),
        quiet_hours_end: Number(meta.quiet_hours_end ?? 8),
      };
    });
  }

  async upsertWhatsappAntiBlockConfig(
    auth: AuthContext,
    channelId: string,
    dto: UpsertWhatsappAntiBlockDto,
    correlationId?: string,
  ): Promise<WhatsappAntiBlockConfigView> {
    const orgId = this.requireOrg(auth);
    if (dto.random_delay_max_ms < dto.random_delay_min_ms) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Jeda maksimum harus lebih besar atau sama dengan jeda minimum.',
      });
    }
    const payload: WhatsappAntiBlockConfigView = {
      channel_id: channelId,
      max_messages_per_minute: dto.max_messages_per_minute,
      random_delay_min_ms: dto.random_delay_min_ms,
      random_delay_max_ms: dto.random_delay_max_ms,
      daily_cap_per_number: dto.daily_cap_per_number,
      quiet_hours_enabled: dto.quiet_hours_enabled,
      quiet_hours_start: dto.quiet_hours_start,
      quiet_hours_end: dto.quiet_hours_end,
    };
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const chRes = await client.query<WhatsappChannelLookupRow>(FIND_WHATSAPP_CHANNEL_BY_ID_SQL, [
        orgId,
        channelId,
      ]);
      const existingChannel = chRes.rows[0];
      if (!existingChannel) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kanal WhatsApp tidak ditemukan.',
        });
      }
      this.assertExplicitBranchAccess(auth, existingChannel.branch_id);
      await client.query(UPSERT_INTEGRATION_EXT_REF_SQL, [
        orgId,
        'WHATSAPP_ANTI_BLOCK_CONFIG',
        channelId,
        channelId,
        JSON.stringify(payload),
      ]);
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integrations.whatsapp.anti_block_updated',
        resourceType: 'TenantWhatsappChannel',
        resourceId: channelId,
        correlationId,
        metadata: {
          max_per_min: dto.max_messages_per_minute,
          daily_cap: dto.daily_cap_per_number,
        },
      });
      return payload;
    });
  }

  /**
   * Pairing Scan QR WhatsApp kompatibel WAHA / Evolution API (otomatis LIVE bila WHATSAPP_QR_GATEWAY_URL terisi).
   */
  async getWhatsappQrPairing(auth: AuthContext, channelId: string): Promise<WhatsappQrPairingView> {
    const orgId = this.requireOrg(auth);
    const channel = await this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<WhatsappChannelLookupRow>(FIND_WHATSAPP_CHANNEL_BY_ID_SQL, [
        orgId,
        channelId,
      ]);
      return res.rows[0] ?? null;
    });
    if (!channel) {
      throw new DomainException({
        status: HttpStatus.NOT_FOUND,
        code: 'RESOURCE_NOT_FOUND',
        message: 'Kanal WhatsApp tidak ditemukan.',
      });
    }
    this.assertExplicitBranchAccess(auth, channel.branch_id);

    const sessionName = `pawsnora_${orgId.slice(0, 8)}_${channel.id.slice(0, 8)}`;
    const gatewayUrl = this.config.get('WHATSAPP_QR_GATEWAY_URL')?.replace(/\/+$/, '');
    const apiKey = this.config.get('WHATSAPP_QR_GATEWAY_API_KEY');
    const expiresAt = new Date(Date.now() + 90 * 1000).toISOString();
    const liveInstructions = [
      'Buka WhatsApp di HP nomor toko Anda → Perangkat Tertaut (Linked Devices).',
      'Ketuk "Tautkan Perangkat" lalu pindai kode QR di layar ini.',
      'Setelah tersambung, proteksi jeda acak & jam tenang aktif otomatis.',
    ];

    if (gatewayUrl) {
      // 1. Evolution API v2 native (POST /instance/create -> GET /instance/connect/{instance})
      try {
        const evoHeaders: Record<string, string> = {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        };
        if (apiKey) evoHeaders['apikey'] = apiKey;

        const createRes = await fetch(`${gatewayUrl}/instance/create`, {
          method: 'POST',
          headers: evoHeaders,
          body: JSON.stringify({
            instanceName: sessionName,
            integration: 'WHATSAPP-BAILEYS',
            qrcode: true,
          }),
          signal: AbortSignal.timeout(10_000),
        });

        let qrCodeText: string | null = null;
        let qrBase64: string | null = null;

        if (createRes.ok) {
          const created = (await createRes.json()) as {
            qrcode?: { code?: string; base64?: string };
            code?: string;
            base64?: string;
          };
          qrCodeText = created.qrcode?.code ?? created.code ?? null;
          qrBase64 = created.qrcode?.base64 ?? created.base64 ?? null;
        }

        if (!qrCodeText && !qrBase64) {
          const connectRes = await fetch(
            `${gatewayUrl}/instance/connect/${encodeURIComponent(sessionName)}`,
            {
              method: 'GET',
              headers: evoHeaders,
              signal: AbortSignal.timeout(10_000),
            },
          );
          if (connectRes.ok) {
            const connected = (await connectRes.json()) as {
              code?: string;
              base64?: string;
              qrcode?: { code?: string; base64?: string };
            };
            qrCodeText = connected.code ?? connected.qrcode?.code ?? null;
            qrBase64 = connected.base64 ?? connected.qrcode?.base64 ?? null;
          }
        }

        if (qrCodeText || qrBase64) {
          const normalizedQrDataUrl = qrBase64
            ? qrBase64.startsWith('data:image/')
              ? qrBase64
              : `data:image/png;base64,${qrBase64}`
            : null;
          return {
            channel_id: channel.id,
            session_name: sessionName,
            mode: 'LIVE',
            connection_status: channel.connection_status,
            qr_code_text: qrCodeText,
            qr_image_data_url: normalizedQrDataUrl,
            expires_at: expiresAt,
            instructions: liveInstructions,
          };
        }
      } catch {
        // Lanjut ke fallback WAHA / Sandbox bila Evolution API tidak merespons
      }

      // 2. Fallback WAHA compatible (/api/{session}/auth/qr)
      try {
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (apiKey) headers['X-Api-Key'] = apiKey;
        const qrRes = await fetch(
          `${gatewayUrl}/api/${encodeURIComponent(sessionName)}/auth/qr?format=raw`,
          { method: 'GET', headers, signal: AbortSignal.timeout(8_000) },
        );
        if (qrRes.ok) {
          const data = (await qrRes.json()) as { value?: string; qr?: string; base64?: string };
          return {
            channel_id: channel.id,
            session_name: sessionName,
            mode: 'LIVE',
            connection_status: channel.connection_status,
            qr_code_text: data.value ?? data.qr ?? null,
            qr_image_data_url: data.base64 ?? null,
            expires_at: expiresAt,
            instructions: liveInstructions,
          };
        }
      } catch {
        // Fallback aman ke mode SANDBOX bila gateway WAHA/Evolution belum aktif
      }
    }

    const sandboxToken = generateOpaqueToken(18);
    return {
      channel_id: channel.id,
      session_name: sessionName,
      mode: 'SANDBOX',
      connection_status: channel.connection_status,
      qr_code_text: `2@${sandboxToken},pawsnora-wa,${channel.phone_number_display}`,
      qr_image_data_url: null,
      expires_at: expiresAt,
      instructions: [
        'Mode Sandbox aktif (WHATSAPP_QR_GATEWAY_URL belum diisi di .env).',
        'Isi URL server WAHA / Evolution API di .env untuk pairing Scan QR live ke nomor WhatsApp toko Anda.',
        'Anda tetap dapat mensimulasikan koneksi & mengatur batas proteksi anti-blokir di bawah.',
      ],
    };
  }

  async confirmWhatsappQrConnected(
    auth: AuthContext,
    channelId: string,
    correlationId?: string,
  ): Promise<{ channel_id: string; connection_status: 'CONNECTED' }> {
    const orgId = this.requireOrg(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const existingRes = await client.query<WhatsappChannelLookupRow>(
        FIND_WHATSAPP_CHANNEL_BY_ID_SQL,
        [orgId, channelId],
      );
      const existingChannel = existingRes.rows[0];
      if (!existingChannel) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kanal WhatsApp tidak ditemukan.',
        });
      }
      this.assertExplicitBranchAccess(auth, existingChannel.branch_id);

      const upd = await client.query<DeleteCredentialQueryRow>(MARK_WHATSAPP_CHANNEL_CONNECTED_SQL, [
        orgId,
        channelId,
      ]);
      if ((upd.rowCount ?? upd.rows.length) === 0) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kanal WhatsApp tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        actorUserId: auth.userId,
        action: 'integration.whatsapp.qr_connected',
        resourceType: 'TenantWhatsappChannel',
        resourceId: channelId,
        correlationId,
      });
      return { channel_id: channelId, connection_status: 'CONNECTED' };
    });
  }

  listWebhookEventCatalog() {
    return [
      {
        code: 'invoice.issued',
        label: 'Faktur Diterbitkan',
        category: 'Keuangan',
        description: 'Terkirim saat faktur tagihan pelanggan resmi diterbitkan.',
      },
      {
        code: 'payment.settled',
        label: 'Pembayaran Lunas',
        category: 'Keuangan',
        description: 'Terkirim saat pembayaran faktur atau POS berhasil diverifikasi.',
      },
      {
        code: 'sale.completed',
        label: 'Transaksi POS Selesai',
        category: 'Kasir POS',
        description: 'Terkirim setiap transaksi kasir POS berhasil dibukukan.',
      },
      {
        code: 'appointment.created',
        label: 'Janji Temu Dibuat',
        category: 'Jadwal',
        description: 'Terkirim saat jadwal konsultasi atau grooming baru dibuat.',
      },
      {
        code: 'appointment.completed',
        label: 'Janji Temu Selesai',
        category: 'Jadwal',
        description: 'Terkirim saat kunjungan pasien telah diselesaikan.',
      },
      {
        code: 'storefront.order.created',
        label: 'Pesanan Toko Online Baru',
        category: 'Toko Online',
        description: 'Terkirim saat pelanggan membuat pesanan di etalase cabang.',
      },
      {
        code: 'storefront.order.paid',
        label: 'Pesanan Toko Online Dibayar',
        category: 'Toko Online',
        description: 'Terkirim saat pesanan toko online berstatus lunas.',
      },
      {
        code: 'storefront.order.shipped',
        label: 'Pesanan Dikirim Kurir',
        category: 'Toko Online',
        description: 'Terkirim saat resi pengiriman diterbitkan dan paket diserahkan ke kurir.',
      },
      {
        code: 'inventory.stock.low',
        label: 'Peringatan Stok Menipis',
        category: 'Inventaris',
        description: 'Terkirim saat stok produk turun di bawah ambang batas minimum.',
      },
      {
        code: 'encounter.finalized',
        label: 'Rekam Medis SOAP Difinalisasi',
        category: 'Klinis',
        description: 'Terkirim saat kunjungan dokter hewan dikunci final.',
      },
      {
        code: 'subscription.payment.settled',
        label: 'Pembayaran Langganan Lunas',
        category: 'Langganan',
        description: 'Terkirim saat pembayaran langganan organisasi berhasil dilunasi.',
      },
      {
        code: 'boarding.checked_in',
        label: 'Check-In Pet Hotel',
        category: 'Pet Hotel',
        description: 'Terkirim saat anabul resmi check-in ke kamar penitipan.',
      },
      {
        code: 'boarding.checked_out',
        label: 'Check-Out Pet Hotel',
        category: 'Pet Hotel',
        description: 'Terkirim saat anabul selesai menginap dan dijemput pemilik.',
      },
      {
        code: 'subscription.updated',
        label: 'Status Langganan Diperbarui',
        category: 'Langganan',
        description: 'Terkirim saat paket atau status langganan organisasi berubah.',
      },
    ];
  }
}
