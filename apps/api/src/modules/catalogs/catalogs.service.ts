import { HttpStatus, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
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
import { getPgErrorInfo, isPgUniqueViolation } from '../../common/utils/pg-error.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RESOURCE_TYPE_CODE_PREFIX } from './catalogs.constants';
import {
  assertNonOverlappingAvailabilitySlots,
  assertValidCatalogPrice,
  assertValidRatePercent,
  assertValidRealCalendarDate,
  assertValidTrimmedText,
} from './catalogs.helpers';
import type {
  CreateDiagnosisDto,
  CreateObservationTypeDto,
  CreateProcedureDto,
  CreateProductCategoryDto,
  CreateResourceDto,
  CreateServiceDto,
  CreateTaxRateDto,
  CreateUnitOfMeasureDto,
  ReplaceResourceAvailabilityDto,
  UpdateDiagnosisDto,
  UpdateObservationTypeDto,
  UpdateProcedureDto,
  UpdateProductCategoryDto,
  UpdateResourceDto,
  UpdateServiceDto,
  UpdateTaxRateDto,
  UpdateUnitOfMeasureDto,
} from './catalogs.dto';
import type {
  ActiveStatusRow,
  BreedItem,
  CatalogDeleteResult,
  CreateDiagnosisQueryRow,
  CurrencyItem,
  DiagnosisCatalogItem,
  GetResourceAvailabilityQueryRow,
  ListDiagnosesQueryRow,
  ListObservationTypesQueryRow,
  ListTaxRatesQueryRow,
  ObservationTypeItem,
  ProcedureCatalogItem,
  ProductCategoryItem,
  ResourceAvailabilityItem,
  ResourceExistingRow,
  ResourceItem,
  ResourceStaffOptionItem,
  ServiceCatalogItem,
  ServiceExistingRow,
  SpeciesItem,
  TaxRateItem,
  UnitOfMeasureItem,
  UomExistingRow,
  UsageCheckQueryRow,
} from './catalogs.types';
import {
  CHECK_ACTIVE_ORG_MEMBER_SQL,
  CHECK_DIAGNOSIS_USAGE_SQL,
  CHECK_DUP_DIAGNOSIS_EXCLUDING_ID_SQL,
  CHECK_DUP_OBSERVATION_TYPE_EXCLUDING_ID_SQL,
  CHECK_DUP_PROCEDURE_EXCLUDING_ID_SQL,
  CHECK_DUP_PRODUCT_CATEGORY_EXCLUDING_ID_SQL,
  CHECK_DUP_RESOURCE_EXCLUDING_ID_SQL,
  CHECK_DUP_SERVICE_EXCLUDING_ID_SQL,
  CHECK_DUP_TAX_RATE_EXCLUDING_ID_SQL,
  CHECK_DUP_UOM_EXCLUDING_ID_SQL,
  CHECK_OBSERVATION_TYPE_USAGE_SQL,
  CHECK_OVERLAPPING_ACTIVE_TAX_RATE_SQL,
  CHECK_PROCEDURE_USAGE_SQL,
  CHECK_PRODUCT_CATEGORY_CYCLE_SQL,
  CHECK_PRODUCT_CATEGORY_USAGE_SQL,
  CHECK_RESOURCE_USAGE_SQL,
  CHECK_SERVICE_USAGE_SQL,
  CHECK_TAX_RATE_CODE_EXISTS_SQL,
  CHECK_TAX_RATE_USAGE_SQL,
  CHECK_UOM_FRACTIONAL_USAGE_SQL,
  CHECK_UOM_USAGE_SQL,
  CREATE_DIAGNOSIS_INSERT_DIAGNOSIS_CATALOG_SQL,
  CREATE_DIAGNOSIS_SELECT_DIAGNOSIS_CATALOG_SQL,
  CREATE_OBSERVATION_TYPE_INSERT_OBSERVATION_TYPES_SQL,
  CREATE_OBSERVATION_TYPE_SELECT_OBSERVATION_TYPES_SQL,
  CREATE_PROCEDURE_INSERT_PROCEDURE_CATALOG_SQL,
  CREATE_PROCEDURE_SELECT_PROCEDURE_CATALOG_SQL,
  CREATE_PRODUCT_CATEGORY_INSERT_PRODUCT_CATEGORIES_SQL,
  CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_2_SQL,
  CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_SQL,
  CREATE_RESOURCE_INSERT_RESOURCES_SQL,
  CREATE_RESOURCE_SELECT_RESOURCES_SQL,
  CREATE_SERVICE_INSERT_SERVICES_SQL,
  CREATE_SERVICE_SELECT_SERVICES_SQL,
  CREATE_SERVICE_SELECT_TAX_RATES_SQL,
  CREATE_TAX_RATE_INSERT_TAX_RATES_SQL,
  CREATE_TAX_RATE_SELECT_TAX_RATES_SQL,
  CREATE_UNIT_OF_MEASURE_INSERT_UNITS_OF_MEASURE_SQL,
  CREATE_UNIT_OF_MEASURE_SELECT_UNITS_OF_MEASURE_SQL,
  DELETE_DIAGNOSIS_SQL,
  DELETE_OBSERVATION_TYPE_SQL,
  DELETE_PROCEDURE_SQL,
  DELETE_PRODUCT_CATEGORY_SQL,
  DELETE_RESOURCE_SQL,
  DELETE_SERVICE_SQL,
  DELETE_TAX_RATE_SQL,
  DELETE_UNIT_OF_MEASURE_SQL,
  GET_DIAGNOSIS_BY_ID_SQL,
  GET_OBSERVATION_TYPE_BY_ID_SQL,
  GET_ORG_LOCALE_DEFAULTS_SQL,
  GET_PROCEDURE_BY_ID_SQL,
  GET_RESOURCE_AVAILABILITY_SELECT_RESOURCES_SQL,
  GET_RESOURCE_AVAILABILITY_SELECT_RESOURCE_AVAILABILITIES_SQL,
  GET_RESOURCE_BY_ID_SQL,
  GET_SERVICE_BY_ID_SQL,
  GET_SPECIES_BY_ID_SQL,
  GET_TAX_RATE_BY_ID_SQL,
  GET_UOM_BY_ID_SQL,
  LIST_ACTIVE_ORG_STAFF_OPTIONS_SQL,
  LIST_CURRENCIES_SELECT_CURRENCIES_SQL,
  REPLACE_RESOURCE_AVAILABILITY_DELETE_RESOURCE_AVAILABILITIES_SQL,
  REPLACE_RESOURCE_AVAILABILITY_INSERT_RESOURCE_AVAILABILITIES_SQL,
  UPDATE_DIAGNOSIS_SQL,
  UPDATE_OBSERVATION_TYPE_SQL,
  UPDATE_PROCEDURE_UPDATE_PROCEDURE_CATALOG_SQL,
  UPDATE_PRODUCT_CATEGORY_UPDATE_PRODUCT_CATEGORIES_SQL,
  UPDATE_RESOURCE_UPDATE_RESOURCES_SQL,
  UPDATE_SERVICE_UPDATE_SERVICES_SQL,
  UPDATE_TAX_RATE_UPDATE_TAX_RATES_SQL,
  UPDATE_UNIT_OF_MEASURE_SQL,
  buildListBreedsSql,
  buildListDiagnosesSql,
  buildListObservationTypesSql,
  buildListProceduresSql,
  buildListProductCategoriesSql,
  buildListResourcesSql,
  buildListServicesSql,
  buildListSpeciesSql,
  buildListTaxRatesSql,
  buildListUnitsOfMeasureSql,
} from './catalogs.queries';

const DIAGNOSIS_IN_USE_MESSAGE =
  'Diagnosis ini sudah tercatat pada rekam medis pasien dan tidak dapat dihapus. Nonaktifkan saja agar data historis tetap utuh.';
const OBSERVATION_TYPE_IN_USE_MESSAGE =
  'Tipe observasi ini sudah tercatat pada rekam medis pasien dan tidak dapat dihapus. Nonaktifkan saja agar data historis tetap utuh.';
const PROCEDURE_IN_USE_MESSAGE =
  'Prosedur ini sudah tercatat pada rencana perawatan atau rekam tindakan pasien dan tidak dapat dihapus. Nonaktifkan saja agar data historis tetap utuh.';
const SERVICE_IN_USE_MESSAGE =
  'Layanan ini sudah digunakan pada janji temu, pemesanan grooming, atau permintaan booking publik dan tidak dapat dihapus. Nonaktifkan saja agar data historis tetap utuh.';
const RESOURCE_IN_USE_MESSAGE =
  'Sumber daya ini sudah tercatat pada jadwal janji temu, operasi, atau grooming dan tidak dapat dihapus. Nonaktifkan saja agar data historis tetap utuh.';
const UOM_IN_USE_MESSAGE =
  'Satuan ukuran ini sudah digunakan pada varian produk atau resep obat dan tidak dapat dihapus.';
const CATEGORY_IN_USE_MESSAGE =
  'Kategori produk ini masih digunakan oleh produk atau memiliki sub-kategori dan tidak dapat dihapus. Nonaktifkan saja agar data historis tetap utuh.';
const TAX_RATE_IN_USE_MESSAGE =
  'Tarif pajak ini sudah terhubung dengan layanan, produk, atau faktur. Nonaktifkan saja agar data historis tidak terganggu.';

function isPgForeignKeyViolation(err: unknown): boolean {
  return getPgErrorInfo(err).code === '23503';
}

function throwConflict(message: string): never {
  throw new DomainException({
    status: HttpStatus.CONFLICT,
    code: 'CONFLICT',
    message,
  });
}

/**
 * Layanan Katalog Referensi Master (Modul 4 — global baca-saja, hibrida RLS, & tenant-owned).
 */
@Injectable()
export class CatalogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async resolveOrgLocaleDefaultsInTx(
    client: PoolClient,
    organizationId: string,
  ): Promise<{ currencyCode: string; countryCode: string }> {
    const res = await client.query<{ currency_code: string; country_code: string }>(
      GET_ORG_LOCALE_DEFAULTS_SQL,
      [organizationId],
    );
    return {
      currencyCode: (res.rows[0]?.currency_code || 'IDR').trim().toUpperCase(),
      countryCode: (res.rows[0]?.country_code || 'ID').trim().toUpperCase(),
    };
  }

  // === Katalog Global Baca-Saja ===

  async listSpecies(
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<SpeciesItem[] | EnvelopedPayload<SpeciesItem[]>> {
    return this.prisma.withGlobalTransaction(async (client) => {
      const clauses = ['s.is_active = true'];
      const params: unknown[] = [];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(`(s.code ILIKE $${idx} OR s.name ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<SpeciesItem>(
        client,
        buildListSpeciesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      return wrapOptionalPagination(rows, meta);
    });
  }

  async listBreeds(
    speciesId: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<BreedItem[] | EnvelopedPayload<BreedItem[]>> {
    return this.prisma.withGlobalTransaction(async (client) => {
      const spCheck = await client.query<CreateDiagnosisQueryRow>(GET_SPECIES_BY_ID_SQL, [
        speciesId,
      ]);
      if (!spCheck.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Spesies tidak ditemukan.',
        });
      }

      const clauses = ['species_id = $1', 'is_active = true'];
      const params: unknown[] = [speciesId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        clauses.push(`name ILIKE $${params.length}`);
      }

      const { rows, meta } = await queryPaginatedRows<BreedItem>(
        client,
        buildListBreedsSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 1000 },
      );
      return wrapOptionalPagination(rows, meta);
    });
  }

  async listCurrencies(): Promise<CurrencyItem[]> {
    const res = await this.prisma.queryGlobal<CurrencyItem>(LIST_CURRENCIES_SELECT_CURRENCIES_SQL);
    return res.rows;
  }

  // === Katalog Klinis Hibrida (Global + Kustom Tenant via RLS) ===

  async listDiagnoses(
    organizationId: string,
    search?: string,
    query: {
      q?: string;
      source?: string;
      page?: string;
      page_size?: string;
      include_inactive?: string;
    } = {},
  ): Promise<DiagnosisCatalogItem[] | EnvelopedPayload<DiagnosisCatalogItem[]>> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const term = (query.q ?? search)?.trim();
      const source = query.source?.trim().toUpperCase();
      const clauses: string[] = [];
      const params: unknown[] = [];

      if (source === 'GLOBAL') {
        clauses.push('organization_id IS NULL');
      } else if (source === 'CUSTOM') {
        params.push(organizationId);
        clauses.push(`organization_id = $${params.length}`);
      } else {
        params.push(organizationId);
        clauses.push(`(organization_id IS NULL OR organization_id = $${params.length})`);
      }

      if (query.include_inactive !== 'true') {
        clauses.push('is_active = true');
      }
      if (term) {
        params.push(`%${term}%`);
        const idx = params.length;
        clauses.push(`(code ILIKE $${idx} OR display_name ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<ListDiagnosesQueryRow>(
        client,
        buildListDiagnosesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 100 },
      );
      const items = rows.map((r) => ({ ...r, is_global: r.organization_id === null }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createDiagnosis(
    auth: AuthContext,
    dto: CreateDiagnosisDto,
    correlationId?: string,
  ): Promise<DiagnosisCatalogItem> {
    const organizationId = auth.organizationId as string;
    const displayName = assertValidTrimmedText(dto.display_name, 'Nama diagnosis', 2);
    const codeSystem = dto.code_system?.trim().toUpperCase() || 'LOCAL';
    const manualCode = normalizeManualCode(dto.code);

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      let code: string;
      if (manualCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CREATE_DIAGNOSIS_SELECT_DIAGNOSIS_CATALOG_SQL,
          [organizationId, codeSystem, manualCode],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode diagnosis '${manualCode}' (${codeSystem}) sudah ada.`);
        }
        code = manualCode;
      } else {
        code = await generateUniqueCodeInTx(client, {
          prefix: 'DX',
          segment: abbreviateCodeSegment(displayName, 3, 'DX'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 64,
          existsCheck: async (candidate, tx) => {
            const dup = await tx.query<CreateDiagnosisQueryRow>(
              CREATE_DIAGNOSIS_SELECT_DIAGNOSIS_CATALOG_SQL,
              [organizationId, codeSystem, candidate],
            );
            return Boolean(dup.rows[0]);
          },
        });
      }

      try {
        const res = await client.query<ListDiagnosesQueryRow>(
          CREATE_DIAGNOSIS_INSERT_DIAGNOSIS_CATALOG_SQL,
          [organizationId, codeSystem, code, displayName],
        );
        const row = res.rows[0];
        if (!row) throw new Error('Gagal menambahkan diagnosis.');

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_DIAGNOSIS_CREATED',
          resourceType: 'DiagnosisCatalog',
          resourceId: row.id,
          correlationId,
        });

        return { ...row, is_global: false };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode diagnosis '${code}' (${codeSystem}) sudah ada.`);
        }
        throw err;
      }
    });
  }

  async updateDiagnosis(
    auth: AuthContext,
    id: string,
    dto: UpdateDiagnosisDto,
    correlationId?: string,
  ): Promise<DiagnosisCatalogItem> {
    const organizationId = auth.organizationId as string;
    const trimmedDisplayName =
      dto.display_name !== undefined
        ? assertValidTrimmedText(dto.display_name, 'Nama diagnosis', 2)
        : null;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existingRes = await client.query<ListDiagnosesQueryRow>(GET_DIAGNOSIS_BY_ID_SQL, [id]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Diagnosis tidak ditemukan.',
        });
      }
      if (existing.organization_id === null) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Diagnosis standar global tidak dapat diubah.',
        });
      }

      const nextCodeSystem =
        dto.code_system !== undefined
          ? dto.code_system.trim().toUpperCase() || 'LOCAL'
          : existing.code_system;
      const nextCode =
        dto.code !== undefined ? dto.code.trim().toUpperCase() : existing.code.trim().toUpperCase();

      const dup = await client.query<CreateDiagnosisQueryRow>(
        CHECK_DUP_DIAGNOSIS_EXCLUDING_ID_SQL,
        [organizationId, nextCodeSystem ?? '', nextCode, id],
      );
      if (dup.rows[0]) {
        throwConflict(`Kode diagnosis '${nextCode}' (${nextCodeSystem ?? 'LOCAL'}) sudah ada.`);
      }

      try {
        const res = await client.query<ListDiagnosesQueryRow>(UPDATE_DIAGNOSIS_SQL, [
          id,
          organizationId,
          nextCodeSystem,
          nextCode,
          trimmedDisplayName,
          dto.is_active ?? null,
        ]);
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Diagnosis tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_DIAGNOSIS_UPDATED',
          resourceType: 'DiagnosisCatalog',
          resourceId: id,
          correlationId,
        });

        return { ...row, is_global: false };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode diagnosis '${nextCode}' (${nextCodeSystem ?? 'LOCAL'}) sudah ada.`);
        }
        throw err;
      }
    });
  }

  async deleteDiagnosis(
    auth: AuthContext,
    id: string,
    correlationId?: string,
  ): Promise<CatalogDeleteResult> {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existingRes = await client.query<ListDiagnosesQueryRow>(GET_DIAGNOSIS_BY_ID_SQL, [id]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Diagnosis tidak ditemukan.',
        });
      }
      if (existing.organization_id === null) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Diagnosis standar global tidak dapat dihapus.',
        });
      }

      const used = await client.query<UsageCheckQueryRow>(CHECK_DIAGNOSIS_USAGE_SQL, [
        id,
        organizationId,
      ]);
      if (used.rows[0]) {
        throwConflict(DIAGNOSIS_IN_USE_MESSAGE);
      }

      try {
        const delRes = await client.query<CreateDiagnosisQueryRow>(DELETE_DIAGNOSIS_SQL, [
          id,
          organizationId,
        ]);
        if (!delRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Diagnosis tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_DIAGNOSIS_DELETED',
          resourceType: 'DiagnosisCatalog',
          resourceId: id,
          correlationId,
        });

        return { deleted: true, id };
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throwConflict(DIAGNOSIS_IN_USE_MESSAGE);
        }
        throw err;
      }
    });
  }

  async listObservationTypes(
    organizationId: string,
    query: { q?: string; page?: string; page_size?: string; include_inactive?: string } = {},
  ): Promise<ObservationTypeItem[] | EnvelopedPayload<ObservationTypeItem[]>> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const clauses = ['(organization_id IS NULL OR organization_id = $1)'];
      if (query.include_inactive !== 'true') {
        clauses.push('is_active = true');
      }
      const params: unknown[] = [organizationId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(`(code ILIKE $${idx} OR display_name ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<ListObservationTypesQueryRow>(
        client,
        buildListObservationTypesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      const items = rows.map((r) => ({ ...r, is_global: r.organization_id === null }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createObservationType(
    auth: AuthContext,
    dto: CreateObservationTypeDto,
    correlationId?: string,
  ): Promise<ObservationTypeItem> {
    const organizationId = auth.organizationId as string;
    const displayName = assertValidTrimmedText(dto.display_name, 'Nama tipe observasi', 2);
    const manualCode = normalizeManualCode(dto.code);

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      let code: string;
      if (manualCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CREATE_OBSERVATION_TYPE_SELECT_OBSERVATION_TYPES_SQL,
          [organizationId, manualCode],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode tipe observasi '${manualCode}' sudah ada.`);
        }
        code = manualCode;
      } else {
        code = await generateUniqueCodeInTx(client, {
          prefix: 'OBS',
          segment: abbreviateCodeSegment(displayName, 3, 'OBS'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 64,
          existsCheck: async (candidate, tx) => {
            const dup = await tx.query<CreateDiagnosisQueryRow>(
              CREATE_OBSERVATION_TYPE_SELECT_OBSERVATION_TYPES_SQL,
              [organizationId, candidate],
            );
            return Boolean(dup.rows[0]);
          },
        });
      }

      try {
        const res = await client.query<ListObservationTypesQueryRow>(
          CREATE_OBSERVATION_TYPE_INSERT_OBSERVATION_TYPES_SQL,
          [
            organizationId,
            code,
            displayName,
            dto.default_unit?.trim() || null,
            dto.value_kind ?? 'NUMERIC',
          ],
        );
        const row = res.rows[0];
        if (!row) throw new Error('Gagal menambahkan tipe observasi.');

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_OBSERVATION_TYPE_CREATED',
          resourceType: 'ObservationType',
          resourceId: row.id,
          correlationId,
        });

        return { ...row, is_global: false };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode tipe observasi '${code}' sudah ada.`);
        }
        throw err;
      }
    });
  }

  async updateObservationType(
    auth: AuthContext,
    id: string,
    dto: UpdateObservationTypeDto,
    correlationId?: string,
  ): Promise<ObservationTypeItem> {
    const organizationId = auth.organizationId as string;
    const trimmedDisplayName =
      dto.display_name !== undefined
        ? assertValidTrimmedText(dto.display_name, 'Nama tipe observasi', 2)
        : null;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existingRes = await client.query<ListObservationTypesQueryRow>(
        GET_OBSERVATION_TYPE_BY_ID_SQL,
        [id],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Tipe observasi tidak ditemukan.',
        });
      }
      if (existing.organization_id === null) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Tipe observasi standar global tidak dapat diubah.',
        });
      }

      const nextCode = dto.code !== undefined ? dto.code.trim().toUpperCase() : null;
      if (nextCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CHECK_DUP_OBSERVATION_TYPE_EXCLUDING_ID_SQL,
          [organizationId, nextCode, id],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode tipe observasi '${nextCode}' sudah ada.`);
        }
      }

      const clearDefaultUnit = dto.default_unit === null;
      try {
        const res = await client.query<ListObservationTypesQueryRow>(UPDATE_OBSERVATION_TYPE_SQL, [
          id,
          organizationId,
          nextCode,
          trimmedDisplayName,
          clearDefaultUnit,
          dto.default_unit ? dto.default_unit.trim() : null,
          dto.value_kind ?? null,
          dto.is_active ?? null,
        ]);
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Tipe observasi tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_OBSERVATION_TYPE_UPDATED',
          resourceType: 'ObservationType',
          resourceId: id,
          correlationId,
        });

        return { ...row, is_global: false };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode tipe observasi '${nextCode ?? existing.code}' sudah ada.`);
        }
        throw err;
      }
    });
  }

  async deleteObservationType(
    auth: AuthContext,
    id: string,
    correlationId?: string,
  ): Promise<CatalogDeleteResult> {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existingRes = await client.query<ListObservationTypesQueryRow>(
        GET_OBSERVATION_TYPE_BY_ID_SQL,
        [id],
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Tipe observasi tidak ditemukan.',
        });
      }
      if (existing.organization_id === null) {
        throw new DomainException({
          status: HttpStatus.FORBIDDEN,
          code: 'FORBIDDEN',
          message: 'Tipe observasi standar global tidak dapat dihapus.',
        });
      }

      const used = await client.query<UsageCheckQueryRow>(CHECK_OBSERVATION_TYPE_USAGE_SQL, [
        id,
        organizationId,
      ]);
      if (used.rows[0]) {
        throwConflict(OBSERVATION_TYPE_IN_USE_MESSAGE);
      }

      try {
        const delRes = await client.query<CreateDiagnosisQueryRow>(DELETE_OBSERVATION_TYPE_SQL, [
          id,
          organizationId,
        ]);
        if (!delRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Tipe observasi tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_OBSERVATION_TYPE_DELETED',
          resourceType: 'ObservationType',
          resourceId: id,
          correlationId,
        });

        return { deleted: true, id };
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throwConflict(OBSERVATION_TYPE_IN_USE_MESSAGE);
        }
        throw err;
      }
    });
  }

  // === Prosedur ===

  async listProcedures(
    organizationId: string,
    query: { q?: string; category?: string; page?: string; page_size?: string } = {},
  ): Promise<ProcedureCatalogItem[] | EnvelopedPayload<ProcedureCatalogItem[]>> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const clauses = ['organization_id = $1'];
      const params: unknown[] = [organizationId];
      if (query.category?.trim() && query.category.trim().toUpperCase() !== 'ALL') {
        params.push(query.category.trim());
        clauses.push(`LOWER(COALESCE(category, '')) = LOWER($${params.length})`);
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(code ILIKE $${idx} OR name ILIKE $${idx} OR COALESCE(category, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ProcedureCatalogItem>(
        client,
        buildListProceduresSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      return wrapOptionalPagination(rows, meta);
    });
  }

  async createProcedure(
    auth: AuthContext,
    dto: CreateProcedureDto,
    correlationId?: string,
  ): Promise<ProcedureCatalogItem> {
    const organizationId = auth.organizationId as string;
    const name = assertValidTrimmedText(dto.name, 'Nama prosedur', 2);
    const defaultPrice = assertValidCatalogPrice(dto.default_price, 'Tarif prosedur');
    const manualCode = normalizeManualCode(dto.code);

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      let code: string;
      if (manualCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CREATE_PROCEDURE_SELECT_PROCEDURE_CATALOG_SQL,
          [organizationId, manualCode],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode prosedur '${manualCode}' sudah digunakan.`);
        }
        code = manualCode;
      } else {
        code = await generateUniqueCodeInTx(client, {
          prefix: 'PRC',
          segment: abbreviateCodeSegment(name, 3, 'PRC'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 64,
          existsCheck: async (candidate, tx) => {
            const dup = await tx.query<CreateDiagnosisQueryRow>(
              CREATE_PROCEDURE_SELECT_PROCEDURE_CATALOG_SQL,
              [organizationId, candidate],
            );
            return Boolean(dup.rows[0]);
          },
        });
      }

      const currencyCode = dto.currency_code?.trim()
        ? dto.currency_code.trim().toUpperCase()
        : (await this.resolveOrgLocaleDefaultsInTx(client, organizationId)).currencyCode;

      try {
        const res = await client.query<ProcedureCatalogItem>(
          CREATE_PROCEDURE_INSERT_PROCEDURE_CATALOG_SQL,
          [
            organizationId,
            code,
            name,
            dto.category?.trim() || null,
            defaultPrice,
            currencyCode,
          ],
        );
        const row = res.rows[0];
        if (!row) throw new Error('Gagal menambahkan prosedur.');

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_PROCEDURE_CREATED',
          resourceType: 'ProcedureCatalog',
          resourceId: row.id,
          correlationId,
        });
        return row;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode prosedur '${code}' sudah digunakan.`);
        }
        throw err;
      }
    });
  }

  async updateProcedure(
    auth: AuthContext,
    id: string,
    dto: UpdateProcedureDto,
    correlationId?: string,
  ): Promise<ProcedureCatalogItem> {
    const organizationId = auth.organizationId as string;
    const nextCode = dto.code !== undefined ? dto.code.trim().toUpperCase() : null;
    const trimmedName =
      dto.name !== undefined ? assertValidTrimmedText(dto.name, 'Nama prosedur', 2) : null;
    const validPrice =
      dto.default_price !== undefined
        ? assertValidCatalogPrice(dto.default_price, 'Tarif prosedur')
        : null;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      if (nextCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CHECK_DUP_PROCEDURE_EXCLUDING_ID_SQL,
          [organizationId, nextCode, id],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode prosedur '${nextCode}' sudah digunakan.`);
        }
      }

      const clearCategory = dto.category === null;
      try {
        const res = await client.query<ProcedureCatalogItem>(
          UPDATE_PROCEDURE_UPDATE_PROCEDURE_CATALOG_SQL,
          [
            id,
            organizationId,
            nextCode,
            trimmedName,
            clearCategory,
            dto.category ? dto.category.trim() : null,
            validPrice,
            dto.is_active ?? null,
          ],
        );
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Prosedur tidak ditemukan.',
          });
        }
        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_PROCEDURE_UPDATED',
          resourceType: 'ProcedureCatalog',
          resourceId: id,
          correlationId,
        });
        return row;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode prosedur '${nextCode ?? ''}' sudah digunakan.`);
        }
        throw err;
      }
    });
  }

  async deleteProcedure(
    auth: AuthContext,
    id: string,
    correlationId?: string,
  ): Promise<CatalogDeleteResult> {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existing = await client.query<CreateDiagnosisQueryRow>(GET_PROCEDURE_BY_ID_SQL, [
        id,
        organizationId,
      ]);
      if (!existing.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Prosedur tidak ditemukan.',
        });
      }

      const used = await client.query<UsageCheckQueryRow>(CHECK_PROCEDURE_USAGE_SQL, [
        id,
        organizationId,
      ]);
      if (used.rows[0]) {
        throwConflict(PROCEDURE_IN_USE_MESSAGE);
      }

      try {
        const delRes = await client.query<CreateDiagnosisQueryRow>(DELETE_PROCEDURE_SQL, [
          id,
          organizationId,
        ]);
        if (!delRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Prosedur tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_PROCEDURE_DELETED',
          resourceType: 'ProcedureCatalog',
          resourceId: id,
          correlationId,
        });
        return { deleted: true, id };
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throwConflict(PROCEDURE_IN_USE_MESSAGE);
        }
        throw err;
      }
    });
  }

  // === Layanan (Services) ===

  async listServices(
    organizationId: string,
    query: {
      q?: string;
      category?: string;
      is_active?: string;
      page?: string;
      page_size?: string;
    } = {},
  ): Promise<ServiceCatalogItem[] | EnvelopedPayload<ServiceCatalogItem[]>> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const clauses = ['s.organization_id = $1', 's.deleted_at IS NULL'];
      const params: unknown[] = [organizationId];
      if (query.category?.trim() && query.category.trim().toUpperCase() !== 'ALL') {
        params.push(query.category.trim().toUpperCase());
        clauses.push(`s.category = $${params.length}`);
      }
      if (query.is_active === 'true') {
        clauses.push('s.is_active = true');
      } else if (query.is_active === 'false') {
        clauses.push('s.is_active = false');
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(s.code ILIKE $${idx} OR s.name ILIKE $${idx} OR s.category::text ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ServiceCatalogItem>(
        client,
        buildListServicesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      return wrapOptionalPagination(rows, meta);
    });
  }

  async createService(
    auth: AuthContext,
    dto: CreateServiceDto,
    correlationId?: string,
  ): Promise<ServiceCatalogItem> {
    const organizationId = auth.organizationId as string;
    const name = assertValidTrimmedText(dto.name, 'Nama layanan', 2);
    const defaultPrice = assertValidCatalogPrice(dto.default_price, 'Tarif layanan');
    const manualCode = normalizeManualCode(dto.code);

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      let code: string;
      if (manualCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CREATE_SERVICE_SELECT_SERVICES_SQL,
          [organizationId, manualCode],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode layanan '${manualCode}' sudah digunakan.`);
        }
        code = manualCode;
      } else {
        code = await generateUniqueCodeInTx(client, {
          prefix: 'LYN',
          segment: abbreviateCodeSegment(name, 3, 'LYN'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 64,
          existsCheck: async (candidate, tx) => {
            const dup = await tx.query<CreateDiagnosisQueryRow>(
              CREATE_SERVICE_SELECT_SERVICES_SQL,
              [organizationId, candidate],
            );
            return Boolean(dup.rows[0]);
          },
        });
      }

      if (dto.tax_rate_id) {
        const taxRes = await client.query<ActiveStatusRow>(CREATE_SERVICE_SELECT_TAX_RATES_SQL, [
          dto.tax_rate_id,
          organizationId,
        ]);
        const taxRow = taxRes.rows[0];
        if (!taxRow) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Tarif pajak tidak ditemukan pada organisasi aktif.',
          });
        }
        if (!taxRow.is_active) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Tarif pajak yang dipilih berstatus nonaktif. Pilih tarif pajak yang aktif.',
          });
        }
      }

      const currencyCode = dto.currency_code?.trim()
        ? dto.currency_code.trim().toUpperCase()
        : (await this.resolveOrgLocaleDefaultsInTx(client, organizationId)).currencyCode;

      try {
        const res = await client.query<ServiceCatalogItem>(CREATE_SERVICE_INSERT_SERVICES_SQL, [
          organizationId,
          code,
          name,
          dto.category,
          dto.duration_minutes,
          defaultPrice,
          currencyCode,
          dto.tax_rate_id ?? null,
        ]);
        const row = res.rows[0];
        if (!row) throw new Error('Gagal menambahkan layanan.');

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_SERVICE_CREATED',
          resourceType: 'Service',
          resourceId: row.id,
          correlationId,
        });
        return row;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode layanan '${code}' sudah digunakan.`);
        }
        throw err;
      }
    });
  }

  async updateService(
    auth: AuthContext,
    id: string,
    dto: UpdateServiceDto,
    correlationId?: string,
  ): Promise<ServiceCatalogItem> {
    const organizationId = auth.organizationId as string;
    const nextCode = dto.code !== undefined ? dto.code.trim().toUpperCase() : null;
    const trimmedName =
      dto.name !== undefined ? assertValidTrimmedText(dto.name, 'Nama layanan', 2) : null;
    const validPrice =
      dto.default_price !== undefined
        ? assertValidCatalogPrice(dto.default_price, 'Tarif layanan')
        : null;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existingRes = await client.query<ServiceExistingRow>(GET_SERVICE_BY_ID_SQL, [
        id,
        organizationId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Layanan tidak ditemukan.',
        });
      }

      if (nextCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CHECK_DUP_SERVICE_EXCLUDING_ID_SQL,
          [organizationId, nextCode, id],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode layanan '${nextCode}' sudah digunakan.`);
        }
      }

      if (dto.tax_rate_id) {
        const taxRes = await client.query<ActiveStatusRow>(CREATE_SERVICE_SELECT_TAX_RATES_SQL, [
          dto.tax_rate_id,
          organizationId,
        ]);
        const taxRow = taxRes.rows[0];
        if (!taxRow) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Tarif pajak tidak ditemukan pada organisasi aktif.',
          });
        }
        const isKeepingExistingTaxRate = existing.tax_rate_id === dto.tax_rate_id;
        if (!taxRow.is_active && !isKeepingExistingTaxRate) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Tarif pajak yang dipilih berstatus nonaktif. Pilih tarif pajak yang aktif.',
          });
        }
      }

      const clearTax = dto.tax_rate_id === null;
      try {
        const res = await client.query<ServiceCatalogItem>(UPDATE_SERVICE_UPDATE_SERVICES_SQL, [
          id,
          organizationId,
          nextCode,
          trimmedName,
          dto.category ?? null,
          dto.duration_minutes ?? null,
          validPrice,
          clearTax,
          dto.tax_rate_id ?? null,
          dto.is_active ?? null,
        ]);
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Layanan tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_SERVICE_UPDATED',
          resourceType: 'Service',
          resourceId: id,
          correlationId,
        });
        return row;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode layanan '${nextCode ?? ''}' sudah digunakan.`);
        }
        throw err;
      }
    });
  }

  async deleteService(
    auth: AuthContext,
    id: string,
    correlationId?: string,
  ): Promise<CatalogDeleteResult> {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existing = await client.query<CreateDiagnosisQueryRow>(GET_SERVICE_BY_ID_SQL, [
        id,
        organizationId,
      ]);
      if (!existing.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Layanan tidak ditemukan.',
        });
      }

      const used = await client.query<UsageCheckQueryRow>(CHECK_SERVICE_USAGE_SQL, [
        id,
        organizationId,
      ]);
      if (used.rows[0]) {
        throwConflict(SERVICE_IN_USE_MESSAGE);
      }

      try {
        const delRes = await client.query<CreateDiagnosisQueryRow>(DELETE_SERVICE_SQL, [
          id,
          organizationId,
        ]);
        if (!delRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Layanan tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_SERVICE_DELETED',
          resourceType: 'Service',
          resourceId: id,
          correlationId,
        });
        return { deleted: true, id };
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throwConflict(SERVICE_IN_USE_MESSAGE);
        }
        throw err;
      }
    });
  }

  // === Sumber Daya Penjadwalan (Resources — BRANCH_SCOPED) ===

  async listResourceStaffOptions(auth: AuthContext): Promise<ResourceStaffOptionItem[]> {
    const organizationId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<ResourceStaffOptionItem>(LIST_ACTIVE_ORG_STAFF_OPTIONS_SQL, [
        organizationId,
        branchId,
      ]);
      return res.rows;
    });
  }

  async listResources(
    auth: AuthContext,
    query: { q?: string; type?: string; page?: string; page_size?: string } = {},
  ): Promise<ResourceItem[] | EnvelopedPayload<ResourceItem[]>> {
    const organizationId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const clauses = ['r.organization_id = $1', 'r.branch_id = $2', 'r.deleted_at IS NULL'];
      const params: unknown[] = [organizationId, branchId];
      if (query.type?.trim() && query.type.trim().toUpperCase() !== 'ALL') {
        params.push(query.type.trim().toUpperCase());
        clauses.push(`r.type::text = $${params.length}`);
      }
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(r.code ILIKE $${idx} OR r.name ILIKE $${idx} OR r.type::text ILIKE $${idx} OR COALESCE(u.full_name, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ResourceItem>(
        client,
        buildListResourcesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      return wrapOptionalPagination(rows, meta);
    });
  }

  async createResource(
    auth: AuthContext,
    dto: CreateResourceDto,
    correlationId?: string,
  ): Promise<ResourceItem> {
    const organizationId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    const name = assertValidTrimmedText(dto.name, 'Nama sumber daya', 2);
    const manualCode = normalizeManualCode(dto.code);

    if (dto.staff_user_id && dto.type !== 'STAFF') {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'VALIDATION_ERROR',
        message: 'Penautan akun staf hanya diperbolehkan untuk sumber daya bertipe Tenaga (STAFF).',
      });
    }

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      if (dto.staff_user_id) {
        const memCheck = await client.query<CreateDiagnosisQueryRow>(CHECK_ACTIVE_ORG_MEMBER_SQL, [
          organizationId,
          branchId,
          dto.staff_user_id,
        ]);
        if (!memCheck.rows[0]) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Staf yang dipilih bukan anggota aktif pada cabang ini.',
          });
        }
      }

      let code: string;
      if (manualCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CREATE_RESOURCE_SELECT_RESOURCES_SQL,
          [organizationId, branchId, manualCode],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode sumber daya '${manualCode}' sudah digunakan di cabang ini.`);
        }
        code = manualCode;
      } else {
        const typePrefix = RESOURCE_TYPE_CODE_PREFIX[dto.type] ?? 'RES';
        code = await generateUniqueCodeInTx(client, {
          prefix: typePrefix,
          segment: abbreviateCodeSegment(name, 3, typePrefix),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 64,
          existsCheck: async (candidate, tx) => {
            const dup = await tx.query<CreateDiagnosisQueryRow>(
              CREATE_RESOURCE_SELECT_RESOURCES_SQL,
              [organizationId, branchId, candidate],
            );
            return Boolean(dup.rows[0]);
          },
        });
      }

      try {
        const res = await client.query<ResourceItem>(CREATE_RESOURCE_INSERT_RESOURCES_SQL, [
          organizationId,
          branchId,
          dto.type,
          code,
          name,
          dto.staff_user_id ?? null,
        ]);
        const row = res.rows[0];
        if (!row) throw new Error('Gagal menambahkan sumber daya.');

        await this.audit.recordInTx(client, {
          organizationId,
          branchId,
          actorUserId: auth.userId,
          action: 'CATALOG_RESOURCE_CREATED',
          resourceType: 'Resource',
          resourceId: row.id,
          correlationId,
        });
        return row;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode sumber daya '${code}' sudah digunakan di cabang ini.`);
        }
        throw err;
      }
    });
  }

  async updateResource(
    auth: AuthContext,
    id: string,
    dto: UpdateResourceDto,
    correlationId?: string,
  ): Promise<ResourceItem> {
    const organizationId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    const nextCode = dto.code !== undefined ? dto.code.trim().toUpperCase() : null;
    const trimmedName =
      dto.name !== undefined ? assertValidTrimmedText(dto.name, 'Nama sumber daya', 2) : null;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existingRes = await client.query<ResourceExistingRow>(GET_RESOURCE_BY_ID_SQL, [
        id,
        organizationId,
        branchId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Sumber daya tidak ditemukan pada cabang aktif.',
        });
      }

      const nextType = dto.type ?? existing.type;
      if (dto.staff_user_id && nextType !== 'STAFF') {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message:
            'Penautan akun staf hanya diperbolehkan untuk sumber daya bertipe Tenaga (STAFF).',
        });
      }

      if (dto.staff_user_id) {
        const memCheck = await client.query<CreateDiagnosisQueryRow>(CHECK_ACTIVE_ORG_MEMBER_SQL, [
          organizationId,
          branchId,
          dto.staff_user_id,
        ]);
        if (!memCheck.rows[0]) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Staf yang dipilih bukan anggota aktif pada cabang ini.',
          });
        }
      }

      if (nextCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CHECK_DUP_RESOURCE_EXCLUDING_ID_SQL,
          [organizationId, branchId, nextCode, id],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode sumber daya '${nextCode}' sudah digunakan di cabang ini.`);
        }
      }

      const clearStaff = dto.staff_user_id === null || nextType !== 'STAFF';
      try {
        const res = await client.query<ResourceItem>(UPDATE_RESOURCE_UPDATE_RESOURCES_SQL, [
          id,
          organizationId,
          branchId,
          dto.type ?? null,
          nextCode,
          trimmedName,
          dto.is_active ?? null,
          clearStaff,
          clearStaff ? null : (dto.staff_user_id ?? null),
        ]);
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Sumber daya tidak ditemukan pada cabang aktif.',
          });
        }
        await this.audit.recordInTx(client, {
          organizationId,
          branchId,
          actorUserId: auth.userId,
          action: 'CATALOG_RESOURCE_UPDATED',
          resourceType: 'Resource',
          resourceId: id,
          correlationId,
        });
        return row;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode sumber daya '${nextCode ?? ''}' sudah digunakan di cabang ini.`);
        }
        throw err;
      }
    });
  }

  async deleteResource(
    auth: AuthContext,
    id: string,
    correlationId?: string,
  ): Promise<CatalogDeleteResult> {
    const organizationId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existing = await client.query<CreateDiagnosisQueryRow>(
        GET_RESOURCE_AVAILABILITY_SELECT_RESOURCES_SQL,
        [id, organizationId, branchId],
      );
      if (!existing.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Sumber daya tidak ditemukan pada cabang aktif.',
        });
      }

      const used = await client.query<UsageCheckQueryRow>(CHECK_RESOURCE_USAGE_SQL, [
        id,
        organizationId,
      ]);
      if (used.rows[0]) {
        throwConflict(RESOURCE_IN_USE_MESSAGE);
      }

      try {
        await client.query(REPLACE_RESOURCE_AVAILABILITY_DELETE_RESOURCE_AVAILABILITIES_SQL, [
          organizationId,
          id,
        ]);
        const delRes = await client.query<CreateDiagnosisQueryRow>(DELETE_RESOURCE_SQL, [
          id,
          organizationId,
          branchId,
        ]);
        if (!delRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Sumber daya tidak ditemukan pada cabang aktif.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          branchId,
          actorUserId: auth.userId,
          action: 'CATALOG_RESOURCE_DELETED',
          resourceType: 'Resource',
          resourceId: id,
          correlationId,
        });
        return { deleted: true, id };
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throwConflict(RESOURCE_IN_USE_MESSAGE);
        }
        throw err;
      }
    });
  }

  async getResourceAvailability(
    auth: AuthContext,
    resourceId: string,
  ): Promise<ResourceAvailabilityItem[]> {
    const organizationId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const check = await client.query<CreateDiagnosisQueryRow>(
        GET_RESOURCE_AVAILABILITY_SELECT_RESOURCES_SQL,
        [resourceId, organizationId, branchId],
      );
      if (!check.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Sumber daya tidak ditemukan pada cabang aktif.',
        });
      }

      const res = await client.query<GetResourceAvailabilityQueryRow>(
        GET_RESOURCE_AVAILABILITY_SELECT_RESOURCE_AVAILABILITIES_SQL,
        [organizationId, resourceId],
      );
      return res.rows.map((r) => ({
        ...r,
        specific_date: r.specific_date ? r.specific_date.toISOString().slice(0, 10) : null,
      }));
    });
  }

  async replaceResourceAvailability(
    auth: AuthContext,
    resourceId: string,
    dto: ReplaceResourceAvailabilityDto,
    correlationId?: string,
  ): Promise<ResourceAvailabilityItem[]> {
    const organizationId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;

    for (const s of dto.slots) {
      if (s.start_time >= s.end_time) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_TIME_RANGE',
          message: `Rentang waktu ${s.start_time}–${s.end_time} tidak valid.`,
        });
      }
      if (
        (s.day_of_week == null && !s.specific_date) ||
        (s.day_of_week != null && s.specific_date)
      ) {
        throw new DomainException({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          message: 'Setiap slot harus menentukan tepat satu: day_of_week atau specific_date.',
        });
      }
      if (s.specific_date) {
        assertValidRealCalendarDate(s.specific_date, 'Tanggal pengecualian (specific_date)');
      }
    }

    assertNonOverlappingAvailabilitySlots(dto.slots);

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const check = await client.query<CreateDiagnosisQueryRow>(
        GET_RESOURCE_AVAILABILITY_SELECT_RESOURCES_SQL,
        [resourceId, organizationId, branchId],
      );
      if (!check.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Sumber daya tidak ditemukan pada cabang aktif.',
        });
      }

      await client.query(REPLACE_RESOURCE_AVAILABILITY_DELETE_RESOURCE_AVAILABILITIES_SQL, [
        organizationId,
        resourceId,
      ]);

      for (const s of dto.slots) {
        await client.query(REPLACE_RESOURCE_AVAILABILITY_INSERT_RESOURCE_AVAILABILITIES_SQL, [
          organizationId,
          resourceId,
          s.day_of_week ?? null,
          s.specific_date ?? null,
          s.start_time,
          s.end_time,
          s.is_available,
        ]);
      }

      await this.audit.recordInTx(client, {
        organizationId,
        branchId,
        actorUserId: auth.userId,
        action: 'RESOURCE_AVAILABILITY_UPDATED',
        resourceType: 'Resource',
        resourceId,
        correlationId,
        metadata: { slot_count: dto.slots.length },
      });

      const res = await client.query<GetResourceAvailabilityQueryRow>(
        GET_RESOURCE_AVAILABILITY_SELECT_RESOURCE_AVAILABILITIES_SQL,
        [organizationId, resourceId],
      );
      return res.rows.map((r) => ({
        ...r,
        specific_date: r.specific_date ? r.specific_date.toISOString().slice(0, 10) : null,
      }));
    });
  }

  // === Satuan (UoM) & Kategori Produk ===

  async listUnitsOfMeasure(
    organizationId: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<UnitOfMeasureItem[] | EnvelopedPayload<UnitOfMeasureItem[]>> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const clauses = ['organization_id = $1'];
      const params: unknown[] = [organizationId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(`(code ILIKE $${idx} OR name ILIKE $${idx})`);
      }

      const { rows, meta } = await queryPaginatedRows<UnitOfMeasureItem>(
        client,
        buildListUnitsOfMeasureSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      return wrapOptionalPagination(rows, meta);
    });
  }

  async createUnitOfMeasure(
    auth: AuthContext,
    dto: CreateUnitOfMeasureDto,
    correlationId?: string,
  ): Promise<UnitOfMeasureItem> {
    const organizationId = auth.organizationId as string;
    const name = assertValidTrimmedText(dto.name, 'Nama satuan', 2);
    const manualCode = normalizeManualCode(dto.code);

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      let code: string;
      if (manualCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CREATE_UNIT_OF_MEASURE_SELECT_UNITS_OF_MEASURE_SQL,
          [organizationId, manualCode],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode satuan '${manualCode}' sudah digunakan.`);
        }
        code = manualCode;
      } else {
        code = await generateUniqueCodeInTx(client, {
          prefix: 'STN',
          segment: abbreviateCodeSegment(name, 3, 'STN'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 32,
          existsCheck: async (candidate, tx) => {
            const dup = await tx.query<CreateDiagnosisQueryRow>(
              CREATE_UNIT_OF_MEASURE_SELECT_UNITS_OF_MEASURE_SQL,
              [organizationId, candidate],
            );
            return Boolean(dup.rows[0]);
          },
        });
      }

      try {
        const res = await client.query<UnitOfMeasureItem>(
          CREATE_UNIT_OF_MEASURE_INSERT_UNITS_OF_MEASURE_SQL,
          [organizationId, code, name, dto.is_fractional ?? false],
        );
        const row = res.rows[0];
        if (!row) throw new Error('Gagal menambahkan satuan.');

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_UOM_CREATED',
          resourceType: 'UnitOfMeasure',
          resourceId: row.id,
          correlationId,
        });
        return row;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode satuan '${code}' sudah digunakan.`);
        }
        throw err;
      }
    });
  }

  async updateUnitOfMeasure(
    auth: AuthContext,
    id: string,
    dto: UpdateUnitOfMeasureDto,
    correlationId?: string,
  ): Promise<UnitOfMeasureItem> {
    const organizationId = auth.organizationId as string;
    const nextCode = dto.code !== undefined ? dto.code.trim().toUpperCase() : null;
    const trimmedName =
      dto.name !== undefined ? assertValidTrimmedText(dto.name, 'Nama satuan', 2) : null;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existingRes = await client.query<UomExistingRow>(GET_UOM_BY_ID_SQL, [
        id,
        organizationId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Satuan ukuran tidak ditemukan.',
        });
      }

      if (existing.is_fractional && dto.is_fractional === false) {
        const fracUsed = await client.query<UsageCheckQueryRow>(CHECK_UOM_FRACTIONAL_USAGE_SQL, [
          id,
          organizationId,
        ]);
        if (fracUsed.rows[0]) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message:
              'Satuan ini masih digunakan pada saldo stok atau resep obat bernilai pecahan (desimal) sehingga tidak dapat diubah menjadi bilangan bulat.',
          });
        }
      }

      if (nextCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(CHECK_DUP_UOM_EXCLUDING_ID_SQL, [
          organizationId,
          nextCode,
          id,
        ]);
        if (dup.rows[0]) {
          throwConflict(`Kode satuan '${nextCode}' sudah digunakan.`);
        }
      }

      try {
        const res = await client.query<UnitOfMeasureItem>(UPDATE_UNIT_OF_MEASURE_SQL, [
          id,
          organizationId,
          nextCode,
          trimmedName,
          dto.is_fractional ?? null,
        ]);
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Satuan ukuran tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_UOM_UPDATED',
          resourceType: 'UnitOfMeasure',
          resourceId: id,
          correlationId,
        });
        return row;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode satuan '${nextCode ?? ''}' sudah digunakan.`);
        }
        throw err;
      }
    });
  }

  async deleteUnitOfMeasure(
    auth: AuthContext,
    id: string,
    correlationId?: string,
  ): Promise<CatalogDeleteResult> {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existing = await client.query<UomExistingRow>(GET_UOM_BY_ID_SQL, [id, organizationId]);
      if (!existing.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Satuan ukuran tidak ditemukan.',
        });
      }

      const used = await client.query<UsageCheckQueryRow>(CHECK_UOM_USAGE_SQL, [
        id,
        organizationId,
      ]);
      if (used.rows[0]) {
        throwConflict(UOM_IN_USE_MESSAGE);
      }

      try {
        const delRes = await client.query<CreateDiagnosisQueryRow>(DELETE_UNIT_OF_MEASURE_SQL, [
          id,
          organizationId,
        ]);
        if (!delRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Satuan ukuran tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_UOM_DELETED',
          resourceType: 'UnitOfMeasure',
          resourceId: id,
          correlationId,
        });
        return { deleted: true, id };
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throwConflict(UOM_IN_USE_MESSAGE);
        }
        throw err;
      }
    });
  }

  async listProductCategories(
    organizationId: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<ProductCategoryItem[] | EnvelopedPayload<ProductCategoryItem[]>> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const clauses = ['pc.organization_id = $1', 'pc.deleted_at IS NULL'];
      const params: unknown[] = [organizationId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(pc.code ILIKE $${idx} OR pc.name ILIKE $${idx} OR COALESCE(p.name, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ProductCategoryItem>(
        client,
        buildListProductCategoriesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      return wrapOptionalPagination(rows, meta);
    });
  }

  async createProductCategory(
    auth: AuthContext,
    dto: CreateProductCategoryDto,
    correlationId?: string,
  ): Promise<ProductCategoryItem> {
    const organizationId = auth.organizationId as string;
    const name = assertValidTrimmedText(dto.name, 'Nama kategori produk', 2);
    const manualCode = normalizeManualCode(dto.code);

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      let code: string;
      if (manualCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_SQL,
          [organizationId, manualCode],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode kategori '${manualCode}' sudah digunakan.`);
        }
        code = manualCode;
      } else {
        code = await generateUniqueCodeInTx(client, {
          prefix: 'KAT',
          segment: abbreviateCodeSegment(name, 3, 'KAT'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 64,
          existsCheck: async (candidate, tx) => {
            const dup = await tx.query<CreateDiagnosisQueryRow>(
              CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_SQL,
              [organizationId, candidate],
            );
            return Boolean(dup.rows[0]);
          },
        });
      }

      if (dto.parent_id) {
        const parentCheck = await client.query<ActiveStatusRow>(
          CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_2_SQL,
          [dto.parent_id, organizationId],
        );
        const parentRow = parentCheck.rows[0];
        if (!parentRow) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kategori induk tidak ditemukan pada organisasi aktif.',
          });
        }
        if (!parentRow.is_active) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Kategori induk yang dipilih berstatus nonaktif.',
          });
        }
      }

      try {
        const res = await client.query<ProductCategoryItem>(
          CREATE_PRODUCT_CATEGORY_INSERT_PRODUCT_CATEGORIES_SQL,
          [organizationId, dto.parent_id ?? null, code, name],
        );
        const row = res.rows[0];
        if (!row) throw new Error('Gagal menambahkan kategori produk.');

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_CATEGORY_CREATED',
          resourceType: 'ProductCategory',
          resourceId: row.id,
          correlationId,
        });
        return row;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode kategori '${code}' sudah digunakan.`);
        }
        throw err;
      }
    });
  }

  async updateProductCategory(
    auth: AuthContext,
    id: string,
    dto: UpdateProductCategoryDto,
    correlationId?: string,
  ): Promise<ProductCategoryItem> {
    const organizationId = auth.organizationId as string;
    const nextCode = dto.code !== undefined ? dto.code.trim().toUpperCase() : null;
    const trimmedName =
      dto.name !== undefined ? assertValidTrimmedText(dto.name, 'Nama kategori produk', 2) : null;

    if (dto.parent_id === id) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        message: 'Kategori tidak dapat menjadikan dirinya sendiri sebagai kategori induk.',
      });
    }

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      if (nextCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CHECK_DUP_PRODUCT_CATEGORY_EXCLUDING_ID_SQL,
          [organizationId, nextCode, id],
        );
        if (dup.rows[0]) {
          throwConflict(`Kode kategori '${nextCode}' sudah digunakan.`);
        }
      }

      if (dto.parent_id) {
        const parentCheck = await client.query<ActiveStatusRow>(
          CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_2_SQL,
          [dto.parent_id, organizationId],
        );
        const parentRow = parentCheck.rows[0];
        if (!parentRow) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kategori induk tidak ditemukan pada organisasi aktif.',
          });
        }
        if (!parentRow.is_active) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Kategori induk yang dipilih berstatus nonaktif.',
          });
        }

        const cycleCheck = await client.query<CreateDiagnosisQueryRow>(
          CHECK_PRODUCT_CATEGORY_CYCLE_SQL,
          [dto.parent_id, organizationId, id],
        );
        if (cycleCheck.rows[0]) {
          throw new DomainException({
            status: HttpStatus.UNPROCESSABLE_ENTITY,
            code: 'BUSINESS_RULE_VIOLATION',
            message: 'Kategori induk tidak valid karena membentuk hierarki melingkar.',
          });
        }
      }

      const clearParent = dto.parent_id === null;
      try {
        const res = await client.query<ProductCategoryItem>(
          UPDATE_PRODUCT_CATEGORY_UPDATE_PRODUCT_CATEGORIES_SQL,
          [
            id,
            organizationId,
            nextCode,
            trimmedName,
            clearParent,
            dto.parent_id ?? null,
            dto.is_active ?? null,
          ],
        );
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kategori produk tidak ditemukan.',
          });
        }
        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_CATEGORY_UPDATED',
          resourceType: 'ProductCategory',
          resourceId: id,
          correlationId,
        });
        return row;
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Kode kategori '${nextCode ?? ''}' sudah digunakan.`);
        }
        throw err;
      }
    });
  }

  async deleteProductCategory(
    auth: AuthContext,
    id: string,
    correlationId?: string,
  ): Promise<CatalogDeleteResult> {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existing = await client.query<ActiveStatusRow>(
        CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_2_SQL,
        [id, organizationId],
      );
      if (!existing.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Kategori produk tidak ditemukan.',
        });
      }

      const used = await client.query<UsageCheckQueryRow>(CHECK_PRODUCT_CATEGORY_USAGE_SQL, [
        id,
        organizationId,
      ]);
      if (used.rows[0]) {
        throwConflict(CATEGORY_IN_USE_MESSAGE);
      }

      try {
        const delRes = await client.query<CreateDiagnosisQueryRow>(DELETE_PRODUCT_CATEGORY_SQL, [
          id,
          organizationId,
        ]);
        if (!delRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kategori produk tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_CATEGORY_DELETED',
          resourceType: 'ProductCategory',
          resourceId: id,
          correlationId,
        });
        return { deleted: true, id };
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throwConflict(CATEGORY_IN_USE_MESSAGE);
        }
        throw err;
      }
    });
  }

  // === Tarif Pajak (Tax Rates — Decimal String, Bertanggal Efektif) ===

  async listTaxRates(
    organizationId: string,
    query: { q?: string; page?: string; page_size?: string } = {},
  ): Promise<TaxRateItem[] | EnvelopedPayload<TaxRateItem[]>> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const clauses = ['organization_id = $1'];
      const params: unknown[] = [organizationId];
      if (query.q?.trim()) {
        params.push(`%${query.q.trim()}%`);
        const idx = params.length;
        clauses.push(
          `(code ILIKE $${idx} OR name ILIKE $${idx} OR COALESCE(country_code, '') ILIKE $${idx})`,
        );
      }

      const { rows, meta } = await queryPaginatedRows<ListTaxRatesQueryRow>(
        client,
        buildListTaxRatesSql(clauses.join(' AND ')),
        params,
        query.page,
        query.page_size,
        { defaultPageSize: 20, maxPageSize: 100, legacyLimit: 500 },
      );
      const items = rows.map((r) => ({
        ...r,
        effective_from: r.effective_from.toISOString().slice(0, 10),
        effective_until: r.effective_until ? r.effective_until.toISOString().slice(0, 10) : null,
      }));
      return wrapOptionalPagination(items, meta);
    });
  }

  async createTaxRate(
    auth: AuthContext,
    dto: CreateTaxRateDto,
    correlationId?: string,
  ): Promise<TaxRateItem> {
    const organizationId = auth.organizationId as string;
    const name = assertValidTrimmedText(dto.name, 'Nama tarif pajak', 2);
    const ratePercent = assertValidRatePercent(dto.rate_percent);
    assertValidRealCalendarDate(dto.effective_from, 'Tanggal mulai berlaku (effective_from)');
    if (dto.effective_until) {
      assertValidRealCalendarDate(dto.effective_until, 'Tanggal berakhir (effective_until)');
    }

    if (dto.effective_until && dto.effective_until < dto.effective_from) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_TIME_RANGE',
        message: 'Tanggal berakhir pajak harus lebih besar atau sama dengan tanggal berlaku.',
      });
    }

    const manualCode = normalizeManualCode(dto.code);
    const explicitCountryCode = dto.country_code?.trim().toUpperCase() || null;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const countryCode = (
        explicitCountryCode ??
        (await this.resolveOrgLocaleDefaultsInTx(client, organizationId)).countryCode
      ).slice(0, 8);
      let code: string;
      if (manualCode) {
        const dup = await client.query<CreateDiagnosisQueryRow>(
          CREATE_TAX_RATE_SELECT_TAX_RATES_SQL,
          [organizationId, manualCode, dto.effective_from],
        );
        if (dup.rows[0]) {
          throwConflict(
            `Tarif pajak '${manualCode}' untuk tanggal ${dto.effective_from} sudah ada.`,
          );
        }
        code = manualCode;
      } else {
        code = await generateUniqueCodeInTx(client, {
          prefix: 'PJK',
          segment: abbreviateCodeSegment(name, 3, 'PJK'),
          padLength: 3,
          alwaysIncludeSequence: true,
          maxCodeLength: 64,
          existsCheck: async (candidate, tx) => {
            const dup = await tx.query<CreateDiagnosisQueryRow>(CHECK_TAX_RATE_CODE_EXISTS_SQL, [
              organizationId,
              candidate,
            ]);
            return Boolean(dup.rows[0]);
          },
        });
      }

      const overlap = await client.query<CreateDiagnosisQueryRow>(
        CHECK_OVERLAPPING_ACTIVE_TAX_RATE_SQL,
        [organizationId, code, dto.effective_from, dto.effective_until ?? null, null],
      );
      if (overlap.rows[0]) {
        throwConflict(
          `Tarif pajak aktif dengan kode '${code}' memiliki rentang tanggal berlaku yang bertumpuk dengan entri lain.`,
        );
      }

      try {
        const res = await client.query<ListTaxRatesQueryRow>(
          CREATE_TAX_RATE_INSERT_TAX_RATES_SQL,
          [
            organizationId,
            code,
            name,
            countryCode,
            ratePercent,
            dto.is_inclusive ?? false,
            dto.effective_from,
            dto.effective_until ?? null,
          ],
        );
        const row = res.rows[0];
        if (!row) throw new Error('Gagal menambahkan tarif pajak.');

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_TAX_RATE_CREATED',
          resourceType: 'TaxRate',
          resourceId: row.id,
          correlationId,
        });

        return {
          ...row,
          effective_from: row.effective_from.toISOString().slice(0, 10),
          effective_until: row.effective_until
            ? row.effective_until.toISOString().slice(0, 10)
            : null,
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Tarif pajak '${code}' untuk tanggal ${dto.effective_from} sudah ada.`);
        }
        throw err;
      }
    });
  }

  async updateTaxRate(
    auth: AuthContext,
    id: string,
    dto: UpdateTaxRateDto,
    correlationId?: string,
  ): Promise<TaxRateItem> {
    const organizationId = auth.organizationId as string;
    const trimmedName =
      dto.name !== undefined ? assertValidTrimmedText(dto.name, 'Nama tarif pajak', 2) : null;
    const validRatePercent =
      dto.rate_percent !== undefined ? assertValidRatePercent(dto.rate_percent) : null;
    if (dto.effective_from !== undefined) {
      assertValidRealCalendarDate(dto.effective_from, 'Tanggal mulai berlaku (effective_from)');
    }
    if (dto.effective_until) {
      assertValidRealCalendarDate(dto.effective_until, 'Tanggal berakhir (effective_until)');
    }

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existingRes = await client.query<ListTaxRatesQueryRow>(GET_TAX_RATE_BY_ID_SQL, [
        id,
        organizationId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Tarif pajak tidak ditemukan.',
        });
      }

      const nextCode =
        dto.code !== undefined ? dto.code.trim().toUpperCase() : existing.code.trim().toUpperCase();
      const nextFrom = dto.effective_from ?? existing.effective_from.toISOString().slice(0, 10);
      const nextUntil =
        dto.effective_until === null
          ? null
          : (dto.effective_until ??
            (existing.effective_until ? existing.effective_until.toISOString().slice(0, 10) : null));
      const nextIsActive = dto.is_active ?? existing.is_active;

      if (nextUntil && nextUntil < nextFrom) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'BUSINESS_RULE_VIOLATION',
          subCode: 'INVALID_TIME_RANGE',
          message: 'Tanggal berakhir pajak harus lebih besar atau sama dengan tanggal berlaku.',
        });
      }

      const dup = await client.query<CreateDiagnosisQueryRow>(
        CHECK_DUP_TAX_RATE_EXCLUDING_ID_SQL,
        [organizationId, nextCode, nextFrom, id],
      );
      if (dup.rows[0]) {
        throwConflict(`Tarif pajak '${nextCode}' untuk tanggal ${nextFrom} sudah ada.`);
      }

      if (nextIsActive) {
        const overlap = await client.query<CreateDiagnosisQueryRow>(
          CHECK_OVERLAPPING_ACTIVE_TAX_RATE_SQL,
          [organizationId, nextCode, nextFrom, nextUntil, id],
        );
        if (overlap.rows[0]) {
          throwConflict(
            `Tarif pajak aktif dengan kode '${nextCode}' memiliki rentang tanggal berlaku yang bertumpuk dengan entri lain.`,
          );
        }
      }

      const nextCountryCode =
        dto.country_code && dto.country_code.trim().length > 0
          ? dto.country_code.trim().toUpperCase()
          : null;
      const clearUntil = dto.effective_until === null;
      try {
        const res = await client.query<ListTaxRatesQueryRow>(UPDATE_TAX_RATE_UPDATE_TAX_RATES_SQL, [
          id,
          organizationId,
          dto.code !== undefined ? nextCode : null,
          trimmedName,
          nextCountryCode,
          validRatePercent,
          dto.is_inclusive ?? null,
          dto.effective_from ?? null,
          clearUntil,
          dto.effective_until ?? null,
          dto.is_active ?? null,
        ]);
        const row = res.rows[0];
        if (!row) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Tarif pajak tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_TAX_RATE_UPDATED',
          resourceType: 'TaxRate',
          resourceId: id,
          correlationId,
        });

        return {
          ...row,
          effective_from: row.effective_from.toISOString().slice(0, 10),
          effective_until: row.effective_until
            ? row.effective_until.toISOString().slice(0, 10)
            : null,
        };
      } catch (err) {
        if (isPgUniqueViolation(err)) {
          throwConflict(`Tarif pajak '${nextCode}' untuk tanggal ${nextFrom} sudah ada.`);
        }
        throw err;
      }
    });
  }

  async deleteTaxRate(
    auth: AuthContext,
    id: string,
    correlationId?: string,
  ): Promise<CatalogDeleteResult> {
    const organizationId = auth.organizationId as string;

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const existing = await client.query<ListTaxRatesQueryRow>(GET_TAX_RATE_BY_ID_SQL, [
        id,
        organizationId,
      ]);
      if (!existing.rows[0]) {
        throw new DomainException({
          status: HttpStatus.NOT_FOUND,
          code: 'RESOURCE_NOT_FOUND',
          message: 'Tarif pajak tidak ditemukan.',
        });
      }

      const used = await client.query<UsageCheckQueryRow>(CHECK_TAX_RATE_USAGE_SQL, [
        id,
        organizationId,
      ]);
      if (used.rows[0]) {
        throwConflict(TAX_RATE_IN_USE_MESSAGE);
      }

      try {
        const delRes = await client.query<CreateDiagnosisQueryRow>(DELETE_TAX_RATE_SQL, [
          id,
          organizationId,
        ]);
        if (!delRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Tarif pajak tidak ditemukan.',
          });
        }

        await this.audit.recordInTx(client, {
          organizationId,
          actorUserId: auth.userId,
          action: 'CATALOG_TAX_RATE_DELETED',
          resourceType: 'TaxRate',
          resourceId: id,
          correlationId,
        });
        return { deleted: true, id };
      } catch (err) {
        if (isPgForeignKeyViolation(err)) {
          throwConflict(TAX_RATE_IN_USE_MESSAGE);
        }
        throw err;
      }
    });
  }
}
