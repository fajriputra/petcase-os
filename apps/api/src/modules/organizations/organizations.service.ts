import { HttpStatus, Injectable } from '@nestjs/common';
import {
  getOrganizationCreationStatus,
} from '../../common/auth/account-policy';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { FilesService } from '../files/files.service';
import { RbacService } from '../rbac/rbac.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import type {
  CreateBranchDto,
  CreateBranchHolidayDto,
  CreateDepartmentDto,
  CreateOrganizationDto,
  ReplaceOperatingHoursDto,
  UpdateBranchDto,
  UpdateBranchStaticQrisDto,
  UpdateDepartmentDto,
  UpdateOrganizationDto,
} from './organizations.dto';
import {
  CHECK_USER_HAS_MEMBERSHIP_SQL,
  CREATE_BRANCH_INSERT_BRANCHES_SQL,
  CREATE_BRANCH_SELECT_BRANCHES_2_SQL,
  CREATE_BRANCH_SELECT_BRANCHES_SQL,
  CREATE_BRANCH_SELECT_ORGANIZATION_ENTITLEMENTS_SQL,
  CREATE_DEPARTMENT_INSERT_DEPARTMENTS_SQL,
  CREATE_DEPARTMENT_SELECT_DEPARTMENTS_SQL,
  CREATE_HOLIDAY_INSERT_BRANCH_HOLIDAYS_SQL,
  CREATE_ORGANIZATION_INSERT_BRANCHES_SQL,
  CREATE_ORGANIZATION_INSERT_BRANCH_OPERATING_HOURS_SQL,
  CREATE_ORGANIZATION_INSERT_MEMBERSHIPS_SQL,
  CREATE_ORGANIZATION_INSERT_MEMBERSHIP_ROLES_SQL,
  CREATE_ORGANIZATION_INSERT_ORGANIZATIONS_SQL,
  CREATE_ORGANIZATION_INSERT_ORGANIZATION_LOCALIZATIONS_SQL,
  CREATE_ORGANIZATION_SELECT_ORGANIZATIONS_SQL,
  CREATE_ORGANIZATION_SELECT_SQL,
  DELETE_HOLIDAY_DELETE_BRANCH_HOLIDAYS_SQL,
  FIND_PRIMARY_BRANCH_ID_SQL,
  GET_CURRENT_ORGANIZATION_SELECT_ORGANIZATIONS_SQL,
  GET_OPERATING_HOURS_SELECT_BRANCH_OPERATING_HOURS_SQL,
  LIST_BRANCHES_ALL_SQL,
  LIST_BRANCHES_EXPLICIT_SQL,
  LIST_DEPARTMENTS_SELECT_DEPARTMENTS_SQL,
  LIST_HOLIDAYS_SELECT_BRANCH_HOLIDAYS_SQL,
  LOCK_USER_FOR_ORG_CREATION_SQL,
  OVERVIEW_APPOINTMENTS_TODAY_BY_BRANCH_SQL,
  OVERVIEW_COUNT_ACTIVE_STAFF_SQL,
  OVERVIEW_COUNT_ACTIVE_WEBHOOKS_SQL,
  OVERVIEW_COUNT_WHATSAPP_CHANNELS_SQL,
  OVERVIEW_FIND_SUBSCRIPTION_SQL,
  OVERVIEW_LIST_ALL_BRANCHES_SQL,
  OVERVIEW_LIST_EXPLICIT_BRANCHES_SQL,
  OVERVIEW_LIST_LIMITS_SQL,
  OVERVIEW_LOW_STOCK_BY_BRANCH_SQL,
  OVERVIEW_OPEN_INVOICES_BY_BRANCH_SQL,
  OVERVIEW_REVENUE_30D_BY_BRANCH_SQL,
  REPLACE_OPERATING_HOURS_INSERT_BRANCH_OPERATING_HOURS_SQL,
  SET_AUTH_USER_SCOPE_SQL,
  SYNC_BRANCH_HOURS_TO_PUBLIC_PROFILE_SQL,
  SYNC_BRANCH_LOCATION_TO_PUBLIC_PROFILE_SQL,
  UPDATE_BRANCH_SELECT_BRANCHES_SQL,
  UPDATE_BRANCH_STATIC_QRIS_UPDATE_BRANCHES_SQL,
  UPDATE_BRANCH_UPDATE_BRANCHES_SQL,
  UPDATE_CURRENT_ORGANIZATION_UPDATE_ORGANIZATIONS_SQL,
  UPDATE_CURRENT_ORGANIZATION_UPDATE_ORGANIZATION_LOCALIZATIONS_SQL,
  UPDATE_DEPARTMENT_SELECT_DEPARTMENTS_SQL,
  UPDATE_DEPARTMENT_UPDATE_DEPARTMENTS_SQL,
  UPSERT_PRIMARY_BRANCH_SQL,
} from './organizations.queries';
import type {
  BranchOperationalRollupView,
  CreateBranchQueryRow,
  CreateBranchQueryRow2,
  CreateBranchQueryRow3,
  CreateOrganizationQueryRow,
  CreateOrganizationQueryRow2,
  CreateOrganizationQueryRow3,
  GetCurrentOrganizationQueryRow,
  GetOperatingHoursQueryRow,
  GetOrganizationOverviewQueryRow,
  GetOrganizationOverviewQueryRow2,
  GetOrganizationOverviewQueryRow3,
  GetOrganizationOverviewQueryRow4,
  GetOrganizationOverviewQueryRow5,
  GetOrganizationOverviewQueryRow6,
  GetOrganizationOverviewQueryRow7,
  ListBranchesQueryRow,
  ListDepartmentsQueryRow,
  ListHolidaysQueryRow,
  OrganizationOverviewResponse,
  PrimaryBranchIdRow,
  UpdateBranchExistingRow,
  UpdateBranchQueryRow,
  UpdateBranchStaticQrisQueryRow,
  UpdateDepartmentQueryRow,
} from './organizations.types';

