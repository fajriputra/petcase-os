import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { envelopedPaginated, parsePaginationQuery } from '../../common/http/pagination.util';
import { requireOrgBranchContext } from '../../common/utils/context.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  BROWSER_DIRECT_MODES,
  buildTestSimulationPayload,
  HARDWARE_CATEGORY_LABELS_ID,
  HARDWARE_CATEGORY_PREFIX,
  HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT,
  HARDWARE_COMPATIBLE_MODES,
  resolveAllowedHardwareCategories,
  sanitizeHardwareConfig,
  type HardwareConnectionMode,
  type HardwareDeviceCategory,
} from './hardware.constants';
import type { PoolClient } from 'pg';
import type {
  BridgeEventLogDto,
  BridgeHeartbeatDto,
  CreateBranchDeviceDto,
  CreateBridgeTokenDto,
  UpdateBranchDeviceDto,
} from './hardware.dto';

interface HardwareDeviceRow {
  id: string;
  organization_id: string;
  branch_id: string;
  code: string;
  name: string;
  category: HardwareDeviceCategory;
  connection_mode: HardwareConnectionMode;
  station_label: string | null;
  vendor_model: string | null;
  config_json: Record<string, unknown>;
  is_default_for_category: boolean;
  is_active: boolean;
  status: string;
  last_heartbeat_at: Date | null;
  last_test_at: Date | null;
  last_test_result: string | null;
  created_at: Date;
  updated_at: Date;
}

const HEARTBEAT_FRESH_MS = 3 * 60 * 1000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeDeviceCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
}

@Injectable()
export class HardwareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private mapDeviceRow(row: HardwareDeviceRow) {
    const isFreshHeartbeat =
      row.last_heartbeat_at !== null &&
      Date.now() - row.last_heartbeat_at.getTime() <= HEARTBEAT_FRESH_MS;
    const isDirectBrowser = BROWSER_DIRECT_MODES.has(row.connection_mode);
    const liveStatus = !row.is_active
      ? 'OFFLINE'
      : isFreshHeartbeat
        ? row.status === 'ERROR'
          ? 'ERROR'
          : 'ONLINE'
        : isDirectBrowser
          ? 'READY'
          : row.last_heartbeat_at
            ? 'OFFLINE'
            : 'CONFIGURED';

