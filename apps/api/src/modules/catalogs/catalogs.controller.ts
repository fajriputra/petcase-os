import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentAuth, RequirePermission, RouteScope } from '../../common/auth/auth.decorators';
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
  UpdateProcedureDto,
  UpdateProductCategoryDto,
  UpdateResourceDto,
  UpdateServiceDto,
  UpdateTaxRateDto,
} from './catalogs.dto';
import { CatalogsService } from './catalogs.service';

@Controller()
export class CatalogsController {
  constructor(private readonly catalogs: CatalogsService) {}

  @Get('catalogs/species')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.branch.read')
  listSpecies() {
    return this.catalogs.listSpecies();
  }

  @Get('catalogs/species/:speciesId/breeds')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.branch.read')
  listBreeds(@Param('speciesId', ParseUUIDPipe) speciesId: string) {
    return this.catalogs.listBreeds(speciesId);
  }

  @Get('catalogs/currencies')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.branch.read')
  listCurrencies() {
    return this.catalogs.listCurrencies();
  }

  @Get('catalogs/diagnoses')
  @RouteScope('ORG_WIDE')
  @RequirePermission('clinical.catalog.read')
  listDiagnoses(@CurrentAuth() auth: AuthContext, @Query('search') search?: string) {
    return this.catalogs.listDiagnoses(auth.organizationId as string, search);
  }

  @Post('catalogs/diagnoses')
  @RouteScope('ORG_WIDE')
  @RequirePermission('clinical.catalog.manage')
  createDiagnosis(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateDiagnosisDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.createDiagnosis(auth, dto, meta.correlationId || undefined);
  }

  @Get('catalogs/observation-types')
  @RouteScope('ORG_WIDE')
  @RequirePermission('clinical.catalog.read')
  listObservationTypes(@CurrentAuth() auth: AuthContext) {
    return this.catalogs.listObservationTypes(auth.organizationId as string);
  }

  @Post('catalogs/observation-types')
  @RouteScope('ORG_WIDE')
  @RequirePermission('clinical.catalog.manage')
  createObservationType(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateObservationTypeDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.createObservationType(auth, dto, meta.correlationId || undefined);
  }

  @Get('catalogs/procedures')
  @RouteScope('ORG_WIDE')
  @RequirePermission('clinical.catalog.read')
  listProcedures(@CurrentAuth() auth: AuthContext) {
    return this.catalogs.listProcedures(auth.organizationId as string);
  }

  @Post('catalogs/procedures')
  @RouteScope('ORG_WIDE')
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
  @RequirePermission('clinical.catalog.manage')
  updateProcedure(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProcedureDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.catalogs.updateProcedure(auth, id, dto, meta.correlationId || undefined);
  }

  @Get('catalogs/services')
  @RouteScope('ORG_WIDE')
  @RequirePermission('scheduling.catalog.read')
  listServices(@CurrentAuth() auth: AuthContext) {
    return this.catalogs.listServices(auth.organizationId as string);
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

  @Get('catalogs/resources')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.resource.read')
  listResources(@CurrentAuth() auth: AuthContext) {
    return this.catalogs.listResources(auth);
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
  listUnitsOfMeasure(@CurrentAuth() auth: AuthContext) {
    return this.catalogs.listUnitsOfMeasure(auth.organizationId as string);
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

  @Get('catalogs/product-categories')
  @RouteScope('ORG_WIDE')
  @RequirePermission('inventory.catalog.read')
  listProductCategories(@CurrentAuth() auth: AuthContext) {
    return this.catalogs.listProductCategories(auth.organizationId as string);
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

  @Get('catalogs/tax-rates')
  @RouteScope('ORG_WIDE')
  @RequirePermission('finance.tax.read')
  listTaxRates(@CurrentAuth() auth: AuthContext) {
    return this.catalogs.listTaxRates(auth.organizationId as string);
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
}
