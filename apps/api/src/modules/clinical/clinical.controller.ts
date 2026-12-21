import {
  Body,
  Controller,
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
  ListEncountersQueryDto,
  SignConsentDto,
  SubmitReviewDto,
  UpdateEncounterDraftDto,
  UpdateTreatmentPlanDto,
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

  @Post('referrals')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('clinical.document.manage')
  @HttpCode(HttpStatus.CREATED)
  createReferral(@CurrentAuth() auth: AuthContext, @Body() dto: CreateReferralDto) {
    return this.clinical.createReferral(auth, dto);
  }

  @Get('referrals/:id')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('clinical.encounter.read')
  getReferralById(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.clinical.getReferralById(auth, id);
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
  @RequirePermission('clinical.encounter.read')
  getDischargeSummaryById(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.clinical.getDischargeSummaryById(auth, id);
  }
}
