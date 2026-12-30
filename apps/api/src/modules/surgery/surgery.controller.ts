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
  CreateAnesthesiaObservationDto,
  CreateAnesthesiaRecordDto,
  CreateRecoveryRecordDto,
  CreateSurgeryChecklistDto,
  CreateSurgeryDto,
  CreateSurgicalNoteDto,
  RecordSurgeryMaterialDto,
  SetSurgeryTeamDto,
  SurgeryVersionDto,
  UpdateSurgeryDto,
} from './surgery.dto';
import { SurgeryService } from './surgery.service';

@Controller()
export class SurgeryController {
  constructor(private readonly surgery: SurgeryService) {}

  @Get('surgeries')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery', { allowReadOnlyOnLapse: true })
  @RequirePermission('surgery.read')
  listSurgeries(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('pet_id', new ParseUUIDPipe({ optional: true })) petId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.surgery.listSurgeries(auth, {
      status,
      pet_id: petId,
      page,
      page_size: pageSize,
    });
  }

  @Post('surgeries')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.manage')
  createSurgery(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateSurgeryDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.createSurgery(auth, dto, meta.correlationId);
  }

  @Get('surgeries/:id')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequireEntitlement('module.surgery', { allowReadOnlyOnLapse: true })
  @RequirePermission('surgery.read')
  getSurgery(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.getSurgery(auth, id, meta.correlationId, meta.ipAddress);
  }

  @Patch('surgeries/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.manage')
  updateSurgery(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSurgeryDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.updateSurgery(auth, id, dto, meta.correlationId);
  }

  @Delete('surgeries/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.manage')
  deleteSurgery(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.deleteSurgery(auth, id, meta.correlationId);
  }

  @Put('surgeries/:id/team')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.manage')
  setTeam(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetSurgeryTeamDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.setTeam(auth, id, dto, meta.correlationId);
  }

  @Post('surgeries/:id/checklists')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.manage')
  addChecklist(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateSurgeryChecklistDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.addChecklist(auth, id, dto, meta.correlationId);
  }

  @Post('surgeries/:id/start')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.operate')
  startSurgery(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SurgeryVersionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.startSurgery(auth, id, dto, meta.correlationId);
  }

  @Post('surgeries/:id/anesthesia')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.anesthesia.record')
  addAnesthesiaRecord(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAnesthesiaRecordDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.addAnesthesiaRecord(auth, id, dto, meta.correlationId);
  }

  @Post('anesthesia-records/:id/observations')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.anesthesia.record')
  addAnesthesiaObservation(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAnesthesiaObservationDto,
  ) {
    return this.surgery.addAnesthesiaObservation(auth, id, dto);
  }

  @Post('surgeries/:id/notes')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.operate')
  addSurgicalNote(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateSurgicalNoteDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.addSurgicalNote(auth, id, dto, meta.correlationId);
  }

  @Post('surgeries/:id/materials')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.operate')
  recordMaterialUsage(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordSurgeryMaterialDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.recordMaterialUsage(
      auth,
      id,
      dto,
      meta.idempotencyKey ?? '',
      meta.correlationId,
    );
  }

  @Post('surgeries/:id/recovery')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.operate')
  addRecoveryRecord(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateRecoveryRecordDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.addRecoveryRecord(auth, id, dto, meta.correlationId);
  }

  @Post('surgeries/:id/complete')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.operate')
  completeSurgery(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SurgeryVersionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.completeSurgery(auth, id, dto, meta.correlationId);
  }

  @Post('surgeries/:id/cancel')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.surgery')
  @RequirePermission('surgery.manage')
  cancelSurgery(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SurgeryVersionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.surgery.cancelSurgery(auth, id, dto, meta.correlationId);
  }
}
