import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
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
  UpdateProcedureDto,
  UpdateProductCategoryDto,
  UpdateResourceDto,
  UpdateServiceDto,
  UpdateTaxRateDto,
} from './catalogs.dto';
import type {
  BreedItem,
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
  ResourceItem,
  ServiceCatalogItem,
  SpeciesItem,
  TaxRateItem,
  UnitOfMeasureItem,
} from './catalogs.types';
import {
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
  GET_RESOURCE_AVAILABILITY_SELECT_RESOURCES_SQL,
  GET_RESOURCE_AVAILABILITY_SELECT_RESOURCE_AVAILABILITIES_SQL,
  LIST_BREEDS_SELECT_BREEDS_SQL,
  LIST_CURRENCIES_SELECT_CURRENCIES_SQL,
  LIST_OBSERVATION_TYPES_SELECT_OBSERVATION_TYPES_SQL,
  LIST_PROCEDURES_SELECT_PROCEDURE_CATALOG_SQL,
  LIST_PRODUCT_CATEGORIES_SELECT_PRODUCT_CATEGORIES_SQL,
  LIST_RESOURCES_SELECT_RESOURCES_SQL,
  LIST_SERVICES_SELECT_SERVICES_SQL,
  LIST_SPECIES_SELECT_SPECIES_SQL,
  LIST_TAX_RATES_SELECT_TAX_RATES_SQL,
  LIST_UNITS_OF_MEASURE_SELECT_UNITS_OF_MEASURE_SQL,
  REPLACE_RESOURCE_AVAILABILITY_DELETE_RESOURCE_AVAILABILITIES_SQL,
  REPLACE_RESOURCE_AVAILABILITY_INSERT_RESOURCE_AVAILABILITIES_SQL,
  UPDATE_PROCEDURE_UPDATE_PROCEDURE_CATALOG_SQL,
  UPDATE_PRODUCT_CATEGORY_UPDATE_PRODUCT_CATEGORIES_SQL,
  UPDATE_RESOURCE_UPDATE_RESOURCES_SQL,
  UPDATE_SERVICE_UPDATE_SERVICES_SQL,
  UPDATE_TAX_RATE_UPDATE_TAX_RATES_SQL,
} from './catalogs.queries';

/**
 * Layanan Katalog Referensi Master (Modul 4 — global baca-saja, hibrida RLS, & tenant-owned).
 */
