import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  CurrentAuth,
  RequireEntitlement,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import {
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
import { CatalogsService } from './catalogs.service';

@Controller()
export class CatalogsController {
  constructor(private readonly catalogs: CatalogsService) {}

  @Get('catalogs/species')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.branch.read')
  listSpecies(
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.catalogs.listSpecies({ q, page, page_size: pageSize });
  }

  @Get('catalogs/species/:speciesId/breeds')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.branch.read')
  listBreeds(
    @Param('speciesId', ParseUUIDPipe) speciesId: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.catalogs.listBreeds(speciesId, { q, page, page_size: pageSize });
  }

  @Get('catalogs/currencies')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.branch.read')
  listCurrencies() {
    return this.catalogs.listCurrencies();
  }

  @Get('catalogs/diagnoses')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.read')
  listDiagnoses(
    @CurrentAuth() auth: AuthContext,
    @Query('search') search?: string,
    @Query('q') q?: string,
    @Query('source') source?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
    @Query('include_inactive') includeInactive?: string,
  ) {
    return this.catalogs.listDiagnoses(auth.organizationId as string, search, {
      q,
      source,
      page,
      page_size: pageSize,
      include_inactive: includeInactive,
    });
  }

  @Post('catalogs/diagnoses')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.manage')
  createDiagnosis(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateDiagnosisDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.createDiagnosis(auth, dto, meta.correlationId || undefined);
  }

  @Patch('catalogs/diagnoses/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.manage')
  updateDiagnosis(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDiagnosisDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.updateDiagnosis(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('catalogs/diagnoses/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.manage')
  deleteDiagnosis(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.deleteDiagnosis(auth, id, meta.correlationId || undefined);
  }

  @Get('catalogs/observation-types')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.read')
  listObservationTypes(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
    @Query('include_inactive') includeInactive?: string,
  ) {
    return this.catalogs.listObservationTypes(auth.organizationId as string, {
      q,
      page,
      page_size: pageSize,
      include_inactive: includeInactive,
    });
  }

  @Post('catalogs/observation-types')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.manage')
  createObservationType(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateObservationTypeDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.createObservationType(auth, dto, meta.correlationId || undefined);
  }

  @Patch('catalogs/observation-types/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.manage')
  updateObservationType(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateObservationTypeDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.updateObservationType(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('catalogs/observation-types/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.manage')
  deleteObservationType(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.deleteObservationType(auth, id, meta.correlationId || undefined);
  }

  @Get('catalogs/procedures')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.read')
  listProcedures(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.catalogs.listProcedures(auth.organizationId as string, {
      q,
      category,
      page,
      page_size: pageSize,
    });
  }

  @Post('catalogs/procedures')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.manage')
  createProcedure(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateProcedureDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.createProcedure(auth, dto, meta.correlationId || undefined);
  }

  @Patch('catalogs/procedures/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.manage')
  updateProcedure(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProcedureDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.updateProcedure(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('catalogs/procedures/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.catalog.manage')
  deleteProcedure(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.deleteProcedure(auth, id, meta.correlationId || undefined);
  }

  @Get('catalogs/services')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission(['scheduling.catalog.read', 'finance.invoice.manage'])
  listServices(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('is_active') isActive?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.catalogs.listServices(auth.organizationId as string, {
      q,
      category,
      is_active: isActive,
      page,
      page_size: pageSize,
    });
  }

  @Post('catalogs/services')
  @RouteScope('ORG_WIDE')
  @RequirePermission('scheduling.catalog.manage')
  createService(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateServiceDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.createService(auth, dto, meta.correlationId || undefined);
  }

  @Patch('catalogs/services/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('scheduling.catalog.manage')
  updateService(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.updateService(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('catalogs/services/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('scheduling.catalog.manage')
  deleteService(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.deleteService(auth, id, meta.correlationId || undefined);
  }

  @Get('catalogs/resources/staff-options')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.resource.read')
  listResourceStaffOptions(@CurrentAuth() auth: AuthContext) {
    return this.catalogs.listResourceStaffOptions(auth);
  }

  @Get('catalogs/resources')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.resource.read')
  listResources(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('type') type?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.catalogs.listResources(auth, { q, type, page, page_size: pageSize });
  }

  @Post('catalogs/resources')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.resource.manage')
  createResource(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateResourceDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.createResource(auth, dto, meta.correlationId || undefined);
  }

  @Patch('catalogs/resources/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.resource.manage')
  updateResource(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateResourceDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.updateResource(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('catalogs/resources/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.resource.manage')
  deleteResource(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.deleteResource(auth, id, meta.correlationId || undefined);
  }

  @Get('resources/:id/availability')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.resource.read')
  getResourceAvailability(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.catalogs.getResourceAvailability(auth, id);
  }

  @Put('resources/:id/availability')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.resource.manage')
  replaceResourceAvailability(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceResourceAvailabilityDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.replaceResourceAvailability(
      auth,
      id,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Get('catalogs/units-of-measure')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.read')
  listUnitsOfMeasure(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.catalogs.listUnitsOfMeasure(auth.organizationId as string, {
      q,
      page,
      page_size: pageSize,
    });
  }

  @Post('catalogs/units-of-measure')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  createUnitOfMeasure(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateUnitOfMeasureDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.createUnitOfMeasure(auth, dto, meta.correlationId || undefined);
  }

  @Patch('catalogs/units-of-measure/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  updateUnitOfMeasure(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUnitOfMeasureDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.updateUnitOfMeasure(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('catalogs/units-of-measure/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  deleteUnitOfMeasure(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.deleteUnitOfMeasure(auth, id, meta.correlationId || undefined);
  }

  @Get('catalogs/product-categories')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.read')
  listProductCategories(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.catalogs.listProductCategories(auth.organizationId as string, {
      q,
      page,
      page_size: pageSize,
    });
  }

  @Post('catalogs/product-categories')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  createProductCategory(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateProductCategoryDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.createProductCategory(auth, dto, meta.correlationId || undefined);
  }

  @Patch('catalogs/product-categories/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  updateProductCategory(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductCategoryDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.updateProductCategory(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('catalogs/product-categories/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.manage')
  deleteProductCategory(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.deleteProductCategory(auth, id, meta.correlationId || undefined);
  }

  @Get('catalogs/tax-rates')
  @RouteScope('ORG_WIDE')
  @RequirePermission('finance.tax.read')
  listTaxRates(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.catalogs.listTaxRates(auth.organizationId as string, {
      q,
      page,
      page_size: pageSize,
    });
  }

  @Post('catalogs/tax-rates')
  @RouteScope('ORG_WIDE')
  @RequirePermission('finance.tax.manage')
  createTaxRate(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateTaxRateDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.createTaxRate(auth, dto, meta.correlationId || undefined);
  }

  @Patch('catalogs/tax-rates/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('finance.tax.manage')
  updateTaxRate(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaxRateDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.updateTaxRate(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('catalogs/tax-rates/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('finance.tax.manage')
  deleteTaxRate(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.deleteTaxRate(auth, id, meta.correlationId || undefined);
  }
}
