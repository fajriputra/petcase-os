import {
  Body,
  Controller,
  Delete,
  Get,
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
  AddEncounterDiagnosisDto,
  AddObservationDto,
  AddProcedureExecutionDto,
  CreateAmendmentDto,
  CreateConsentDto,
  CreateDischargeSummaryDto,
  CreateEncounterDto,
  CreateReferralDto,
  CreateTreatmentPlanDto,
  CreateVaccinationDto,
  FinalizeEncounterDto,
  ListDischargeSummariesQueryDto,
  ListEncounterSubItemsQueryDto,
  ListEncountersQueryDto,
  ListReferralsQueryDto,
  ListVaccinationsQueryDto,
  SignConsentDto,
  SubmitReviewDto,
  UpdateDischargeSummaryDto,
  UpdateEncounterDiagnosisDto,
  UpdateEncounterDraftDto,
  UpdateObservationDto,
  UpdateProcedureExecutionDto,
  UpdateReferralDto,
  UpdateTreatmentPlanDto,
  UpdateVaccinationDto,
  VoidEncounterDto,
} from './clinical.dto';
import { ClinicalService } from './clinical.service';

@Controller()
@RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
export class ClinicalController {
  constructor(private readonly clinical: ClinicalService) {}

  @Get('encounters')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('clinical.encounter.read')
  listEncounters(@CurrentAuth() auth: AuthContext, @Query() query: ListEncountersQueryDto) {
    return this.clinical.listEncounters(auth, query);
  }

  @Get('pets/:petId/encounters')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('clinical.encounter.read')
  listPetEncounters(
    @CurrentAuth() auth: AuthContext,
    @Param('petId', ParseUUIDPipe) petId: string,
    @Query() query: ListEncountersQueryDto,
  ) {
    return this.clinical.listEncounters(auth, query, petId);
  }

  @Post('encounters')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  @HttpCode(HttpStatus.CREATED)
  createEncounter(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateEncounterDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.createEncounter(auth, dto, meta.correlationId || undefined);
  }

  @Get('encounters/:id')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('clinical.encounter.read')
  getEncounterById(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.getEncounterById(auth, id, {
      correlationId: meta.correlationId || undefined,
      ipAddress: meta.ipAddress,
    });
  }

  @Patch('encounters/:id/draft')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  updateDraft(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEncounterDraftDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.updateDraft(auth, id, dto, meta.correlationId || undefined);
  }

  @Get('encounters/:id/observations')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('clinical.encounter.read')
  listObservations(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListEncounterSubItemsQueryDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.listEncounterObservations(auth, id, query, {
      correlationId: meta.correlationId || undefined,
      ipAddress: meta.ipAddress,
    });
  }

  @Post('encounters/:id/observations')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  @HttpCode(HttpStatus.CREATED)
  addObservation(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddObservationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.addObservation(auth, id, dto, meta.correlationId || undefined);
  }

  @Patch('encounters/:id/observations/:obsId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  updateObservation(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('obsId', ParseUUIDPipe) obsId: string,
    @Body() dto: UpdateObservationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.updateObservation(auth, id, obsId, dto, meta.correlationId || undefined);
  }

  @Delete('encounters/:id/observations/:obsId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  deleteObservation(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('obsId', ParseUUIDPipe) obsId: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.deleteObservation(auth, id, obsId, meta.correlationId || undefined);
  }

  @Get('encounters/:id/diagnoses')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('clinical.encounter.read')
  listDiagnoses(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListEncounterSubItemsQueryDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.listEncounterDiagnoses(auth, id, query, {
      correlationId: meta.correlationId || undefined,
      ipAddress: meta.ipAddress,
    });
  }

  @Post('encounters/:id/diagnoses')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  @HttpCode(HttpStatus.CREATED)
  addDiagnosis(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddEncounterDiagnosisDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.addDiagnosis(auth, id, dto, meta.correlationId || undefined);
  }

  @Patch('encounters/:id/diagnoses/:diagId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  updateDiagnosis(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('diagId', ParseUUIDPipe) diagId: string,
    @Body() dto: UpdateEncounterDiagnosisDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.updateDiagnosis(auth, id, diagId, dto, meta.correlationId || undefined);
  }

  @Delete('encounters/:id/diagnoses/:diagId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  deleteDiagnosis(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('diagId', ParseUUIDPipe) diagId: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.deleteDiagnosis(auth, id, diagId, meta.correlationId || undefined);
  }

  @Post('encounters/:id/treatment-plans')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  @HttpCode(HttpStatus.CREATED)
  createTreatmentPlan(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTreatmentPlanDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.createTreatmentPlan(auth, id, dto, meta.correlationId || undefined);
  }