@Injectable()
export class CatalogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // === Katalog Global Baca-Saja ===

  async listSpecies(): Promise<SpeciesItem[]> {
    const res = await this.prisma.queryGlobal<SpeciesItem>(LIST_SPECIES_SELECT_SPECIES_SQL);
    return res.rows;
  }

  async listBreeds(speciesId: string): Promise<BreedItem[]> {
    const res = await this.prisma.queryGlobal<BreedItem>(LIST_BREEDS_SELECT_BREEDS_SQL, [
      speciesId,
    ]);
    return res.rows;
  }

  async listCurrencies(): Promise<CurrencyItem[]> {
    const res = await this.prisma.queryGlobal<CurrencyItem>(LIST_CURRENCIES_SELECT_CURRENCIES_SQL);
    return res.rows;
  }

  // === Katalog Klinis Hibrida (Global + Kustom Tenant via RLS) ===

  async listDiagnoses(organizationId: string, search?: string): Promise<DiagnosisCatalogItem[]> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const q = search?.trim();
      const res = await client.query<ListDiagnosesQueryRow>(
        q
          ? `SELECT id, organization_id, code_system, code, display_name, is_active
             FROM diagnosis_catalog
             WHERE (organization_id IS NULL OR organization_id = $1)
               AND is_active = true
               AND (code ILIKE $2 OR display_name ILIKE $2)
             ORDER BY organization_id NULLS FIRST, code ASC
             LIMIT 100`
          : `SELECT id, organization_id, code_system, code, display_name, is_active
             FROM diagnosis_catalog
             WHERE (organization_id IS NULL OR organization_id = $1)
               AND is_active = true
             ORDER BY organization_id NULLS FIRST, code ASC
             LIMIT 100`,
        q ? [organizationId, `%${q}%`] : [organizationId],
      );
      return res.rows.map((r) => ({ ...r, is_global: r.organization_id === null }));
    });
  }

  async createDiagnosis(
    auth: AuthContext,
    dto: CreateDiagnosisDto,
    correlationId?: string,
  ): Promise<DiagnosisCatalogItem> {
    const organizationId = auth.organizationId as string;
    const codeSystem = dto.code_system?.trim().toUpperCase() || 'LOCAL';
    const code = dto.code.trim().toUpperCase();

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const dup = await client.query<CreateDiagnosisQueryRow>(
        CREATE_DIAGNOSIS_SELECT_DIAGNOSIS_CATALOG_SQL,
        [organizationId, codeSystem, code],
      );
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode diagnosis '${code}' (${codeSystem}) sudah ada.`,
        });
      }

      const res = await client.query<ListDiagnosesQueryRow>(
        CREATE_DIAGNOSIS_INSERT_DIAGNOSIS_CATALOG_SQL,
        [organizationId, codeSystem, code, dto.display_name.trim()],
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
    });
  }

  async listObservationTypes(organizationId: string): Promise<ObservationTypeItem[]> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<ListObservationTypesQueryRow>(
        LIST_OBSERVATION_TYPES_SELECT_OBSERVATION_TYPES_SQL,
        [organizationId],
      );
      return res.rows.map((r) => ({ ...r, is_global: r.organization_id === null }));
    });
  }

  async createObservationType(
    auth: AuthContext,
    dto: CreateObservationTypeDto,
    correlationId?: string,
  ): Promise<ObservationTypeItem> {
    const organizationId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const dup = await client.query<CreateDiagnosisQueryRow>(
        CREATE_OBSERVATION_TYPE_SELECT_OBSERVATION_TYPES_SQL,
        [organizationId, dto.code],
      );
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode tipe observasi '${dto.code}' sudah ada.`,
        });
      }

      const res = await client.query<ListObservationTypesQueryRow>(
        CREATE_OBSERVATION_TYPE_INSERT_OBSERVATION_TYPES_SQL,
        [
          organizationId,
          dto.code,
          dto.display_name.trim(),
          dto.default_unit?.trim() ?? null,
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
    });
  }

  // === Prosedur ===

  async listProcedures(organizationId: string): Promise<ProcedureCatalogItem[]> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<ProcedureCatalogItem>(
        LIST_PROCEDURES_SELECT_PROCEDURE_CATALOG_SQL,
        [organizationId],
      );
      return res.rows;
    });
  }

  async createProcedure(
    auth: AuthContext,
    dto: CreateProcedureDto,
    correlationId?: string,
  ): Promise<ProcedureCatalogItem> {
    const organizationId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const dup = await client.query<CreateDiagnosisQueryRow>(
        CREATE_PROCEDURE_SELECT_PROCEDURE_CATALOG_SQL,
        [organizationId, dto.code],
      );
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode prosedur '${dto.code}' sudah digunakan.`,
        });
      }
      const res = await client.query<ProcedureCatalogItem>(
        CREATE_PROCEDURE_INSERT_PROCEDURE_CATALOG_SQL,
        [
          organizationId,
          dto.code,
          dto.name.trim(),
          dto.category?.trim() ?? null,
          dto.default_price,
          (dto.currency_code ?? 'IDR').toUpperCase(),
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
    });
  }

  async updateProcedure(
    auth: AuthContext,
    id: string,
    dto: UpdateProcedureDto,
    correlationId?: string,
  ): Promise<ProcedureCatalogItem> {
    const organizationId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<ProcedureCatalogItem>(
        UPDATE_PROCEDURE_UPDATE_PROCEDURE_CATALOG_SQL,
        [
          id,
          organizationId,
          dto.name?.trim() ?? null,
          dto.category?.trim() ?? null,
          dto.default_price ?? null,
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
    });
  }

  // === Layanan (Services) ===

  async listServices(organizationId: string): Promise<ServiceCatalogItem[]> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<ServiceCatalogItem>(LIST_SERVICES_SELECT_SERVICES_SQL, [
        organizationId,
      ]);
      return res.rows;
    });
  }

  async createService(
    auth: AuthContext,
    dto: CreateServiceDto,
    correlationId?: string,
  ): Promise<ServiceCatalogItem> {
    const organizationId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const dup = await client.query<CreateDiagnosisQueryRow>(CREATE_SERVICE_SELECT_SERVICES_SQL, [
        organizationId,
        dto.code,
      ]);
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode layanan '${dto.code}' sudah digunakan.`,
        });
      }
      if (dto.tax_rate_id) {
        const taxRes = await client.query<CreateDiagnosisQueryRow>(
          CREATE_SERVICE_SELECT_TAX_RATES_SQL,
          [dto.tax_rate_id, organizationId],
        );
        if (!taxRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Tarif pajak tidak ditemukan pada organisasi aktif.',
          });
        }
      }

      const res = await client.query<ServiceCatalogItem>(CREATE_SERVICE_INSERT_SERVICES_SQL, [
        organizationId,
        dto.code,
        dto.name.trim(),
        dto.category,
        dto.duration_minutes,
        dto.default_price,
        (dto.currency_code ?? 'IDR').toUpperCase(),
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
    });
  }

  async updateService(
    auth: AuthContext,
    id: string,
    dto: UpdateServiceDto,
    correlationId?: string,
  ): Promise<ServiceCatalogItem> {
    const organizationId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      if (dto.tax_rate_id) {
        const taxRes = await client.query<CreateDiagnosisQueryRow>(
          CREATE_SERVICE_SELECT_TAX_RATES_SQL,
          [dto.tax_rate_id, organizationId],
        );
        if (!taxRes.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Tarif pajak tidak ditemukan pada organisasi aktif.',
          });
        }
      }

      const clearTax = dto.tax_rate_id === null;
      const res = await client.query<ServiceCatalogItem>(UPDATE_SERVICE_UPDATE_SERVICES_SQL, [
        id,
        organizationId,
        dto.name?.trim() ?? null,
        dto.category ?? null,
        dto.duration_minutes ?? null,
        dto.default_price ?? null,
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
    });
  }

  // === Sumber Daya Penjadwalan (Resources — BRANCH_SCOPED) ===

  async listResources(auth: AuthContext): Promise<ResourceItem[]> {
    const organizationId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<ResourceItem>(LIST_RESOURCES_SELECT_RESOURCES_SQL, [
        organizationId,
        branchId,
      ]);
      return res.rows;
    });
  }

  async createResource(
    auth: AuthContext,
    dto: CreateResourceDto,
    correlationId?: string,
  ): Promise<ResourceItem> {
    const organizationId = auth.organizationId as string;
    const branchId = auth.activeBranchId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const dup = await client.query<CreateDiagnosisQueryRow>(
        CREATE_RESOURCE_SELECT_RESOURCES_SQL,
        [organizationId, branchId, dto.code],
      );
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode sumber daya '${dto.code}' sudah digunakan di cabang ini.`,
        });
      }

      const res = await client.query<ResourceItem>(CREATE_RESOURCE_INSERT_RESOURCES_SQL, [
        organizationId,
        branchId,
        dto.type,
        dto.code,
        dto.name.trim(),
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
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<ResourceItem>(UPDATE_RESOURCE_UPDATE_RESOURCES_SQL, [
        id,
        organizationId,
        branchId,
        dto.name?.trim() ?? null,
        dto.is_active ?? null,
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
    }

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

  async listUnitsOfMeasure(organizationId: string): Promise<UnitOfMeasureItem[]> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<UnitOfMeasureItem>(
        LIST_UNITS_OF_MEASURE_SELECT_UNITS_OF_MEASURE_SQL,
        [organizationId],
      );
      return res.rows;
    });
  }

  async createUnitOfMeasure(
    auth: AuthContext,
    dto: CreateUnitOfMeasureDto,
    correlationId?: string,
  ): Promise<UnitOfMeasureItem> {
    const organizationId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const dup = await client.query<CreateDiagnosisQueryRow>(
        CREATE_UNIT_OF_MEASURE_SELECT_UNITS_OF_MEASURE_SQL,
        [organizationId, dto.code],
      );
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode satuan '${dto.code}' sudah digunakan.`,
        });
      }
      const res = await client.query<UnitOfMeasureItem>(
        CREATE_UNIT_OF_MEASURE_INSERT_UNITS_OF_MEASURE_SQL,
        [organizationId, dto.code, dto.name.trim(), dto.is_fractional ?? false],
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
    });
  }

  async listProductCategories(organizationId: string): Promise<ProductCategoryItem[]> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<ProductCategoryItem>(
        LIST_PRODUCT_CATEGORIES_SELECT_PRODUCT_CATEGORIES_SQL,
        [organizationId],
      );
      return res.rows;
    });
  }

  async createProductCategory(
    auth: AuthContext,
    dto: CreateProductCategoryDto,
    correlationId?: string,
  ): Promise<ProductCategoryItem> {
    const organizationId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const dup = await client.query<CreateDiagnosisQueryRow>(
        CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_SQL,
        [organizationId, dto.code],
      );
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Kode kategori '${dto.code}' sudah digunakan.`,
        });
      }
      if (dto.parent_id) {
        const parentCheck = await client.query<CreateDiagnosisQueryRow>(
          CREATE_PRODUCT_CATEGORY_SELECT_PRODUCT_CATEGORIES_2_SQL,
          [dto.parent_id, organizationId],
        );
        if (!parentCheck.rows[0]) {
          throw new DomainException({
            status: HttpStatus.NOT_FOUND,
            code: 'RESOURCE_NOT_FOUND',
            message: 'Kategori induk tidak ditemukan pada organisasi aktif.',
          });
        }
      }
      const res = await client.query<ProductCategoryItem>(
        CREATE_PRODUCT_CATEGORY_INSERT_PRODUCT_CATEGORIES_SQL,
        [organizationId, dto.parent_id ?? null, dto.code, dto.name.trim()],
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
    });
  }

  async updateProductCategory(
    auth: AuthContext,
    id: string,
    dto: UpdateProductCategoryDto,
    correlationId?: string,
  ): Promise<ProductCategoryItem> {
    const organizationId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<ProductCategoryItem>(
        UPDATE_PRODUCT_CATEGORY_UPDATE_PRODUCT_CATEGORIES_SQL,
        [id, organizationId, dto.name?.trim() ?? null, dto.is_active ?? null],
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
    });
  }

  // === Tarif Pajak (Tax Rates — Decimal String, Bertanggal Efektif) ===

  async listTaxRates(organizationId: string): Promise<TaxRateItem[]> {
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const res = await client.query<ListTaxRatesQueryRow>(LIST_TAX_RATES_SELECT_TAX_RATES_SQL, [
        organizationId,
      ]);
      return res.rows.map((r) => ({
        ...r,
        effective_from: r.effective_from.toISOString().slice(0, 10),
        effective_until: r.effective_until ? r.effective_until.toISOString().slice(0, 10) : null,
      }));
    });
  }

  async createTaxRate(
    auth: AuthContext,
    dto: CreateTaxRateDto,
    correlationId?: string,
  ): Promise<TaxRateItem> {
    const organizationId = auth.organizationId as string;
    if (dto.effective_until && dto.effective_until < dto.effective_from) {
      throw new DomainException({
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'BUSINESS_RULE_VIOLATION',
        subCode: 'INVALID_TIME_RANGE',
        message: 'Tanggal berakhir pajak harus lebih besar atau sama dengan tanggal berlaku.',
      });
    }

    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const dup = await client.query<CreateDiagnosisQueryRow>(
        CREATE_TAX_RATE_SELECT_TAX_RATES_SQL,
        [organizationId, dto.code, dto.effective_from],
      );
      if (dup.rows[0]) {
        throw new DomainException({
          status: HttpStatus.CONFLICT,
          code: 'CONFLICT',
          message: `Tarif pajak '${dto.code}' untuk tanggal ${dto.effective_from} sudah ada.`,
        });
      }

      const res = await client.query<ListTaxRatesQueryRow>(CREATE_TAX_RATE_INSERT_TAX_RATES_SQL, [
        organizationId,
        dto.code,
        dto.name.trim(),
        (dto.country_code ?? 'ID').toUpperCase(),
        dto.rate_percent,
        dto.is_inclusive ?? false,
        dto.effective_from,
        dto.effective_until ?? null,
      ]);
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
    });
  }

  async updateTaxRate(
    auth: AuthContext,
    id: string,
    dto: UpdateTaxRateDto,
    correlationId?: string,
  ): Promise<TaxRateItem> {
    const organizationId = auth.organizationId as string;
    return this.prisma.withTenantTransaction(organizationId, async (client) => {
      const clearUntil = dto.effective_until === null;
      const res = await client.query<ListTaxRatesQueryRow>(UPDATE_TAX_RATE_UPDATE_TAX_RATES_SQL, [
        id,
        organizationId,
        dto.name?.trim() ?? null,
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
    });
  }
}