    return {
      id: row.id,
      organization_id: row.organization_id,
      branch_id: row.branch_id,
      code: row.code,
      name: row.name,
      category: row.category,
      connection_mode: row.connection_mode,
      station_label: row.station_label,
      vendor_model: row.vendor_model,
      config: row.config_json ?? {},
      is_default_for_category: row.is_default_for_category,
      is_active: row.is_active,
      status: row.status,
      live_status: liveStatus,
      last_heartbeat_at: row.last_heartbeat_at ? row.last_heartbeat_at.toISOString() : null,
      last_test_at: row.last_test_at ? row.last_test_at.toISOString() : null,
      last_test_result: row.last_test_result,
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    };
  }

  private async getEnabledOrgFeatureCodesInTx(
    client: PoolClient,
    orgId: string,
  ): Promise<Set<string>> {
    const res = await client.query<{ feature_code: string }>(
      `SELECT feature_code
       FROM organization_entitlements
       WHERE organization_id = $1::uuid AND is_enabled = true`,
      [orgId],
    );
    return new Set(res.rows.map((r) => r.feature_code));
  }

  private async assertCategoryEntitlementInTx(
    client: PoolClient,
    orgId: string,
    category: HardwareDeviceCategory,
  ): Promise<void> {
    const rule = HARDWARE_CATEGORY_REQUIRED_ENTITLEMENT[category];
    if (!rule.featureCode) return;
    const res = await client.query<{ is_enabled: boolean }>(
      `SELECT is_enabled
       FROM organization_entitlements
       WHERE organization_id = $1::uuid AND feature_code = $2
       LIMIT 1`,
      [orgId, rule.featureCode],
    );
    if (!res.rows[0]?.is_enabled) {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'ENTITLEMENT_REQUIRED',
        message: `Kategori perangkat '${HARDWARE_CATEGORY_LABELS_ID[category]}' tersedia mulai paket ${rule.requiredPlanLabel}. Silakan upgrade paket langganan untuk mengaktifkannya.`,
      });
    }
  }

  async listBranchDevices(
    auth: AuthContext,
    query: { category?: string; active_only?: string } = {},
  ) {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const categoryFilter = query.category?.trim().toUpperCase() || null;
    const activeOnly = query.active_only === 'true' || query.active_only === '1';

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const [devRes, tokenRes, enabledFeatures] = await Promise.all([
        client.query<HardwareDeviceRow>(
          `SELECT id, organization_id, branch_id, code, name, category, connection_mode,
                  station_label, vendor_model, config_json, is_default_for_category, is_active,
                  status, last_heartbeat_at, last_test_at, last_test_result, created_at, updated_at
           FROM branch_hardware_devices
           WHERE organization_id = $1::uuid AND branch_id = $2::uuid
             AND ($3::text IS NULL OR category = $3::text)
             AND ($4::boolean = false OR is_active = true)
           ORDER BY category ASC, is_default_for_category DESC, name ASC`,
          [orgId, branchId, categoryFilter, activeOnly],
        ),
        client.query<{
          id: string;
          label: string;
          token_prefix: string;
          is_active: boolean;
          last_seen_at: Date | null;
          last_bridge_version: string | null;
          last_bridge_host: string | null;
          created_at: Date;
        }>(
          `SELECT id, label, token_prefix, is_active, last_seen_at, last_bridge_version, last_bridge_host, created_at
           FROM branch_bridge_tokens
           WHERE organization_id = $1::uuid AND branch_id = $2::uuid
           ORDER BY created_at DESC`,
          [orgId, branchId],
        ),
        this.getEnabledOrgFeatureCodesInTx(client, orgId),
      ]);

      const devices = devRes.rows.map((r) => this.mapDeviceRow(r));
      const allowedCategories = resolveAllowedHardwareCategories(enabledFeatures);
      const bridgeTokens = tokenRes.rows.map((t) => ({
        ...t,
        online:
          t.is_active &&
          t.last_seen_at !== null &&
          Date.now() - t.last_seen_at.getTime() <= HEARTBEAT_FRESH_MS,
        last_seen_at: t.last_seen_at ? t.last_seen_at.toISOString() : null,
        created_at: t.created_at.toISOString(),
      }));

      return {
        organization_id: orgId,
        branch_id: branchId,
        allowed_categories: allowedCategories,
        summary: {
          total: devices.length,
          online_or_ready: devices.filter(
            (d) => d.live_status === 'ONLINE' || d.live_status === 'READY',
          ).length,
          offline: devices.filter((d) => d.live_status === 'OFFLINE').length,
          active_bridges: bridgeTokens.filter((b) => b.online).length,
        },
        devices,
        bridge_tokens: bridgeTokens,
      };
    });
  }

  async createDevice(auth: AuthContext, dto: CreateBranchDeviceDto, correlationId?: string) {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const allowedModes = HARDWARE_COMPATIBLE_MODES[dto.category];
    if (!allowedModes.includes(dto.connection_mode)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: `Mode koneksi '${dto.connection_mode}' tidak cocok untuk kategori '${dto.category}'.`,
      });
    }
    const config = sanitizeHardwareConfig(dto.config);

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await this.assertCategoryEntitlementInTx(client, orgId, dto.category);
      const prefix = HARDWARE_CATEGORY_PREFIX[dto.category];
      const hasExplicitCode = Boolean(dto.code?.trim());
      let code = dto.code ? sanitizeDeviceCode(dto.code) : '';
      let shortStation = 'DEV';
      let nextSeqNum = 1;
      if (!code) {
        const seqRes = await client.query<{ max_seq: number }>(
          `SELECT COALESCE(
             MAX(
               CASE
                 WHEN code ~ '-[0-9]+$' THEN substring(code FROM '-([0-9]+)$')::int
                 ELSE 0
               END
             ),
             0
           )::int AS max_seq
           FROM branch_hardware_devices
           WHERE organization_id = $1::uuid AND branch_id = $2::uuid AND category = $3`,
          [orgId, branchId, dto.category],
        );
        nextSeqNum = Number(seqRes.rows[0]?.max_seq ?? 0) + 1;
        const seq = String(nextSeqNum).padStart(3, '0');
        shortStation =
          (dto.station_label || dto.name)
            .replace(/[^a-zA-Z0-9]/g, '')
            .toUpperCase()
            .slice(0, 3) || 'DEV';
        code = `${prefix}-${shortStation}-${seq}`;
      }

      if (dto.is_default_for_category) {
        await client.query(
          `UPDATE branch_hardware_devices
           SET is_default_for_category = false
           WHERE organization_id = $1::uuid AND branch_id = $2::uuid AND category = $3`,
          [orgId, branchId, dto.category],
        );
      }

      const insertDevice = (candidateCode: string) =>
        client.query<HardwareDeviceRow>(
          `INSERT INTO branch_hardware_devices (
             id, organization_id, branch_id, code, name, category, connection_mode,
             station_label, vendor_model, config_json, is_default_for_category, is_active,
             status, created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), $1::uuid, $2::uuid, $3, $4, $5, $6,
             $7, $8, $9::jsonb, $10, $11,
             'CONFIGURED', NOW(), NOW()
           )
           RETURNING id, organization_id, branch_id, code, name, category, connection_mode,
                     station_label, vendor_model, config_json, is_default_for_category, is_active,
                     status, last_heartbeat_at, last_test_at, last_test_result, created_at, updated_at`,
          [
            orgId,
            branchId,
            candidateCode,
            dto.name.trim(),
            dto.category,
            dto.connection_mode,
            dto.station_label?.trim() || null,
            dto.vendor_model?.trim() || null,
            JSON.stringify(config),
            Boolean(dto.is_default_for_category),
            dto.is_active ?? true,
          ],
        );

      let created: HardwareDeviceRow;
      await client.query('SAVEPOINT sp_hardware_device_insert');
      try {
        const res = await insertDevice(code);
        await client.query('RELEASE SAVEPOINT sp_hardware_device_insert');
        created = res.rows[0]!;
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT sp_hardware_device_insert');
        if (isPgUniqueViolation(err) && !hasExplicitCode) {
          const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
          const retryCode = `${prefix}-${shortStation}-${String(nextSeqNum).padStart(3, '0')}-${randSuffix}`.slice(
            0,
            28,
          );
          try {
            const retryRes = await insertDevice(retryCode);
            await client.query('RELEASE SAVEPOINT sp_hardware_device_insert');
            created = retryRes.rows[0]!;
          } catch (retryErr) {
            await client.query('ROLLBACK TO SAVEPOINT sp_hardware_device_insert');
            if (isPgUniqueViolation(retryErr)) {
              throw new DomainException({
                status: HttpStatus.CONFLICT,
                code: 'CONFLICT',
                message: `Kode perangkat '${retryCode}' sudah terdaftar pada cabang ini.`,
              });
            }
            throw retryErr;
          }
        } else if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode perangkat '${code}' sudah terdaftar pada cabang ini.`,
          });
        } else {
          throw err;
        }
      }

      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        actorType: 'USER',
        action: 'HARDWARE_DEVICE_CREATED',
        resourceType: 'BranchHardwareDevice',
        resourceId: created.id,
        correlationId,
        metadata: { code: created.code, category: created.category, mode: created.connection_mode },
      });
      return this.mapDeviceRow(created);
    });
  }

  async updateDevice(
    auth: AuthContext,
    deviceId: string,
    dto: UpdateBranchDeviceDto,
    correlationId?: string,
  ) {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const exRes = await client.query<HardwareDeviceRow>(
        `SELECT * FROM branch_hardware_devices
         WHERE id = $1::uuid AND organization_id = $2::uuid AND branch_id = $3::uuid LIMIT 1`,
        [deviceId, orgId, branchId],
      );
      const existing = exRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Perangkat tidak ditemukan pada cabang aktif.',
        });
      }

      if (dto.is_active !== false) {
        await this.assertCategoryEntitlementInTx(client, orgId, existing.category);
      }

      if (dto.connection_mode !== undefined) {
        const allowedModes = HARDWARE_COMPATIBLE_MODES[existing.category];
        if (!allowedModes.includes(dto.connection_mode)) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'VALIDATION_ERROR',
            message: `Mode koneksi '${dto.connection_mode}' tidak cocok untuk kategori '${existing.category}'.`,
          });
        }
      }

      if (dto.is_default_for_category) {
        await client.query(
          `UPDATE branch_hardware_devices
           SET is_default_for_category = false
           WHERE organization_id = $1::uuid AND branch_id = $2::uuid AND category = $3 AND id <> $4::uuid`,
          [orgId, branchId, existing.category, deviceId],
        );
      }

      const nextConfig =
        dto.config !== undefined ? sanitizeHardwareConfig(dto.config) : existing.config_json;

      const res = await client.query<HardwareDeviceRow>(
        `UPDATE branch_hardware_devices
         SET name = COALESCE($2, name),
             connection_mode = COALESCE($3, connection_mode),
             station_label = CASE WHEN $4::boolean THEN $5 ELSE station_label END,
             vendor_model = CASE WHEN $6::boolean THEN $7 ELSE vendor_model END,
             config_json = $8::jsonb,
             is_default_for_category = COALESCE($9, is_default_for_category),
             is_active = COALESCE($10, is_active),
             updated_at = NOW()
         WHERE id = $1::uuid AND organization_id = $11::uuid
         RETURNING id, organization_id, branch_id, code, name, category, connection_mode,
                   station_label, vendor_model, config_json, is_default_for_category, is_active,
                   status, last_heartbeat_at, last_test_at, last_test_result, created_at, updated_at`,
        [
          deviceId,
          dto.name?.trim() ?? null,
          dto.connection_mode ?? null,
          dto.station_label !== undefined,
          dto.station_label?.trim() || null,
          dto.vendor_model !== undefined,
          dto.vendor_model?.trim() || null,
          JSON.stringify(nextConfig),
          dto.is_default_for_category ?? null,
          dto.is_active ?? null,
          orgId,
        ],
      );
      const updated = res.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        actorType: 'USER',
        action: 'HARDWARE_DEVICE_UPDATED',
        resourceType: 'BranchHardwareDevice',
        resourceId: updated.id,
        correlationId,
      });
      return this.mapDeviceRow(updated);
    });
  }

  async deleteDevice(auth: AuthContext, deviceId: string, correlationId?: string) {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<{ id: string }>(
        `DELETE FROM branch_hardware_devices
         WHERE id = $1::uuid AND organization_id = $2::uuid AND branch_id = $3::uuid
         RETURNING id`,
        [deviceId, orgId, branchId],
      );
      if (!res.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Perangkat tidak ditemukan pada cabang aktif.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        actorType: 'USER',
        action: 'HARDWARE_DEVICE_DELETED',
        resourceType: 'BranchHardwareDevice',
        resourceId: deviceId,
        correlationId,
      });
      return { deleted: true, id: deviceId };
    });
  }

  async runDeviceTest(auth: AuthContext, deviceId: string) {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const devRes = await client.query<HardwareDeviceRow>(
        `SELECT * FROM branch_hardware_devices
         WHERE id = $1::uuid AND organization_id = $2::uuid AND branch_id = $3::uuid LIMIT 1`,
        [deviceId, orgId, branchId],
      );
      const dev = devRes.rows[0];
      if (!dev) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Perangkat tidak ditemukan.',
        });
      }

      await this.assertCategoryEntitlementInTx(client, orgId, dev.category);

      const nowStr = new Date().toISOString();
      const simulated = buildTestSimulationPayload({
        category: dev.category,
        name: dev.name,
        code: dev.code,
        config: dev.config_json,
      });
      const { eventType, summary, preview: previewPayload } = simulated;

      await client.query(
        `UPDATE branch_hardware_devices
         SET last_test_at = NOW(), last_test_result = $2, updated_at = NOW()
         WHERE id = $1::uuid AND organization_id = $3::uuid`,
        [dev.id, summary, orgId],
      );

      await client.query(
        `INSERT INTO branch_device_events (id, organization_id, branch_id, device_id, event_type, status, payload_summary, created_by_user_id)
         VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4, 'SUCCESS', $5, $6::uuid)`,
        [orgId, branchId, dev.id, eventType, summary, auth.userId],
      );

      return {
        ok: true,
        device_id: dev.id,
        event_type: eventType,
        summary,
        preview: previewPayload,
        tested_at: nowStr,
      };
    });
  }

  async listDeviceEvents(
    auth: AuthContext,
    deviceId: string,
    query: { page?: string; page_size?: string } = {},
  ) {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 15,
      maxPageSize: 50,
    });
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const cntRes = await client.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total FROM branch_device_events
         WHERE organization_id = $1::uuid AND branch_id = $2::uuid AND device_id = $3::uuid`,
        [orgId, branchId, deviceId],
      );
      const total = Number(cntRes.rows[0]?.total ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / pag.pageSize));
      const safePage = Math.min(pag.page, totalPages);
      const res = await client.query<{
        id: string;
        event_type: string;
        status: string;
        payload_summary: string | null;
        created_at: Date;
      }>(
        `SELECT id, event_type, status, payload_summary, created_at
         FROM branch_device_events
         WHERE organization_id = $1::uuid AND branch_id = $2::uuid AND device_id = $3::uuid
         ORDER BY created_at DESC
         LIMIT $4 OFFSET $5`,
        [orgId, branchId, deviceId, pag.pageSize, (safePage - 1) * pag.pageSize],
      );
      return envelopedPaginated(
        res.rows.map((r) => ({ ...r, created_at: r.created_at.toISOString() })),
        safePage,
        pag.pageSize,
        total,
      );
    });
  }

  // ==================== LOCAL DEVICE BRIDGE TOKENS & HEARTBEAT ====================

  async createBridgeToken(auth: AuthContext, dto: CreateBridgeTokenDto, correlationId?: string) {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    const rawToken = `pnb_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenPrefix = rawToken.slice(0, 12);
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<{ id: string; label: string; token_prefix: string; created_at: Date }>(
        `INSERT INTO branch_bridge_tokens (id, organization_id, branch_id, label, token_prefix, token_hash, created_by_user_id)
         VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3, $4, $5, $6::uuid)
         RETURNING id, label, token_prefix, created_at`,
        [orgId, branchId, dto.label?.trim() || 'Bridge LAN Cabang', tokenPrefix, tokenHash, auth.userId],
      );
      const created = res.rows[0]!;
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        actorType: 'USER',
        action: 'HARDWARE_BRIDGE_TOKEN_CREATED',
        resourceType: 'BranchBridgeToken',
        resourceId: created.id,
        correlationId,
      });
      return {
        id: created.id,
        label: created.label,
        token_prefix: created.token_prefix,
        plain_token: rawToken,
        organization_id: orgId,
        branch_id: branchId,
        env_snippet: [
          `PAWSNORA_API_BASE_URL=https://api.pawsnora.com/api/v1`,
          `PAWSNORA_ORG_ID=${orgId}`,
          `PAWSNORA_BRANCH_ID=${branchId}`,
          `PAWSNORA_BRIDGE_TOKEN=${rawToken}`,
          `BRIDGE_HL7_PORT=2575`,
          `BRIDGE_LOCAL_HTTP_PORT=18920`,
        ].join('\n'),
        created_at: created.created_at.toISOString(),
      };
    });
  }

  async revokeBridgeToken(auth: AuthContext, tokenId: string, correlationId?: string) {
    const { orgId, branchId } = requireOrgBranchContext(auth);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const res = await client.query<{ id: string }>(
        `UPDATE branch_bridge_tokens SET is_active = false, updated_at = NOW()
         WHERE id = $1::uuid AND organization_id = $2::uuid AND branch_id = $3::uuid
         RETURNING id`,
        [tokenId, orgId, branchId],
      );
      if (!res.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Token bridge tidak ditemukan.',
        });
      }
      await this.audit.recordInTx(client, {
        organizationId: orgId,
        branchId,
        actorUserId: auth.userId,
        actorType: 'USER',
        action: 'HARDWARE_BRIDGE_TOKEN_REVOKED',
        resourceType: 'BranchBridgeToken',
        resourceId: tokenId,
        correlationId,
      });
      return { revoked: true, id: tokenId };
    });
  }

  async processBridgeHeartbeat(
    orgId: string,
    rawToken: string,
    dto: BridgeHeartbeatDto,
  ) {
    const { branchId, tokenId } = await this.verifyBridgeToken(orgId, rawToken);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      await client.query(
        `UPDATE branch_bridge_tokens
         SET last_seen_at = NOW(),
             last_bridge_version = COALESCE($2, last_bridge_version),
             last_bridge_host = COALESCE($3, last_bridge_host),
             updated_at = NOW()
         WHERE id = $1::uuid AND organization_id = $4::uuid`,
        [tokenId, dto.bridge_version?.trim() || null, dto.bridge_host?.trim() || null, orgId],
      );

      let updatedCount = 0;
      for (const item of dto.devices ?? []) {
        const res = await client.query<{ id: string }>(
          `UPDATE branch_hardware_devices
           SET status = $4, last_heartbeat_at = NOW(), updated_at = NOW()
           WHERE organization_id = $1::uuid
             AND branch_id = $2::uuid
             AND upper(code) = upper($3)
             AND is_active = true
           RETURNING id`,
          [orgId, branchId, item.device_code.trim(), item.status],
        );
        if (res.rows[0]) {
          updatedCount += 1;
        }
      }

      return {
        ok: true,
        organization_id: orgId,
        branch_id: branchId,
        updated_devices: updatedCount,
        server_time: new Date().toISOString(),
      };
    });
  }

  async recordBridgeEvent(orgId: string, rawToken: string, dto: BridgeEventLogDto) {
    const { branchId } = await this.verifyBridgeToken(orgId, rawToken);
    return this.prisma.withTenantTransaction(orgId, async (client) => {
      const devRes = await client.query<{ id: string }>(
        `SELECT id FROM branch_hardware_devices
         WHERE organization_id = $1::uuid
           AND branch_id = $2::uuid
           AND upper(code) = upper($3)
           AND is_active = true
         LIMIT 1`,
        [orgId, branchId, dto.device_code.trim()],
      );
      const dev = devRes.rows[0];
      if (!dev) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: `Perangkat aktif '${dto.device_code}' tidak terdaftar di cabang ini.`,
        });
      }
      await client.query(
        `INSERT INTO branch_device_events (id, organization_id, branch_id, device_id, event_type, status, payload_summary)
         VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4, $5, $6)`,
        [orgId, branchId, dev.id, dto.event_type, dto.status, dto.payload_summary?.trim() || null],
      );
      await client.query(
        `UPDATE branch_hardware_devices
         SET last_heartbeat_at = NOW(),
             status = CASE WHEN $2 = 'FAILED' THEN 'ERROR' ELSE 'ONLINE' END,
             updated_at = NOW()
         WHERE id = $1::uuid AND organization_id = $3::uuid AND is_active = true`,
        [dev.id, dto.status, orgId],
      );
      return { ok: true, device_id: dev.id };
    });
  }

  private async verifyBridgeToken(
    orgId: string,
    rawToken: string,
  ): Promise<{ branchId: string; tokenId: string }> {
    const cleanOrg = orgId.trim();
    const cleanToken = rawToken.trim();
    if (!UUID_REGEX.test(cleanOrg) || !cleanToken.startsWith('pnb_')) {
      throw new DomainException({
        status: HttpStatus.UNAUTHORIZED,
        code: 'UNAUTHENTICATED',
        message: 'Kredensial Bridge LAN (X-Organization-Id / X-Bridge-Token) tidak valid.',
      });
    }
    const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');
    return this.prisma.withTenantTransaction(cleanOrg, async (client) => {
      const res = await client.query<{ id: string; branch_id: string }>(
        `SELECT t.id, t.branch_id
         FROM branch_bridge_tokens t
         JOIN organizations o ON o.id = t.organization_id
         JOIN branches b ON b.id = t.branch_id AND b.organization_id = t.organization_id
         WHERE t.organization_id = $1::uuid
           AND t.token_hash = $2
           AND t.is_active = true
           AND o.status = 'ACTIVE'
           AND o.deleted_at IS NULL
           AND b.is_active = true
           AND b.deleted_at IS NULL
         LIMIT 1`,
        [cleanOrg, tokenHash],
      );
      const row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.UNAUTHORIZED,
          code: 'UNAUTHENTICATED',
          message: 'Token Bridge LAN tidak dikenal, telah dicabut, atau organisasi/cabang tidak aktif.',
        });
      }
      return { branchId: row.branch_id, tokenId: row.id };
    });
  }
}
