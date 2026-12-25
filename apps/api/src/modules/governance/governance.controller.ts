import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentAuth, RequirePermission, RouteScope } from '../../common/auth/auth.decorators';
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
  UpdateClinicalIncidentDto,
} from './governance.dto';
import { GovernanceService } from './governance.service';

@Controller()
export class GovernanceController {
  constructor(private readonly governance: GovernanceService) {}

  @Get('approval-workflows')
  @RouteScope('ORG_WIDE')
  @RequirePermission('governance.approval.read')
  listApprovalWorkflows(@CurrentAuth() auth: AuthContext) {
    return this.governance.listApprovalWorkflows(auth);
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

  @Get('approvals')
  @RouteScope('ORG_WIDE')
  @RequirePermission('governance.approval.read')
  listApprovals(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.governance.listApprovalRequests(auth, { status, page, page_size: pageSize });
  }

  @Post('approvals')
  @RouteScope('ORG_WIDE')
  @RequirePermission('governance.approval.read')
  createApprovalRequest(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateApprovalRequestDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.createApprovalRequest(auth, dto, meta.correlationId);
  }

  @Post('approvals/:id/approve')
  @RouteScope('ORG_WIDE')
  @RequirePermission('governance.approval.act')
  approve(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: ApprovalDecisionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.actOnApproval(auth, id, 'APPROVED', dto, meta.correlationId);
  }

  @Post('approvals/:id/reject')
  @RouteScope('ORG_WIDE')
  @RequirePermission('governance.approval.act')
  reject(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: ApprovalDecisionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.actOnApproval(auth, id, 'REJECTED', dto, meta.correlationId);
  }

  @Get('clinical-protocols')
  @RouteScope('ORG_WIDE')
  @RequirePermission('clinical.protocol.manage')
  listProtocols(@CurrentAuth() auth: AuthContext) {
    return this.governance.listClinicalProtocols(auth);
  }

  @Post('clinical-protocols')
  @RouteScope('ORG_WIDE')
  @RequirePermission('clinical.protocol.manage')
  createProtocol(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateClinicalProtocolDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.createClinicalProtocol(auth, dto, meta.correlationId);
  }

  @Post('clinical-protocols/:id/versions')
  @RouteScope('ORG_WIDE')
  @RequirePermission('clinical.protocol.manage')
  addProtocolVersion(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: CreateClinicalProtocolVersionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.addClinicalProtocolVersion(auth, id, dto, meta.correlationId);
  }

  @Get('clinical-incidents')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('governance.incident.manage')
  listIncidents(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.governance.listClinicalIncidents(auth, { page, page_size: pageSize });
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
    @Param('id') id: string,
    @Body() dto: UpdateClinicalIncidentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.updateClinicalIncident(auth, id, dto, meta.correlationId);
  }

  @Post('clinical-incidents/:id/corrective-actions')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('governance.incident.manage')
  addCorrectiveAction(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: CreateCorrectiveActionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.governance.addCorrectiveAction(auth, id, dto, meta.correlationId);
  }

  @Get('medical-access-logs')
  @RouteScope('ORG_WIDE')
  @RequirePermission('governance.medical_audit.read')
  listMedicalAccessLogs(
    @CurrentAuth() auth: AuthContext,
    @Query('pet_id') petId?: string,
    @Query('actor_user_id') actorUserId?: string,
    @Query('resource_type') resourceType?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.governance.listMedicalAccessLogs(auth, {
      pet_id: petId,
      actor_user_id: actorUserId,
      resource_type: resourceType,
      cursor,
      limit,
    });
  }
}