/**
 * Layanan Onboarding Organisasi, Profil Lokalisasi, Cabang, Jam Operasional 7 Hari, Hari Libur & Departemen
 * (ADR-0002, ADR-0003, ADR-0014).
 */
@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rbacService: RbacService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly filesService: FilesService,
    private readonly audit: AuditService,
    private readonly cache: AuthCacheService,
  ) {}

  async createOrganization(auth: AuthContext, dto: CreateOrganizationDto, correlationId?: string) {
    const slug = dto.slug.trim().toLowerCase();

    if (auth.principalType === 'PORTAL_CUSTOMER') {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'ORGANIZATION_CREATION_NOT_ALLOWED',
        message:
          'Akun pemilik anabul tidak dapat membuat bisnis. Silakan daftar menggunakan akun Pemilik Bisnis.',
      });
    }

    const creationStatus = await getOrganizationCreationStatus(this.prisma, auth.userId);
    if (creationStatus !== 'ALLOWED') {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'ORGANIZATION_CREATION_NOT_ALLOWED',
        message:
          creationStatus === 'ALREADY_OWNS_ORG'
            ? 'Akun Anda sudah memiliki bisnis terdaftar. Untuk menambah lokasi baru atau memperluas layanan, gunakan menu Cabang atau Ganti Paket di dalam ruang kerja bisnis Anda.'
            : 'Hanya pemilik bisnis baru yang dapat membuat bisnis. Akun staf tidak memiliki izin ini.',
      });
    }
    const countryCode = (dto.country_code ?? 'ID').toUpperCase();
    const locale = dto.locale ?? 'id-ID';
    const timezone = dto.timezone ?? 'Asia/Jakarta';
    const currencyCode = (dto.currency_code ?? 'IDR').toUpperCase();
    const defaultBranchName = dto.default_branch_name?.trim() || 'Cabang Utama';

    return this.prisma.withGlobalTransaction(async (client) => {
      // Kunci baris pengguna + verifikasi ulang di dalam transaksi agar double-submit paralel tetap 1 akun = 1 bisnis
      await client.query(LOCK_USER_FOR_ORG_CREATION_SQL, [auth.userId]);
      await client.query(SET_AUTH_USER_SCOPE_SQL, [auth.userId]);
      const existingMembership = await client.query<CreateOrganizationQueryRow>(
        CHECK_USER_HAS_MEMBERSHIP_SQL,
        [auth.userId],
      );
      await client.query(SET_AUTH_USER_SCOPE_SQL, ['']);
      if (existingMembership.rows[0]) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'ORGANIZATION_CREATION_NOT_ALLOWED',
          message:
            'Akun Anda sudah memiliki bisnis terdaftar. Untuk menambah lokasi baru atau memperluas layanan, gunakan menu Cabang atau Ganti Paket di dalam ruang kerja bisnis Anda.',
        });
      }

      const slugCheck = await client.query<CreateOrganizationQueryRow>(
        CREATE_ORGANIZATION_SELECT_ORGANIZATIONS_SQL,
        [slug],
      );
      if (slugCheck.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Slug organisasi '${slug}' sudah digunakan.`,
        });
      }

      const orgRes = await client.query<CreateOrganizationQueryRow2>(
        CREATE_ORGANIZATION_INSERT_ORGANIZATIONS_SQL,
        [dto.name.trim(), slug, dto.business_type, countryCode, locale, timezone, currencyCode],
      );
      const org = orgRes.rows[0];
      if (!org) {
        throw new Error('Gagal membuat organisasi baru.');
      }

      // Setel konteks RLS lokal transaksi untuk seluruh tabel milik tenant berikutnya (ADR-0002)
      await client.query(CREATE_ORGANIZATION_SELECT_SQL, [org.id]);

      await client.query(CREATE_ORGANIZATION_INSERT_ORGANIZATION_LOCALIZATIONS_SQL, [
        org.id,
        countryCode,
        locale,
        timezone,
        currencyCode,
      ]);

      // Buat cabang default + 7 hari jam operasional standar (ADR-0003)
      const branchRes = await client.query<CreateOrganizationQueryRow3>(
        CREATE_ORGANIZATION_INSERT_BRANCHES_SQL,
        [org.id, defaultBranchName, timezone, currencyCode],
      );
      const defaultBranch = branchRes.rows[0];
      if (!defaultBranch) {
        throw new Error('Gagal membuat cabang utama default.');
      }

      for (let day = 0; day <= 6; day += 1) {
        await client.query(CREATE_ORGANIZATION_INSERT_BRANCH_OPERATING_HOURS_SQL, [
          org.id,
          defaultBranch.id,
          day,
        ]);
      }

      // Delegasikan seeding 9 peran sistem ke RbacService (batas Modular Monolith ADR-0001)
      const { ownerRoleId } = await this.rbacService.seedSystemRolesInTx(client, org.id);

      // Buat Membership pemilik (ALL_BRANCHES) + penugasan peran ORG_OWNER
      const memRes = await client.query<CreateOrganizationQueryRow>(
        CREATE_ORGANIZATION_INSERT_MEMBERSHIPS_SQL,
        [org.id, auth.userId],
      );
      const membershipId = memRes.rows[0]?.id;
      if (!membershipId) {
        throw new Error('Gagal membuat keanggotaan pemilik bisnis.');
      }

      await client.query(CREATE_ORGANIZATION_INSERT_MEMBERSHIP_ROLES_SQL, [
        org.id,
        membershipId,
        ownerRoleId,
      ]);

      // Delegasikan provisioning langganan (TRIALING 14 hari untuk bisnis tunggal akun pemilik)
      const sub = await this.subscriptionsService.provisionInitialSubscriptionInTx(
        client,
        org.id,
        dto.business_type,
        dto.plan_code,
        true,
      );

      await this.audit.recordInTx(client, {
        organizationId: org.id,
        branchId: defaultBranch.id,
        actorUserId: auth.userId,
        action: 'ORGANIZATION_CREATED',
        resourceType: 'Organization',
        resourceId: org.id,
        correlationId,
        metadata: {
          business_type: dto.business_type,
          plan_code: sub.planCode,
          trial_granted: sub.trialGranted,
        },
      });

      return {
        organization: {
          id: org.id,
          name: dto.name.trim(),
          slug,
          status: 'ACTIVE',
          business_type: dto.business_type,
          country_code: countryCode,
          locale,
          timezone,
          currency_code: currencyCode,
          created_at: org.created_at.toISOString(),
        },
        default_branch: defaultBranch,
        membership_id: membershipId,
        subscription: {
          id: sub.subscriptionId,
          plan_code: sub.planCode,
          status: sub.status,
          trial_granted: sub.trialGranted,
          trial_ends_at: sub.trialEndsAt,
        },
      };
    });
  }

  async getCurrentOrganization(organizationId: string) {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<GetCurrentOrganizationQueryRow>(
        GET_CURRENT_ORGANIZATION_SELECT_ORGANIZATIONS_SQL,
        [organizationId],
      );
      const row = res.rows[0];
      if (!row) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Organisasi tidak ditemukan.',
        });
      }
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        status: row.status,
        business_type: row.business_type,
        country_code: row.country_code,
        locale: row.locale,
        timezone: row.timezone,
        currency_code: row.currency_code,
        localization: {
          blind_stock_opname: row.blind_stock_opname ?? true,
          is_tax_registered: row.is_tax_registered ?? false,
          tax_registration_no: row.tax_registration_no ?? null,
          date_format: row.date_format ?? 'DD/MM/YYYY',
          time_format: row.time_format ?? 'HH:mm',
        },
        created_at: row.created_at.toISOString(),
      };
    });
  }

  async updateCurrentOrganization(
    auth: AuthContext,
    dto: UpdateOrganizationDto,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;

    await this.prisma.withTenantTransaction(organizationId, async (client) => {
      await client.query(UPDATE_CURRENT_ORGANIZATION_UPDATE_ORGANIZATIONS_SQL, [
        organizationId,
        dto.name?.trim() ?? null,
        dto.locale ?? null,
        dto.timezone ?? null,
        dto.currency_code?.toUpperCase() ?? null,
      ]);

      const clearTaxNo =
        dto.tax_registration_no === null ||
        (dto.is_tax_registered === false && dto.tax_registration_no === undefined);

      await client.query(UPDATE_CURRENT_ORGANIZATION_UPDATE_ORGANIZATION_LOCALIZATIONS_SQL, [
        organizationId,
        dto.locale ?? null,
        dto.timezone ?? null,
        dto.currency_code?.toUpperCase() ?? null,
        dto.blind_stock_opname ?? null,
        dto.is_tax_registered ?? null,
        clearTaxNo,
        dto.tax_registration_no ? dto.tax_registration_no.trim() : null,
      ]);

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'ORGANIZATION_UPDATED',
        resourceType: 'Organization',
        resourceId: organizationId,
        correlationId,
      });
    });

    return this.getCurrentOrganization(organizationId);
  }

  async listBranches(auth: AuthContext) {
    const organizationId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const filterByExplicit = auth.branchScopeMode === 'EXPLICIT';
      if (filterByExplicit && auth.allowedBranchIds.length === 0) {
        return [];
      }

      const res = await client.query<ListBranchesQueryRow>(
        filterByExplicit ? LIST_BRANCHES_EXPLICIT_SQL : LIST_BRANCHES_ALL_SQL,
        filterByExplicit ? [organizationId, auth.allowedBranchIds] : [organizationId],
      );

      return res.rows.map((b) => ({
        ...b,
        created_at: b.created_at.toISOString(),
      }));
    });
  }

  async createBranch(auth: AuthContext, dto: CreateBranchDto, correlationId?: string) {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      // Penegakan kuota transaksional limit.max_branches (ADR-0014)
      const limitRes = await client.query<CreateBranchQueryRow>(
        CREATE_BRANCH_SELECT_ORGANIZATION_ENTITLEMENTS_SQL,
        [organizationId],
      );
      const branchLimit = limitRes.rows[0];
      if (branchLimit && branchLimit.is_enabled && branchLimit.limit_value !== null) {
        const countRes = await client.query<CreateBranchQueryRow2>(
          CREATE_BRANCH_SELECT_BRANCHES_SQL,
          [organizationId],
        );
        if (Number(countRes.rows[0]?.count ?? 0) >= branchLimit.limit_value) {
          throw new DomainException({
            status: HttpStatus.FORBIDDEN,
            code: 'FORBIDDEN',
            subCode: 'ENTITLEMENT_REQUIRED',
            message: `Kuota cabang maksimum (${branchLimit.limit_value}) pada paket langganan Anda telah tercapai.`,
          });
        }
      }

      const dup = await client.query<CreateOrganizationQueryRow>(
        CREATE_BRANCH_SELECT_BRANCHES_2_SQL,
        [organizationId, dto.code],
      );
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode cabang '${dto.code}' sudah digunakan.`,
        });
      }

      const res = await client.query<CreateBranchQueryRow3>(CREATE_BRANCH_INSERT_BRANCHES_SQL, [
        organizationId,
        dto.code,
        dto.name.trim(),
        dto.address?.trim() ?? null,
        dto.phone?.trim() ?? null,
        dto.latitude ?? null,
        dto.longitude ?? null,
        dto.province_code?.trim() || null,
        dto.city_code?.trim() || null,
        dto.district_code?.trim() || null,
        dto.village_code?.trim() || null,
        dto.timezone ?? null,
        dto.is_24_hours ?? false,
        dto.is_emergency_ready ?? false,
        dto.emergency_phone?.trim() ?? null,
        dto.is_public_listed ?? false,
        dto.postal_code?.trim() || null,
        dto.biteship_area_id?.trim() || null,
      ]);
      const branch = res.rows[0];
      if (!branch) {
        throw new Error('Gagal membuat cabang baru.');
      }

      for (let day = 0; day <= 6; day += 1) {
        await client.query(CREATE_ORGANIZATION_INSERT_BRANCH_OPERATING_HOURS_SQL, [
          organizationId,
          branch.id,
          day,
        ]);
      }

      if (dto.is_primary) {
        await client.query(UPSERT_PRIMARY_BRANCH_SQL, [organizationId, branch.id]);
      }

      const primaryRes = await client.query<PrimaryBranchIdRow>(FIND_PRIMARY_BRANCH_ID_SQL, [
        organizationId,
      ]);
      const isPrimary = primaryRes.rows[0]?.id === branch.id;

      await this.audit.recordInTx(client, {
        organizationId,
        branchId: branch.id,
        actorUserId: auth.userId,
        action: 'BRANCH_CREATED',
        resourceType: 'Branch',
        resourceId: branch.id,
        correlationId,
        metadata: { code: branch.code, is_primary: isPrimary },
      });

      return { ...branch, is_primary: isPrimary, created_at: branch.created_at.toISOString() };
    });
  }

  async updateBranch(
    auth: AuthContext,
    branchId: string,
    dto: UpdateBranchDto,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;

    const updatedBranch = await this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existingRes = await client.query<UpdateBranchExistingRow>(
        UPDATE_BRANCH_SELECT_BRANCHES_SQL,
        [branchId, organizationId],
      );
      const existingBranch = existingRes.rows[0];
      if (!existingBranch) {
        // Anti-enumerasi lintas-tenant: 404 + audit DENIED (ADR-0002 & ADR-0008)
        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'BRANCH_UPDATE_NOT_FOUND',
          resourceType: 'Branch',
          resourceId: branchId,
          outcome: 'DENIED',
          correlationId,
        });
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Cabang tidak ditemukan.',
        });
      }

      const primaryResBefore = await client.query<PrimaryBranchIdRow>(FIND_PRIMARY_BRANCH_ID_SQL, [
        organizationId,
      ]);
      const currentPrimaryId = primaryResBefore.rows[0]?.id ?? null;

      if (dto.is_active === false && currentPrimaryId === branchId) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          message:
            'Cabang utama tidak dapat dinonaktifkan. Tetapkan cabang aktif lain sebagai cabang utama terlebih dahulu.',
        });
      }

      const wantsActive = dto.is_active === true || dto.is_primary === true;
      if (wantsActive && !existingBranch.is_active) {
        const limitRes = await client.query<CreateBranchQueryRow>(
          CREATE_BRANCH_SELECT_ORGANIZATION_ENTITLEMENTS_SQL,
          [organizationId],
        );
        const branchLimit = limitRes.rows[0];
        if (branchLimit && branchLimit.is_enabled && branchLimit.limit_value !== null) {
          const countRes = await client.query<CreateBranchQueryRow2>(
            CREATE_BRANCH_SELECT_BRANCHES_SQL,
            [organizationId],
          );
          if (Number(countRes.rows[0]?.count ?? 0) >= branchLimit.limit_value) {
            throw new DomainException({
              status: HttpStatus.FORBIDDEN,
              code: 'FORBIDDEN',
              subCode: 'ENTITLEMENT_REQUIRED',
              message: `Kuota cabang aktif maksimum (${branchLimit.limit_value}) pada paket langganan Anda telah tercapai. Upgrade paket langganan atau nonaktifkan cabang lain terlebih dahulu.`,
            });
          }
        }
      }

      const effectiveIsActive = dto.is_primary === true ? true : (dto.is_active ?? null);
      const nextIsPublicListed =
        effectiveIsActive === false ? false : (dto.is_public_listed ?? null);

      const res = await client.query<UpdateBranchQueryRow>(UPDATE_BRANCH_UPDATE_BRANCHES_SQL, [
        branchId,
        organizationId,
        dto.name?.trim() ?? null,
        dto.address?.trim() ?? null,
        dto.phone?.trim() ?? null,
        dto.latitude ?? null,
        dto.longitude ?? null,
        dto.timezone ?? null,
        dto.is_24_hours ?? null,
        dto.is_emergency_ready ?? null,
        dto.emergency_phone?.trim() ?? null,
        nextIsPublicListed,
        effectiveIsActive,
        dto.province_code?.trim() ?? null,
        dto.city_code?.trim() ?? null,
        dto.district_code?.trim() ?? null,
        dto.village_code?.trim() ?? null,
        dto.postal_code?.trim() ?? null,
        dto.biteship_area_id?.trim() ?? null,
      ]);

      await client.query(SYNC_BRANCH_LOCATION_TO_PUBLIC_PROFILE_SQL, [
        organizationId,
        branchId,
        dto.name?.trim() ?? null,
        dto.address?.trim() ?? null,
        dto.phone?.trim() ?? null,
        dto.province_code?.trim() ?? null,
        dto.city_code?.trim() ?? null,
        dto.district_code?.trim() ?? null,
        dto.village_code?.trim() ?? null,
        dto.postal_code?.trim() ?? null,
        dto.biteship_area_id?.trim() ?? null,
        dto.latitude ?? null,
        dto.longitude ?? null,
        dto.is_24_hours ?? null,
        dto.is_emergency_ready ?? null,
        nextIsPublicListed,
      ]);

      if (dto.is_primary === true) {
        await client.query(UPSERT_PRIMARY_BRANCH_SQL, [organizationId, branchId]);
      }

      const isPrimaryNow = dto.is_primary === true ? true : currentPrimaryId === branchId;

      await this.audit.recordInTx(client, {
        organizationId,
        branchId,
        actorUserId: auth.userId,
        action: 'BRANCH_UPDATED',
        resourceType: 'Branch',
        resourceId: branchId,
        correlationId,
        metadata: {
          ...(dto.is_primary ? { is_primary: true } : {}),
          ...(effectiveIsActive === false ? { is_active: false, auto_unlisted_public: true } : {}),
        },
      });

      return res.rows[0] ? { ...res.rows[0], is_primary: isPrimaryNow } : undefined;
    });

    if (dto.is_active !== undefined || dto.is_public_listed !== undefined || dto.is_primary) {
      await Promise.all([
        this.cache.deleteKey('public:promos:all:v1'),
        this.cache.deleteKey(`org:${organizationId}:public:products:v2:${branchId}`),
      ]);
    }

    return updatedBranch;
  }

  async updateBranchStaticQris(
    auth: AuthContext,
    branchId: string,
    dto: UpdateBranchStaticQrisDto,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const check = await client.query<CreateOrganizationQueryRow>(
        UPDATE_BRANCH_SELECT_BRANCHES_SQL,
        [branchId, organizationId],
      );
      if (!check.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Cabang tidak ditemukan.',
        });
      }

      if (dto.file_asset_id) {
        await this.filesService.assertReadyFileOwnedByOrg(
          client,
          organizationId,
          dto.file_asset_id,
        );
      }

      const clearFile = dto.file_asset_id === null;
      const res = await client.query<UpdateBranchStaticQrisQueryRow>(
        UPDATE_BRANCH_STATIC_QRIS_UPDATE_BRANCHES_SQL,
        [
          branchId,
          organizationId,
          clearFile,
          dto.file_asset_id ?? null,
          dto.merchant_name?.trim() ?? null,
        ],
      );

      await this.audit.recordInTx(client, {
        organizationId,
        branchId,
        actorUserId: auth.userId,
        action: 'BRANCH_STATIC_QRIS_UPDATED',
        resourceType: 'Branch',
        resourceId: branchId,
        correlationId,
        metadata: { file_asset_id: dto.file_asset_id ?? null },
      });

      return res.rows[0];
    });
  }

  async getOperatingHours(organizationId: string, branchId: string) {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const check = await client.query<CreateOrganizationQueryRow>(
        UPDATE_BRANCH_SELECT_BRANCHES_SQL,
        [branchId, organizationId],
      );
      if (!check.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Cabang tidak ditemukan.',
        });
      }

      const res = await client.query<GetOperatingHoursQueryRow>(
        GET_OPERATING_HOURS_SELECT_BRANCH_OPERATING_HOURS_SQL,
        [organizationId, branchId],
      );

      await client.query(SYNC_BRANCH_HOURS_TO_PUBLIC_PROFILE_SQL, [
        organizationId,
        branchId,
        JSON.stringify(res.rows),
      ]);

      return res.rows;
    });
  }

  async replaceOperatingHours(
    auth: AuthContext,
    branchId: string,
    dto: ReplaceOperatingHoursDto,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const check = await client.query<CreateOrganizationQueryRow>(
        UPDATE_BRANCH_SELECT_BRANCHES_SQL,
        [branchId, organizationId],
      );
      if (!check.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Cabang tidak ditemukan.',
        });
      }

      for (const h of dto.hours) {
        if (!h.is_closed && (!h.open_time || !h.close_time || h.open_time >= h.close_time)) {
          throw new DomainException({
            status: HttpStatus.BAD_REQUEST,
            code: 'VALIDATION_ERROR',
            message: `Jam buka dan tutup untuk hari ke-${h.day_of_week} tidak valid.`,
          });
        }

        await client.query(REPLACE_OPERATING_HOURS_INSERT_BRANCH_OPERATING_HOURS_SQL, [
          organizationId,
          branchId,
          h.day_of_week,
          h.is_closed,
          h.is_closed ? null : (h.open_time ?? null),
          h.is_closed ? null : (h.close_time ?? null),
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId,
        branchId,
        actorUserId: auth.userId,
        action: 'BRANCH_OPERATING_HOURS_UPDATED',
        resourceType: 'Branch',
        resourceId: branchId,
        correlationId,
      });

      const res = await client.query<GetOperatingHoursQueryRow>(
        GET_OPERATING_HOURS_SELECT_BRANCH_OPERATING_HOURS_SQL,
        [organizationId, branchId],
      );

      await client.query(SYNC_BRANCH_HOURS_TO_PUBLIC_PROFILE_SQL, [
        organizationId,
        branchId,
        JSON.stringify(res.rows),
      ]);

      return res.rows;
    });
  }

  async listHolidays(organizationId: string, branchId: string) {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const check = await client.query<CreateOrganizationQueryRow>(
        UPDATE_BRANCH_SELECT_BRANCHES_SQL,
        [branchId, organizationId],
      );
      if (!check.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Cabang tidak ditemukan.',
        });
      }

      const res = await client.query<ListHolidaysQueryRow>(
        LIST_HOLIDAYS_SELECT_BRANCH_HOLIDAYS_SQL,
        [organizationId, branchId],
      );
      return res.rows.map((h) => ({
        ...h,
        holiday_date: h.holiday_date.toISOString().slice(0, 10),
      }));
    });
  }

  async createHoliday(
    auth: AuthContext,
    branchId: string,
    dto: CreateBranchHolidayDto,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;
    const isClosed = dto.is_closed ?? true;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const check = await client.query<CreateOrganizationQueryRow>(
        UPDATE_BRANCH_SELECT_BRANCHES_SQL,
        [branchId, organizationId],
      );
      if (!check.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Cabang tidak ditemukan.',
        });
      }

      const res = await client.query<ListHolidaysQueryRow>(
        CREATE_HOLIDAY_INSERT_BRANCH_HOLIDAYS_SQL,
        [
          organizationId,
          branchId,
          dto.holiday_date,
          dto.name.trim(),
          isClosed,
          isClosed ? null : (dto.open_time ?? null),
          isClosed ? null : (dto.close_time ?? null),
        ],
      );
      const holiday = res.rows[0];
      if (!holiday) {
        throw new Error('Gagal menyimpan hari libur cabang.');
      }

      await this.audit.recordInTx(client, {
        organizationId,
        branchId,
        actorUserId: auth.userId,
        action: 'BRANCH_HOLIDAY_UPSERTED',
        resourceType: 'BranchHoliday',
        resourceId: holiday.id,
        correlationId,
      });

      return { ...holiday, holiday_date: holiday.holiday_date.toISOString().slice(0, 10) };
    });
  }

  async deleteHoliday(
    auth: AuthContext,
    branchId: string,
    holidayId: string,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const deleted = await client.query<CreateOrganizationQueryRow>(
        DELETE_HOLIDAY_DELETE_BRANCH_HOLIDAYS_SQL,
        [holidayId, organizationId, branchId],
      );
      if (!deleted.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Hari libur cabang tidak ditemukan.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId,
        branchId,
        actorUserId: auth.userId,
        action: 'BRANCH_HOLIDAY_DELETED',
        resourceType: 'BranchHoliday',
        resourceId: holidayId,
        correlationId,
      });

      return { deleted: true, id: holidayId };
    });
  }

  async listDepartments(organizationId: string, branchId: string) {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const check = await client.query<CreateOrganizationQueryRow>(
        UPDATE_BRANCH_SELECT_BRANCHES_SQL,
        [branchId, organizationId],
      );
      if (!check.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Cabang tidak ditemukan.',
        });
      }

      const res = await client.query<ListDepartmentsQueryRow>(
        LIST_DEPARTMENTS_SELECT_DEPARTMENTS_SQL,
        [organizationId, branchId],
      );
      return res.rows;
    });
  }

  async createDepartment(
    auth: AuthContext,
    branchId: string,
    dto: CreateDepartmentDto,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const check = await client.query<CreateOrganizationQueryRow>(
        UPDATE_BRANCH_SELECT_BRANCHES_SQL,
        [branchId, organizationId],
      );
      if (!check.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Cabang tidak ditemukan.',
        });
      }

      const dup = await client.query<CreateOrganizationQueryRow>(
        CREATE_DEPARTMENT_SELECT_DEPARTMENTS_SQL,
        [organizationId, branchId, dto.code],
      );
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode departemen '${dto.code}' sudah digunakan pada cabang ini.`,
        });
      }

      const res = await client.query<ListDepartmentsQueryRow>(
        CREATE_DEPARTMENT_INSERT_DEPARTMENTS_SQL,
        [organizationId, branchId, dto.code, dto.name.trim()],
      );
      const dept = res.rows[0];
      if (!dept) {
        throw new Error('Gagal membuat departemen.');
      }

      await this.audit.recordInTx(client, {
        organizationId,
        branchId,
        actorUserId: auth.userId,
        action: 'DEPARTMENT_CREATED',
        resourceType: 'Department',
        resourceId: dept.id,
        correlationId,
      });

      return dept;
    });
  }

  async updateDepartment(
    auth: AuthContext,
    departmentId: string,
    dto: UpdateDepartmentDto,
    correlationId?: string,
  ) {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existing = await client.query<UpdateDepartmentQueryRow>(
        UPDATE_DEPARTMENT_SELECT_DEPARTMENTS_SQL,
        [departmentId, organizationId],
      );
      const dept = existing.rows[0];
      if (!dept) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Departemen tidak ditemukan.',
        });
      }

      if (auth.activeBranchId && dept.branch_id !== auth.activeBranchId) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          subCode: 'BRANCH_SCOPE_MISMATCH',
          message: 'Departemen berada di luar cakupan cabang aktif.',
        });
      }

      const res = await client.query<ListDepartmentsQueryRow>(
        UPDATE_DEPARTMENT_UPDATE_DEPARTMENTS_SQL,
        [departmentId, organizationId, dto.name?.trim() ?? null, dto.is_active ?? null],
      );

      await this.audit.recordInTx(client, {
        organizationId,
        branchId: dept.branch_id,
        actorUserId: auth.userId,
        action: 'DEPARTMENT_UPDATED',
        resourceType: 'Department',
        resourceId: departmentId,
        correlationId,
      });

      return res.rows[0];
    });
  }

  async getOrganizationOverview(auth: AuthContext): Promise<OrganizationOverviewResponse> {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const orgRes = await client.query<GetOrganizationOverviewQueryRow>(
        GET_CURRENT_ORGANIZATION_SELECT_ORGANIZATIONS_SQL,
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

      const orgTimezone = org.timezone || 'Asia/Jakarta';
      const filterByExplicit = auth.branchScopeMode === 'EXPLICIT';

      const [
        subRes,
        branchesCountRes,
        staffCountRes,
        limitsRes,
        waCountRes,
        webhookCountRes,
        branchesRes,
        apptRes,
        openInvRes,
        revRes,
        lowStockRes,
      ] = await Promise.all([
        client.query<GetOrganizationOverviewQueryRow2>(OVERVIEW_FIND_SUBSCRIPTION_SQL, [
          organizationId,
        ]),
        client.query<CreateBranchQueryRow2>(CREATE_BRANCH_SELECT_BRANCHES_SQL, [organizationId]),
        client.query<GetOrganizationOverviewQueryRow3>(OVERVIEW_COUNT_ACTIVE_STAFF_SQL, [
          organizationId,
        ]),
        client.query<GetOrganizationOverviewQueryRow4>(OVERVIEW_LIST_LIMITS_SQL, [organizationId]),
        client.query<GetOrganizationOverviewQueryRow3>(OVERVIEW_COUNT_WHATSAPP_CHANNELS_SQL, [
          organizationId,
        ]),
        client.query<GetOrganizationOverviewQueryRow3>(OVERVIEW_COUNT_ACTIVE_WEBHOOKS_SQL, [
          organizationId,
        ]),
        filterByExplicit && auth.allowedBranchIds.length === 0
          ? Promise.resolve({ rows: [] })
          : client.query<GetOrganizationOverviewQueryRow5>(
              filterByExplicit
                ? OVERVIEW_LIST_EXPLICIT_BRANCHES_SQL
                : OVERVIEW_LIST_ALL_BRANCHES_SQL,
              filterByExplicit ? [organizationId, auth.allowedBranchIds] : [organizationId],
            ),
        client.query<GetOrganizationOverviewQueryRow6>(OVERVIEW_APPOINTMENTS_TODAY_BY_BRANCH_SQL, [
          organizationId,
          orgTimezone,
        ]),
        client.query<GetOrganizationOverviewQueryRow6>(OVERVIEW_OPEN_INVOICES_BY_BRANCH_SQL, [
          organizationId,
        ]),
        client.query<GetOrganizationOverviewQueryRow7>(OVERVIEW_REVENUE_30D_BY_BRANCH_SQL, [
          organizationId,
        ]),
        client.query<GetOrganizationOverviewQueryRow6>(OVERVIEW_LOW_STOCK_BY_BRANCH_SQL, [
          organizationId,
        ]),
      ]);

      const limitMap = new Map(limitsRes.rows.map((r) => [r.feature_code, r.limit_value]));
      const apptMap = new Map(apptRes.rows.map((r) => [r.branch_id, Number(r.count)]));
      const openInvMap = new Map(openInvRes.rows.map((r) => [r.branch_id, Number(r.count)]));
      const revMap = new Map(revRes.rows.map((r) => [r.branch_id, r.total]));
      const lowStockMap = new Map(lowStockRes.rows.map((r) => [r.branch_id, Number(r.count)]));

      let totalAppointmentsToday = 0;
      let totalOpenInvoices = 0;
      let totalLowStock = 0;
      let totalRevenueScaled = 0n;

      const branches: BranchOperationalRollupView[] = branchesRes.rows.map((b) => {
        const appointmentsToday = apptMap.get(b.id) ?? 0;
        const openInvoicesCount = openInvMap.get(b.id) ?? 0;
        const revenue30d = revMap.get(b.id) ?? '0.0000';
        const lowStockVariantsCount = lowStockMap.get(b.id) ?? 0;

        totalAppointmentsToday += appointmentsToday;
        totalOpenInvoices += openInvoicesCount;
        totalLowStock += lowStockVariantsCount;
        totalRevenueScaled += this.parseDecimalToScaledInt4(revenue30d);

        return {
          branch_id: b.id,
          branch_code: b.code,
          branch_name: b.name,
          is_active: b.is_active,
          is_emergency_ready: b.is_emergency_ready,
          appointments_today: appointmentsToday,
          open_invoices_count: openInvoicesCount,
          revenue_30d: revenue30d,
          low_stock_variants_count: lowStockVariantsCount,
        };
      });

      const subRow = subRes.rows[0];
      return {
        organization: {
          id: org.id,
          name: org.name,
          slug: org.slug,
          status: org.status,
          business_type: org.business_type,
          country_code: org.country_code,
          locale: org.locale,
          timezone: org.timezone,
          currency_code: org.currency_code,
          created_at: org.created_at.toISOString(),
        },
        subscription: subRow
          ? {
              id: subRow.id,
              status: subRow.status,
              plan_code: subRow.plan_code,
              plan_name: subRow.plan_name,
              billing_interval: subRow.billing_interval,
              current_period_end: subRow.current_period_end.toISOString(),
              trial_ends_at: subRow.trial_ends_at?.toISOString() ?? null,
            }
          : null,
        utilization: {
          branches_used: Number(branchesCountRes.rows[0]?.count ?? 0),
          branches_limit: limitMap.get('limit.max_branches') ?? null,
          staff_used: Number(staffCountRes.rows[0]?.count ?? 0),
          staff_limit: limitMap.get('limit.max_staff') ?? null,
          whatsapp_channels_count: Number(waCountRes.rows[0]?.count ?? 0),
          active_webhooks_count: Number(webhookCountRes.rows[0]?.count ?? 0),
        },
        branches,
        totals: {
          appointments_today: totalAppointmentsToday,
          open_invoices_count: totalOpenInvoices,
          revenue_30d: this.formatScaledInt4ToDecimal(totalRevenueScaled),
          low_stock_variants_count: totalLowStock,
        },
      };
    });
  }

  private parseDecimalToScaledInt4(value: string): bigint {
    const trimmed = value.trim();
    const negative = trimmed.startsWith('-');
    const unsigned = negative ? trimmed.slice(1) : trimmed;
    const [wholePart = '0', fracPart = ''] = unsigned.split('.');
    const paddedFrac = fracPart.slice(0, 4).padEnd(4, '0');
    const scaled = BigInt(wholePart || '0') * 10000n + BigInt(paddedFrac || '0');
    return negative ? -scaled : scaled;
  }

  private formatScaledInt4ToDecimal(scaled: bigint): string {
    const negative = scaled < 0n;
    const abs = negative ? -scaled : scaled;
    const whole = abs / 10000n;
    const frac = (abs % 10000n).toString().padStart(4, '0');
    return `${negative ? '-' : ''}${whole.toString()}.${frac}`;
  }
}