  @Patch('encounters/:id/treatment-plans/:planId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  updateTreatmentPlan(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Body() dto: UpdateTreatmentPlanDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.updateTreatmentPlan(
      auth,
      id,
      planId,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Get('encounters/:id/procedures')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('clinical.encounter.read')
  listProcedures(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListEncounterSubItemsQueryDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.listEncounterProcedures(auth, id, query, {
      correlationId: meta.correlationId || undefined,
      ipAddress: meta.ipAddress,
    });
  }

  @Post('encounters/:id/procedures')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  @HttpCode(HttpStatus.CREATED)
  addProcedure(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddProcedureExecutionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.addProcedureExecution(auth, id, dto, meta.correlationId || undefined);
  }

  @Patch('encounters/:id/procedures/:procId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  updateProcedure(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('procId', ParseUUIDPipe) procId: string,
    @Body() dto: UpdateProcedureExecutionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.updateProcedureExecution(
      auth,
      id,
      procId,
      dto,
      meta.correlationId || undefined,
    );
  }

  @Delete('encounters/:id/procedures/:procId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  deleteProcedure(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('procId', ParseUUIDPipe) procId: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.deleteProcedureExecution(
      auth,
      id,
      procId,
      meta.correlationId || undefined,
    );
  }

  @Post('encounters/:id/submit-review')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.draft')
  @HttpCode(HttpStatus.OK)
  submitReview(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitReviewDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.submitReview(auth, id, dto, meta.correlationId || undefined);
  }

  @Post('encounters/:id/finalize')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.finalize')
  @HttpCode(HttpStatus.OK)
  finalizeEncounter(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FinalizeEncounterDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.finalizeEncounter(
      auth,
      id,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Post('encounters/:id/void')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.finalize')
  @HttpCode(HttpStatus.OK)
  voidEncounter(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidEncounterDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.voidEncounter(auth, id, dto, meta.correlationId || undefined);
  }

  @Post('encounters/:id/amendments')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.encounter.amend')
  @HttpCode(HttpStatus.CREATED)
  addAmendment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAmendmentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.addAmendment(
      auth,
      id,
      dto,
      meta.idempotencyKey,
      meta.correlationId || undefined,
    );
  }

  @Get('vaccinations')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission(['clinical.encounter.read', 'clinical.vaccination.manage'])
  listVaccinations(
    @CurrentAuth() auth: AuthContext,
    @Query() query: ListVaccinationsQueryDto,
  ) {
    return this.clinical.listVaccinations(auth, query);
  }

  @Post('vaccinations')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.vaccination.manage')
  @HttpCode(HttpStatus.CREATED)
  createVaccination(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateVaccinationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.createVaccination(auth, dto, meta.correlationId || undefined);
  }

  @Patch('vaccinations/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.vaccination.manage')
  updateVaccination(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVaccinationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.updateVaccination(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('vaccinations/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.vaccination.manage')
  deleteVaccination(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.deleteVaccination(auth, id, meta.correlationId || undefined);
  }

  @Post('consents')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.consent.manage')
  @HttpCode(HttpStatus.CREATED)
  createConsent(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateConsentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.createConsent(auth, dto, meta.correlationId || undefined);
  }

  @Get('consents/:id')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('clinical.encounter.read')
  getConsentById(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.clinical.getConsentById(auth, id);
  }

  @Post('consents/:id/sign')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.consent.manage')
  @HttpCode(HttpStatus.OK)
  signConsent(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SignConsentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.signConsent(auth, id, dto, {
      correlationId: meta.correlationId || undefined,
      ipAddress: meta.ipAddress,
    });
  }

  @Get('referrals')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission(['clinical.encounter.read', 'clinical.document.manage'])
  listReferrals(@CurrentAuth() auth: AuthContext, @Query() query: ListReferralsQueryDto) {
    return this.clinical.listReferrals(auth, query);
  }

  @Post('referrals')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.document.manage')
  @HttpCode(HttpStatus.CREATED)
  createReferral(@CurrentAuth() auth: AuthContext, @Body() dto: CreateReferralDto) {
    return this.clinical.createReferral(auth, dto);
  }

  @Get('referrals/:id')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission(['clinical.encounter.read', 'clinical.document.manage'])
  getReferralById(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.clinical.getReferralById(auth, id);
  }

  @Patch('referrals/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.document.manage')
  updateReferral(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReferralDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.updateReferral(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('referrals/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.document.manage')
  deleteReferral(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.deleteReferral(auth, id, meta.correlationId || undefined);
  }

  @Get('discharge-summaries')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission(['clinical.encounter.read', 'clinical.document.manage'])
  listDischargeSummaries(
    @CurrentAuth() auth: AuthContext,
    @Query() query: ListDischargeSummariesQueryDto,
  ) {
    return this.clinical.listDischargeSummaries(auth, query);
  }

  @Post('discharge-summaries')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.document.manage')
  @HttpCode(HttpStatus.CREATED)
  createDischargeSummary(@CurrentAuth() auth: AuthContext, @Body() dto: CreateDischargeSummaryDto) {
    return this.clinical.createDischargeSummary(auth, dto);
  }

  @Get('discharge-summaries/:id')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission(['clinical.encounter.read', 'clinical.document.manage'])
  getDischargeSummaryById(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.clinical.getDischargeSummaryById(auth, id);
  }

  @Patch('discharge-summaries/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.document.manage')
  updateDischargeSummary(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDischargeSummaryDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.updateDischargeSummary(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('discharge-summaries/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.document.manage')
  deleteDischargeSummary(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.clinical.deleteDischargeSummary(auth, id, meta.correlationId || undefined);
  }
}
