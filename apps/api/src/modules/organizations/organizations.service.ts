import { HttpStatus, Injectable } from '@nestjs/common';
import {
  getOrganizationCreationStatus,
} from '../../common/auth/account-policy';
import { AuthCacheService } from '../../common/auth/auth-cache.service';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  buildPaginationMeta,
  parsePaginationQuery,
  queryPaginatedRows,
  wrapOptionalPagination,
} from '../../common/http/pagination.util';
import {
  abbreviateCodeSegment,
  generateUniqueCodeInTx,
  normalizeManualCode,
} from '../../common/utils/code-generator.util';
import { isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CLINICAL_OWNER_RESOURCE_TYPES } from '../files/files.constants';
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
  UpdateOrganizationLogoDto,
} from './organizations.dto';
import {
  ALLOWED_ORG_LOGO_MIMES,
  assertValidCoordinates,
  assertValidCurrencyCodeWithCatalog,
  assertValidIanaTimezone,
  assertValidIsoCalendarDate,
  assertValidLocale,
  assertValidNpwp,
  assertValidPhoneNumber,
  assertValidTrimmedName,
} from './organizations.validators';
import {
  CHECK_ORG_HAS_TRANSACTIONS_SQL,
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
  SELECT_ACTIVE_CURRENCIES_SQL,
  SELECT_FILE_ASSET_LOCK_STATUS_SQL,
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
  UPDATE_ORGANIZATION_LOGO_SQL,
  UPSERT_PRIMARY_BRANCH_SQL,
  buildListBranchesSql,
  buildListDepartmentsSql,
  buildListHolidaysSql,
} from './organizations.queries';
import type {
  BranchOperationalRollupView,
  CheckOrgTransactionsRow,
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
  UpdateOrganizationLogoRow,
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
    const rawCurrencyCode = (dto.currency_code ?? 'IDR').toUpperCase();
    const defaultBranchName = dto.default_branch_name?.trim() || 'Cabang Utama';

    return this.prisma.withGlobalTransaction(async (client) => {
      const curRes = await client.query<{ code: string }>(SELECT_ACTIVE_CURRENCIES_SQL);
      const dbCurrencySet = new Set(curRes.rows.map((r) => r.code.trim().toUpperCase()));
      const currencyCode = assertValidCurrencyCodeWithCatalog(rawCurrencyCode, dbCurrencySet);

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
        logo_file_asset_id: row.logo_file_asset_id ?? null,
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
    const nextName =
      dto.name !== undefined ? assertValidTrimmedName(dto.name, 'Nama bisnis', 'name') : null;
    const nextLocale = dto.locale !== undefined ? assertValidLocale(dto.locale) : null;
    const nextTimezone = dto.timezone !== undefined ? assertValidIanaTimezone(dto.timezone) : null;

    await this.prisma.withTenantTransaction(organizationId, async (client) => {
      let nextCurrency: string | null = null;
      if (dto.currency_code !== undefined) {
        const curRes = await client.query<{ code: string }>(SELECT_ACTIVE_CURRENCIES_SQL);
        const dbCurrencySet = new Set(curRes.rows.map((r) => r.code.trim().toUpperCase()));
        nextCurrency = assertValidCurrencyCodeWithCatalog(dto.currency_code, dbCurrencySet);
      }

      const existingRes = await client.query<GetCurrentOrganizationQueryRow>(
        GET_CURRENT_ORGANIZATION_SELECT_ORGANIZATIONS_SQL,
        [organizationId],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Organisasi tidak ditemukan.',
        });
      }

      if (nextCurrency && nextCurrency !== existing.currency_code.toUpperCase()) {
        const txCheck = await client.query<CheckOrgTransactionsRow>(
          CHECK_ORG_HAS_TRANSACTIONS_SQL,
          [organizationId],
        );
        if (txCheck.rows[0]?.has_transactions) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Mata uang bisnis tidak dapat diubah karena sudah terdapat faktur atau pembayaran yang tercatat.',
            details: [
              {
                code: 'CURRENCY_LOCKED_BY_TRANSACTIONS',
                field: 'currency_code',
                message: 'Mata uang terkunci setelah transaksi keuangan pertama tercatat.',
              },
            ],
          });
        }
      }

      const effectiveTaxRegistered =
        dto.is_tax_registered !== undefined
          ? dto.is_tax_registered
          : Boolean(existing.is_tax_registered);

      const clearTaxNo =
        dto.tax_registration_no === null ||
        (dto.is_tax_registered === false && dto.tax_registration_no === undefined) ||
        (typeof dto.tax_registration_no === 'string' && dto.tax_registration_no.trim() === '');

      const candidateTaxNo = clearTaxNo
        ? null
        : typeof dto.tax_registration_no === 'string'
          ? dto.tax_registration_no.trim()
          : (existing.tax_registration_no ?? null);

      const validatedTaxNo = effectiveTaxRegistered ? assertValidNpwp(candidateTaxNo) : null;

      await client.query(UPDATE_CURRENT_ORGANIZATION_UPDATE_ORGANIZATIONS_SQL, [
        organizationId,
        nextName,
        nextLocale,
        nextTimezone,
        nextCurrency,
      ]);

      await client.query(UPDATE_CURRENT_ORGANIZATION_UPDATE_ORGANIZATION_LOCALIZATIONS_SQL, [
        organizationId,
        nextLocale,
        nextTimezone,
        nextCurrency,
        dto.blind_stock_opname ?? null,
        dto.is_tax_registered ?? null,
        !effectiveTaxRegistered || clearTaxNo,
        effectiveTaxRegistered ? validatedTaxNo : null,
      ]);

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'ORGANIZATION_UPDATED',
        resourceType: 'Organization',
        resourceId: organizationId,
        correlationId,
        metadata: {
          ...(nextTimezone ? { timezone: nextTimezone } : {}),
          ...(nextCurrency ? { currency_code: nextCurrency } : {}),
          ...(nextLocale ? { locale: nextLocale } : {}),
        },
      });
    });

    return this.getCurrentOrganization(organizationId);
  }

  async updateOrganizationLogo(
    auth: AuthContext,
    dto: UpdateOrganizationLogoDto,
    correlationId?: string,
  ): Promise<{ logo_file_asset_id: string | null }> {
    const organizationId = auth.organizationId as string;
    const nextFileId = dto.file_asset_id ?? null;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      if (nextFileId) {
        const file = await this.filesService.assertReadyFileOwnedByOrg(
          client,
          organizationId,
          nextFileId,
        );
        if (
          file.owner_resource_type !== 'ORGANIZATION' ||
          file.owner_resource_id !== organizationId
        ) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
            message: 'Berkas logo harus diunggah khusus sebagai aset logo organisasi aktif.',
            details: [
              {
                code: 'INVALID_LOGO_ASSET',
                field: 'file_asset_id',
                message: 'Berkas yang dipilih bukan merupakan aset logo milik organisasi aktif.',
              },
            ],
          });
        }
        if (!ALLOWED_ORG_LOGO_MIMES.has(file.mime_type.trim().toLowerCase())) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
            message: 'Logo bisnis harus berupa gambar PNG, JPEG, atau WEBP.',
          });
        }
      }

      const res = await client.query<UpdateOrganizationLogoRow>(UPDATE_ORGANIZATION_LOGO_SQL, [
        organizationId,
        nextFileId,
      ]);
      const updated = res.rows[0];
      if (!updated) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Organisasi tidak ditemukan.',
        });
      }

      await this.audit.recordInTx(client, {
        organizationId,
        actorUserId: auth.userId,
        action: 'ORGANIZATION_LOGO_UPDATED',
        resourceType: 'Organization',
        resourceId: organizationId,
        correlationId,
        metadata: { logo_file_asset_id: updated.logo_file_asset_id },
      });

      return { logo_file_asset_id: updated.logo_file_asset_id ?? null };
    });
  }

  async listBranches(
    auth: AuthContext,
    query: { q?: string; is_active?: string; page?: string; page_size?: string } = {},
  ) {
    const organizationId = auth.organizationId as string;
    const pag = parsePaginationQuery(query.page, query.page_size, {
      defaultPageSize: 20,
      maxPageSize: 100,
    });
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const filterByExplicit = auth.branchScopeMode === 'EXPLICIT';
      if (filterByExplicit && auth.allowedBranchIds.length === 0) {
        return wrapOptionalPagination(
          [],
          pag.requested ? buildPaginationMeta(pag.page, pag.pageSize, 0) : null,
        );
      }

      const clauses = ['b.organization_id = $1::uuid', 'b.deleted_at IS NULL'];
      const params: unknown[] = [organizationId];
      if (filterByExplicit) {
        params.push(auth.allowedBranchIds);
        clauses.push(`b.id = ANY($${params.length}::uuid[])`);
      }
      if (query.is_active === 'true' || query.is_active === 'false') {
        params.push(query.is_active === 'true');
        clauses.push(`b.is_active = $${params.length}`);
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(b.code ILIKE $${idx} OR b.name ILIKE $${idx} OR COALESCE(b.address, '') ILIKE $${idx} OR COALESCE(b.phone, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ListBranchesQueryRow>(
        client,
        buildListBranchesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );

      const items = rows.map((b) => ({
        ...b,
        created_at: b.created_at.toISOString(),
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createBranch(auth: AuthContext, dto: CreateBranchDto, correlationId?: string) {
    if (dto.is_primary === true && auth.branchScopeMode === 'EXPLICIT') {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message:
          'Hanya pengguna dengan akses seluruh cabang (ALL_BRANCHES) yang dapat menetapkan cabang utama bisnis.',
      });
    }
    const organizationId = auth.organizationId as string;
    const trimmedName = assertValidTrimmedName(dto.name, 'Nama cabang', 'name');
    assertValidCoordinates(dto.latitude, dto.longitude);
    const validatedTimezone =
      dto.timezone !== undefined && dto.timezone.trim() !== ''
        ? assertValidIanaTimezone(dto.timezone)
        : null;
    const validatedPhone =
      dto.phone !== undefined && dto.phone.trim() !== ''
        ? assertValidPhoneNumber(dto.phone, 'phone', 'Nomor telepon cabang')
        : null;
    const validatedEmergencyPhone =
      dto.emergency_phone !== undefined &&
      dto.emergency_phone !== null &&
      dto.emergency_phone.trim() !== ''
        ? assertValidPhoneNumber(dto.emergency_phone, 'emergency_phone', 'Nomor telepon darurat')
        : null;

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

      const manualCode = normalizeManualCode(dto.code);
      let finalCode: string;
      if (manualCode) {
        const dup = await client.query<CreateOrganizationQueryRow>(
          CREATE_BRANCH_SELECT_BRANCHES_2_SQL,
          [organizationId, manualCode],
        );
        if (dup.rows[0]) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode cabang '${manualCode}' sudah digunakan.`,
          });
        }
        finalCode = manualCode;
      } else {
        finalCode = await generateUniqueCodeInTx(client, {
          prefix: 'CBG',
          segment: abbreviateCodeSegment(dto.name, 3, 'UTG'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 32,
          existsCheck: async (candidate, tx) => {
            const existsRes = await tx.query<CreateOrganizationQueryRow>(
              CREATE_BRANCH_SELECT_BRANCHES_2_SQL,
              [organizationId, candidate],
            );
            return Boolean(existsRes.rows[0]);
          },
        });
      }

      let branch: CreateBranchQueryRow3 | undefined;
      try {
        const res = await client.query<CreateBranchQueryRow3>(CREATE_BRANCH_INSERT_BRANCHES_SQL, [
          organizationId,
          finalCode,
          trimmedName,
          dto.address?.trim() || null,
          validatedPhone,
          dto.latitude?.trim() || null,
          dto.longitude?.trim() || null,
          dto.province_code?.trim() || null,
          dto.city_code?.trim() || null,
          dto.district_code?.trim() || null,
          dto.village_code?.trim() || null,
          validatedTimezone,
          dto.is_24_hours ?? false,
          dto.is_emergency_ready ?? false,
          validatedEmergencyPhone,
          dto.is_public_listed ?? false,
          dto.postal_code?.trim() || null,
          dto.biteship_area_id?.trim() || null,
          dto.max_daily_grooming_bookings ?? null,
        ]);
        branch = res.rows[0];
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throw new DomainException({
            status: HttpStatus.CONFLICT,
            code: 'CONFLICT',
            message: `Kode cabang '${finalCode}' sudah digunakan.`,
          });
        }
        throw err;
      }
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
    if (dto.is_primary === true && auth.branchScopeMode === 'EXPLICIT') {
      throw new DomainException({
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
        subCode: 'BRANCH_SCOPE_MISMATCH',
        message:
          'Hanya pengguna dengan akses seluruh cabang (ALL_BRANCHES) yang dapat menetapkan cabang utama bisnis.',
      });
    }
    const organizationId = auth.organizationId as string;
    const validatedName =
      dto.name !== undefined ? assertValidTrimmedName(dto.name, 'Nama cabang', 'name') : null;
    assertValidCoordinates(dto.latitude, dto.longitude);
    const validatedTimezone =
      dto.timezone !== undefined && dto.timezone.trim() !== ''
        ? assertValidIanaTimezone(dto.timezone)
        : null;

    const hasAddress = dto.address !== undefined;
    const nextAddress =
      dto.address === null || dto.address === undefined ? null : dto.address.trim() || null;

    const hasPhone = dto.phone !== undefined;
    const nextPhone =
      dto.phone === null || dto.phone === undefined || dto.phone.trim() === ''
        ? null
        : assertValidPhoneNumber(dto.phone, 'phone', 'Nomor telepon cabang');

    const hasEmergencyPhone = dto.emergency_phone !== undefined;
    const nextEmergencyPhone =
      dto.emergency_phone === null ||
      dto.emergency_phone === undefined ||
      dto.emergency_phone.trim() === ''
        ? null
        : assertValidPhoneNumber(dto.emergency_phone, 'emergency_phone', 'Nomor telepon darurat');

    const hasLatitude = dto.latitude !== undefined;
    const nextLatitude =
      dto.latitude === null || dto.latitude === undefined || dto.latitude.trim() === ''
        ? null
        : dto.latitude.trim();

    const hasLongitude = dto.longitude !== undefined;
    const nextLongitude =
      dto.longitude === null || dto.longitude === undefined || dto.longitude.trim() === ''
        ? null
        : dto.longitude.trim();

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
        validatedName,
        nextAddress,
        nextPhone,
        nextLatitude,
        nextLongitude,
        validatedTimezone,
        dto.is_24_hours ?? null,
        dto.is_emergency_ready ?? null,
        nextEmergencyPhone,
        nextIsPublicListed,
        effectiveIsActive,
        dto.province_code?.trim() ?? null,
        dto.city_code?.trim() ?? null,
        dto.district_code?.trim() ?? null,
        dto.village_code?.trim() ?? null,
        dto.postal_code?.trim() ?? null,
        dto.biteship_area_id?.trim() ?? null,
        dto.max_daily_grooming_bookings !== undefined,
        dto.max_daily_grooming_bookings ?? null,
        hasAddress,
        hasPhone,
        hasLatitude,
        hasLongitude,
        hasEmergencyPhone,
      ]);

      await client.query(SYNC_BRANCH_LOCATION_TO_PUBLIC_PROFILE_SQL, [
        organizationId,
        branchId,
        validatedName,
        nextAddress,
        nextPhone,
        dto.province_code?.trim() ?? null,
        dto.city_code?.trim() ?? null,
        dto.district_code?.trim() ?? null,
        dto.village_code?.trim() ?? null,
        dto.postal_code?.trim() ?? null,
        dto.biteship_area_id?.trim() ?? null,
        nextLatitude,
        nextLongitude,
        dto.is_24_hours ?? null,
        dto.is_emergency_ready ?? null,
        nextIsPublicListed,
        hasAddress,
        hasPhone,
        hasLatitude,
        hasLongitude,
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
        ...(dto.is_active !== undefined || dto.is_primary
          ? [
              this.cache.invalidateBranchActive(organizationId, branchId),
              this.cache.invalidateOrgMembersAuthz(organizationId),
            ]
          : []),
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
        const file = await this.filesService.assertReadyFileOwnedByOrg(
          client,
          organizationId,
          dto.file_asset_id,
        );
        const lockRes = await client.query<{ is_locked_by_finalized_record: boolean }>(
          SELECT_FILE_ASSET_LOCK_STATUS_SQL,
          [dto.file_asset_id, organizationId],
        );
        const isLockedClinical = Boolean(lockRes.rows[0]?.is_locked_by_finalized_record);
        const ownerType = file.owner_resource_type.trim().toUpperCase();
        if (
          ownerType !== 'BRANCH' ||
          file.owner_resource_id !== branchId ||
          CLINICAL_OWNER_RESOURCE_TYPES.has(ownerType) ||
          isLockedClinical
        ) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
            message:
              'Berkas QRIS statis harus diunggah khusus sebagai aset non-klinis milik cabang ini.',
            details: [
              {
                code: 'INVALID_STATIC_QRIS_ASSET',
                field: 'file_asset_id',
                message: 'Berkas yang dipilih bukan merupakan aset gambar milik cabang aktif.',
              },
            ],
          });
        }
        if (!ALLOWED_ORG_LOGO_MIMES.has(file.mime_type.trim().toLowerCase())) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
            message: 'Gambar QRIS statis cabang harus berformat PNG, JPEG, atau WEBP.',
          });
        }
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

  async listHolidays(
    organizationId: string,
    branchId: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ) {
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

      const clauses = ['organization_id = $1', 'branch_id = $2'];
      const params: unknown[] = [organizationId, branchId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(`(name ILIKE $${idx} OR holiday_date::text ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<ListHolidaysQueryRow>(
        client,
        buildListHolidaysSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      const items = rows.map((h) => ({
        ...h,
        holiday_date: h.holiday_date.toISOString().slice(0, 10),
      }));
      return wrapOptionalPagination(items, meta);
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
    const validatedDate = assertValidIsoCalendarDate(dto.holiday_date, 'holiday_date');
    const validatedName = assertValidTrimmedName(dto.name, 'Nama hari libur', 'name');
    const openTime = isClosed ? null : (dto.open_time?.trim() ?? null);
    const closeTime = isClosed ? null : (dto.close_time?.trim() ?? null);

    if (!isClosed && (!openTime || !closeTime || openTime >= closeTime)) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_TIME_RANGE',
        message: 'Jika buka dengan jam khusus, jam buka dan jam tutup wajib diisi (jam buka < jam tutup).',
      });
    }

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
          validatedDate,
          validatedName,
          isClosed,
          openTime,
          closeTime,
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

  async listDepartments(
    organizationId: string,
    branchId: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ) {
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

      const clauses = ['organization_id = $1', 'branch_id = $2', 'deleted_at IS NULL'];
      const params: unknown[] = [organizationId, branchId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(`(code ILIKE $${idx} OR name ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<ListDepartmentsQueryRow>(
        client,
        buildListDepartmentsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      return wrapOptionalPagination(rows, meta);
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
          logo_file_asset_id: org.logo_file_asset_id ?? null,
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
