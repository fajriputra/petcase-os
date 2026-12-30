import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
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
  ApprovalDecisionDto,
  CreateApprovalRequestDto,
  CreateApprovalWorkflowDto,
  CreateClinicalIncidentDto,
  CreateClinicalProtocolDto,
  CreateClinicalProtocolVersionDto,
  CreateCorrectiveActionDto,
  UpdateApprovalWorkflowDto,
  UpdateClinicalIncidentDto,
  UpdateClinicalProtocolDto,
  UpdateCorrectiveActionDto,
} from './governance.dto';
import { GovernanceService } from './governance.service';

@Controller()
export class GovernanceController {
  constructor(private readonly governance: GovernanceService) {}

  // ===========================================================================
  // APPROVAL WORKFLOWS & REQUESTS
  // ===========================================================================

  @Get('approval-workflows/roles')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission([
    'governance.approval.read',
    'governance.approval.act',
    'governance.approval.configure',
  ])
  listApprovalRoles(@CurrentAuth() auth: AuthContext) {
    return this.governance.listApprovalRoles(auth);
  }

  @Get('approval-workflows')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission([
    'governance.approval.read',
    'governance.approval.act',
    'governance.approval.configure',
  ])
  listApprovalWorkflows(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.governance.listApprovalWorkflows(auth, { q, page, page_size: pageSize });
  }

  @Post('approval-workflows')
  @RouteScope('ORG_WIDE')
  @RequirePermission('governance.approval.configure')
  createApprovalWorkflow(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateApprovalWorkflowDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.createApprovalWorkflow(auth, dto, meta.correlationId);
  }

