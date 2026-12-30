import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
  CancelPrescriptionDto,
  CreateCompoundingFormulaDto,
  CreateCompoundingRecordDto,
  CreateDispensingDto,
  CreateDrugInteractionDto,
  CreateDrugProfileDto,
  CreateMedicationAdministrationDto,
  CreateMedicationRecallDto,
  CreatePrescriptionDto,
  PharmacyVersionDto,
  UpdateCompoundingFormulaDto,
  UpdateCompoundingRecordDto,
  UpdateDrugInteractionDto,
  UpdateDrugProfileDto,
  UpdateMedicationAdministrationDto,
  UpdatePrescriptionDto,
} from './pharmacy.dto';
import { PharmacyService } from './pharmacy.service';

@Controller()
@RequireEntitlement('module.pharmacy', { allowReadOnlyOnLapse: true })
export class PharmacyController {
  constructor(private readonly pharmacy: PharmacyService) {}

  @Get('pharmacy/drug-profiles')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.catalog.manage')
  listDrugProfiles(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.pharmacy.listDrugProfiles(auth, { q, page, page_size: pageSize });
  }

  @Post('pharmacy/drug-profiles')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.catalog.manage')
  @HttpCode(HttpStatus.CREATED)
  createDrugProfile(@CurrentAuth() auth: AuthContext, @Body() dto: CreateDrugProfileDto) {
    return this.pharmacy.createDrugProfile(auth, dto);
  }

  @Patch('pharmacy/drug-profiles/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.catalog.manage')
  updateDrugProfile(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDrugProfileDto,
  ) {
    return this.pharmacy.updateDrugProfile(auth, id, dto);
  }

  @Delete('pharmacy/drug-profiles/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.catalog.manage')
  @HttpCode(HttpStatus.OK)
  deleteDrugProfile(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.deleteDrugProfile(auth, id, meta.correlationId || undefined);
  }

  @Get('pharmacy/drug-interactions')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.catalog.manage')
  listDrugInteractions(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.pharmacy.listDrugInteractions(auth, { q, page, page_size: pageSize });
  }

  @Post('pharmacy/drug-interactions')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.catalog.manage')
  @HttpCode(HttpStatus.CREATED)
  createDrugInteraction(@CurrentAuth() auth: AuthContext, @Body() dto: CreateDrugInteractionDto) {
    return this.pharmacy.createDrugInteraction(auth, dto);
  }

  @Patch('pharmacy/drug-interactions/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.catalog.manage')
  updateDrugInteraction(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDrugInteractionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.updateDrugInteraction(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('pharmacy/drug-interactions/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.catalog.manage')
  @HttpCode(HttpStatus.OK)
  deleteDrugInteraction(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.deleteDrugInteraction(auth, id, meta.correlationId || undefined);
  }

  @Get('prescriptions')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('pharmacy.prescription.read')
  listPrescriptions(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('pet_id', new ParseUUIDPipe({ optional: true })) petId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.pharmacy.listPrescriptions(auth, status, petId, { page, page_size: pageSize });
  }

  @Post('prescriptions')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('pharmacy.prescription.create')
  @HttpCode(HttpStatus.CREATED)
  createPrescription(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreatePrescriptionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.createPrescription(auth, dto, meta.correlationId || undefined);
  }

  @Get('prescriptions/:id')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('pharmacy.prescription.read')
  getPrescription(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.getPrescriptionById(auth, id, {
      correlationId: meta.correlationId || undefined,
      ipAddress: meta.ipAddress,
    });
  }

  @Patch('prescriptions/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('pharmacy.prescription.create')
  updatePrescription(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePrescriptionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.updatePrescription(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('prescriptions/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('pharmacy.prescription.create')
  @HttpCode(HttpStatus.OK)
  deletePrescription(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.deletePrescription(auth, id, meta.correlationId || undefined);
  }

  @Post('prescriptions/:id/review')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('pharmacy.prescription.authorize')
  @HttpCode(HttpStatus.OK)
  authorizePrescription(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PharmacyVersionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.authorizePrescription(auth, id, dto, meta.correlationId || undefined);
  }

  @Post('prescriptions/:id/cancel')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('pharmacy.prescription.create')
  @HttpCode(HttpStatus.OK)
  cancelPrescription(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelPrescriptionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.cancelPrescription(auth, id, dto, meta.correlationId || undefined);
  }

  @Post('prescriptions/:id/dispensings')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('pharmacy.dispensing.create')
  @HttpCode(HttpStatus.CREATED)
  createDispensing(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateDispensingDto,
  ) {
    return this.pharmacy.createDispensing(auth, id, dto);
  }

  @Post('dispensings/:id/confirm')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('pharmacy.dispensing.confirm')
  @HttpCode(HttpStatus.OK)
  confirmDispensing(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PharmacyVersionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.confirmDispensing(
      auth,
      id,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Get('medication-administrations')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.medication.administer')
  listMedAdmins(
    @CurrentAuth() auth: AuthContext,
    @Query('pet_id', new ParseUUIDPipe({ optional: true })) petId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.pharmacy.listMedicationAdministrations(auth, petId, { page, page_size: pageSize });
  }

  @Post('medication-administrations')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.medication.administer')
  @HttpCode(HttpStatus.CREATED)
  recordMedAdmin(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateMedicationAdministrationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.recordMedicationAdministration(
      auth,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Patch('medication-administrations/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.medication.administer')
  updateMedAdmin(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMedicationAdministrationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.updateMedicationAdministration(
      auth,
      id,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Delete('medication-administrations/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.medication.administer')
  @HttpCode(HttpStatus.OK)
  deleteMedAdmin(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.deleteMedicationAdministration(
      auth,
      id,
      meta.correlationId || undefined,
    );
  }

  @Get('drug-batches')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission(['pharmacy.dispensing.create', 'clinical.medication.administer'])
  listFefoBatches(
    @CurrentAuth() auth: AuthContext,
    @Query('warehouse_id', new ParseUUIDPipe({ optional: true })) warehouseId?: string,
    @Query('product_variant_id', new ParseUUIDPipe({ optional: true })) productVariantId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.pharmacy.listFefoBatches(auth, warehouseId, productVariantId, {
      page,
      page_size: pageSize,
    });
  }

  @Get('pharmacy/expiry-report')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission(['pharmacy.dispensing.create', 'pharmacy.dispensing.confirm'])
  expiryReport(
    @CurrentAuth() auth: AuthContext,
    @Query('warehouse_id', new ParseUUIDPipe({ optional: true })) warehouseId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.pharmacy.listFefoBatches(auth, warehouseId, undefined, {
      page,
      page_size: pageSize,
    });
  }

  @Get('pharmacy/controlled-logs')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('pharmacy.controlled.read')
  listControlledLogs(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.pharmacy.listControlledLogs(auth, { page, page_size: pageSize });
  }

  @Get('pharmacy/recalls')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.recall.manage')
  listRecalls(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.pharmacy.listRecalls(auth, { q, page, page_size: pageSize });
  }

  @Post('pharmacy/recalls')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.recall.manage')
  @HttpCode(HttpStatus.CREATED)
  createRecall(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateMedicationRecallDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.createRecall(auth, dto, meta.correlationId || undefined);
  }

  @Get('pharmacy/compounding/formulas')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.prescription.read')
  listCompoundingFormulas(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.pharmacy.listCompoundingFormulas(auth, { q, page, page_size: pageSize });
  }

  @Post('pharmacy/compounding/formulas')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.catalog.manage')
  @HttpCode(HttpStatus.CREATED)
  createCompoundingFormula(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateCompoundingFormulaDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.createCompoundingFormula(auth, dto, meta.correlationId || undefined);
  }

  @Patch('pharmacy/compounding/formulas/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.catalog.manage')
  updateCompoundingFormula(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCompoundingFormulaDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.updateCompoundingFormula(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('pharmacy/compounding/formulas/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('pharmacy.catalog.manage')
  @HttpCode(HttpStatus.OK)
  deleteCompoundingFormula(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.deleteCompoundingFormula(auth, id, meta.correlationId || undefined);
  }

  @Get('pharmacy/compounding/records')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('pharmacy.prescription.read')
  listCompoundingRecords(
    @CurrentAuth() auth: AuthContext,
    @Query('formula_id', new ParseUUIDPipe({ optional: true })) formulaId?: string,
    @Query('pet_id', new ParseUUIDPipe({ optional: true })) petId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
    @Headers('x-branch-id') headerBranchId?: string,
  ) {
    return this.pharmacy.listCompoundingRecords(auth, formulaId, petId, {
      page,
      page_size: pageSize,
      requested_branch_id: headerBranchId,
    });
  }

  @Post('pharmacy/compounding/records')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('pharmacy.dispensing.create')
  @HttpCode(HttpStatus.CREATED)
  createCompoundingRecord(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateCompoundingRecordDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.createCompoundingRecord(auth, dto, meta.correlationId || undefined);
  }

  @Patch('pharmacy/compounding/records/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('pharmacy.dispensing.create')
  updateCompoundingRecord(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCompoundingRecordDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.updateCompoundingRecord(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('pharmacy/compounding/records/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('pharmacy.dispensing.create')
  @HttpCode(HttpStatus.OK)
  deleteCompoundingRecord(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.pharmacy.deleteCompoundingRecord(auth, id, meta.correlationId || undefined);
  }
}