  @Patch('approval-workflows/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('governance.approval.configure')
  updateApprovalWorkflow(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApprovalWorkflowDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.updateApprovalWorkflow(auth, id, dto, meta.correlationId);
  }

  @Delete('approval-workflows/:id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('governance.approval.configure')
  deleteApprovalWorkflow(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.deleteApprovalWorkflow(auth, id, meta.correlationId);
  }

  @Get('approvals')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission([
    'governance.approval.read',
    'governance.approval.act',
    'governance.approval.configure',
  ])
  listApprovals(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.governance.listApprovalRequests(auth, { status, q, page, page_size: pageSize });
  }

  @Post('approvals')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission([
    'governance.approval.act',
    'governance.approval.configure',
    'procurement.po.manage',
    'inventory.count.execute',
    'inventory.transfer.manage',
  ])
  createApprovalRequest(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateApprovalRequestDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.createApprovalRequest(auth, dto, meta.correlationId);
  }

  @Post('approvals/:id/approve')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('governance.approval.act')
  approve(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApprovalDecisionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.actOnApproval(auth, id, 'APPROVED', dto, meta.correlationId);
  }

  @Post('approvals/:id/reject')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('governance.approval.act')
  reject(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApprovalDecisionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.actOnApproval(auth, id, 'REJECTED', dto, meta.correlationId);
  }

  @Post('approvals/:id/cancel')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission([
    'governance.approval.read',
    'governance.approval.act',
    'governance.approval.configure',
    'procurement.po.manage',
    'inventory.count.execute',
    'inventory.transfer.manage',
  ])
  cancelApproval(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.cancelApprovalRequest(auth, id, meta.correlationId);
  }

  // ===========================================================================
  // CLINICAL PROTOCOLS & SOP
  // ===========================================================================

  @Get('clinical-protocols')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission([
    'clinical.protocol.manage',
    'clinical.encounter.read',
    'clinical.encounter.write',
  ])
  listProtocols(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('is_active') isActive?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.governance.listClinicalProtocols(auth, {
      q,
      category,
      is_active: isActive,
      page,
      page_size: pageSize,
    });
  }

  @Post('clinical-protocols')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.protocol.manage')
  createProtocol(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateClinicalProtocolDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.createClinicalProtocol(auth, dto, meta.correlationId);
  }

  @Patch('clinical-protocols/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.protocol.manage')
  updateProtocol(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClinicalProtocolDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.updateClinicalProtocol(auth, id, dto, meta.correlationId);
  }

  @Delete('clinical-protocols/:id')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.protocol.manage')
  deleteProtocol(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.deleteClinicalProtocol(auth, id, meta.correlationId);
  }

  @Post('clinical-protocols/:id/versions')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('clinical.protocol.manage')
  addProtocolVersion(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateClinicalProtocolVersionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.addClinicalProtocolVersion(auth, id, dto, meta.correlationId);
  }

  // ===========================================================================
  // CLINICAL INCIDENTS & CORRECTIVE ACTIONS
  // ===========================================================================

  @Get('clinical-incidents/staff-options')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('governance.incident.manage')
  listIncidentStaffOptions(@CurrentAuth() auth: AuthContext) {
    return this.governance.listIncidentStaffOptions(auth);
  }

  @Get('clinical-incidents/pet-options')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('governance.incident.manage')
  listIncidentPetOptions(@CurrentAuth() auth: AuthContext, @Query('q') q?: string) {
    return this.governance.listIncidentPetOptions(auth, q);
  }

  @Get('clinical-incidents')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('governance.incident.manage')
  listIncidents(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('incident_type') incidentType?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.governance.listClinicalIncidents(auth, {
      q,
      status,
      severity,
      incident_type: incidentType,
      page,
      page_size: pageSize,
    });
  }

  @Post('clinical-incidents')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('governance.incident.manage')
  createIncident(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateClinicalIncidentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.createClinicalIncident(auth, dto, meta.correlationId);
  }

  @Patch('clinical-incidents/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('governance.incident.manage')
  updateIncident(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClinicalIncidentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.updateClinicalIncident(auth, id, dto, meta.correlationId);
  }

  @Delete('clinical-incidents/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('governance.incident.manage')
  deleteIncident(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.deleteClinicalIncident(auth, id, meta.correlationId);
  }

  @Post('clinical-incidents/:id/corrective-actions')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('governance.incident.manage')
  addCorrectiveAction(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCorrectiveActionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.addCorrectiveAction(auth, id, dto, meta.correlationId);
  }

  @Patch('clinical-incidents/:id/corrective-actions/:actionId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('governance.incident.manage')
  updateCorrectiveAction(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('actionId', ParseUUIDPipe) actionId: string,
    @Body() dto: UpdateCorrectiveActionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.updateCorrectiveAction(auth, id, actionId, dto, meta.correlationId);
  }

  @Delete('clinical-incidents/:id/corrective-actions/:actionId')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('governance.incident.manage')
  deleteCorrectiveAction(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('actionId', ParseUUIDPipe) actionId: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.deleteCorrectiveAction(auth, id, actionId, meta.correlationId);
  }

  // ===========================================================================
  // MEDICAL ACCESS LOGS
  // ===========================================================================

  @Get('medical-access-logs/export.csv')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('governance.medical_audit.read')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportMedicalAccessLogsCsv(
    @CurrentAuth() auth: AuthContext,
    @RequestMeta() meta: RequestMetaContext,
    @Res() res: Response,
    @Query('pet_id', new ParseUUIDPipe({ optional: true })) petId?: string,
    @Query('actor_user_id', new ParseUUIDPipe({ optional: true })) actorUserId?: string,
    @Query('branch_id', new ParseUUIDPipe({ optional: true })) branchId?: string,
    @Query('resource_type') resourceType?: string,
    @Query('access_action') accessAction?: string,
    @Query('date_from') dateFrom?: string,
    @Query('date_to') dateTo?: string,
    @Query('q') q?: string,
  ) {
    const file = await this.governance.exportMedicalAccessLogsCsv(
      auth,
      {
        pet_id: petId,
        actor_user_id: actorUserId,
        branch_id: branchId,
        resource_type: resourceType,
        access_action: accessAction,
        date_from: dateFrom,
        date_to: dateTo,
        q,
      },
      meta.correlationId,
    );
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.content);
  }

  @Get('medical-access-logs')
  @RouteScope('ORG_WIDE')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  @RequirePermission('governance.medical_audit.read')
  listMedicalAccessLogs(
    @CurrentAuth() auth: AuthContext,
    @Query('pet_id', new ParseUUIDPipe({ optional: true })) petId?: string,
    @Query('actor_user_id', new ParseUUIDPipe({ optional: true })) actorUserId?: string,
    @Query('branch_id', new ParseUUIDPipe({ optional: true })) branchId?: string,
    @Query('resource_type') resourceType?: string,
    @Query('access_action') accessAction?: string,
    @Query('date_from') dateFrom?: string,
    @Query('date_to') dateTo?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.governance.listMedicalAccessLogs(auth, {
      pet_id: petId,
      actor_user_id: actorUserId,
      branch_id: branchId,
      resource_type: resourceType,
      access_action: accessAction,
      date_from: dateFrom,
      date_to: dateTo,
      cursor,
      limit,
      q,
      page,
      page_size: pageSize,
    });
  }
}
