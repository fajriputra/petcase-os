import {
  Body,
  Controller,
  Delete,
  Get,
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
  CreateBloodUnitDto,
  CreateIcuVentilatorLogDto,
  CreateImagingStudyDto,
  CreateMedicalEquipmentDto,
  IngestLabDeviceMessageDto,
  RecordCalibrationDto,
  RecordTransfusionDto,
  ReportImagingStudyDto,
  UpdateBloodUnitDto,
  UpdateIcuVentilatorLogDto,
  UpdateImagingStudyDto,
  UpdateMedicalEquipmentDto,
} from './hospital-advanced.dto';
import { HospitalAdvancedService } from './hospital-advanced.service';

@Controller('hospital-advanced')
@RequireEntitlement('module.hospital', { allowReadOnlyOnLapse: true })
export class HospitalAdvancedController {
  constructor(private readonly service: HospitalAdvancedService) {}

  @Get('blood-bank')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.read')
  listBloodUnits(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.service.listBloodUnits(auth, { page, page_size: pageSize });
  }

  @Post('blood-bank')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  createBloodUnit(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateBloodUnitDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.createBloodUnit(auth, dto, meta.correlationId);
  }

  @Patch('blood-bank/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  updateBloodUnit(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBloodUnitDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.updateBloodUnit(auth, id, dto, meta.correlationId);
  }

  @Delete('blood-bank/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  deleteBloodUnit(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.deleteBloodUnit(auth, id, meta.correlationId);
  }

  @Post('blood-bank/:id/transfuse')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  recordTransfusion(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordTransfusionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.recordTransfusion(auth, id, dto, meta.correlationId);
  }

  @Get('blood-transfusions')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.read')
  listTransfusions(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.service.listTransfusions(auth, { page, page_size: pageSize });
  }

  @Get('icu-logs')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.read')
  listIcuLogs(
    @CurrentAuth() auth: AuthContext,
    @Query('admission_id', new ParseUUIDPipe({ optional: true })) admissionId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.service.listIcuLogs(auth, admissionId, { page, page_size: pageSize });
  }

  @Post('icu-logs')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  createIcuLog(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateIcuVentilatorLogDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.createIcuLog(auth, dto, meta.correlationId);
  }

  @Patch('icu-logs/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  updateIcuLog(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateIcuVentilatorLogDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.updateIcuLog(auth, id, dto, meta.correlationId);
  }

  @Delete('icu-logs/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  deleteIcuLog(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.deleteIcuLog(auth, id, meta.correlationId);
  }

  @Get('equipments')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.read')
  listEquipments(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.service.listEquipments(auth, { page, page_size: pageSize });
  }

  @Post('equipments')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  createEquipment(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateMedicalEquipmentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.createEquipment(auth, dto, meta.correlationId);
  }

  @Patch('equipments/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  updateEquipment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMedicalEquipmentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.updateEquipment(auth, id, dto, meta.correlationId);
  }

  @Delete('equipments/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  deleteEquipment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.deleteEquipment(auth, id, meta.correlationId);
  }

  @Get('equipments/:id/calibrations')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.read')
  listEquipmentCalibrations(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.service.listEquipmentCalibrations(auth, id, { page, page_size: pageSize });
  }

  @Post('equipments/:id/calibrations')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  recordCalibration(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordCalibrationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.recordCalibration(auth, id, dto, meta.correlationId);
  }

  @Get('imaging-studies')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.read')
  listImagingStudies(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.service.listImagingStudies(auth, { page, page_size: pageSize });
  }

  @Post('imaging-studies')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  createImagingStudy(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateImagingStudyDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.createImagingStudy(auth, dto, meta.correlationId);
  }

  @Patch('imaging-studies/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  updateImagingStudy(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateImagingStudyDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.updateImagingStudy(auth, id, dto, meta.correlationId);
  }

  @Delete('imaging-studies/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  deleteImagingStudy(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.deleteImagingStudy(auth, id, meta.correlationId);
  }

  @Patch('imaging-studies/:id/report')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  reportImagingStudy(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportImagingStudyDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.reportImagingStudy(auth, id, dto, meta.correlationId);
  }

  @Get('lab-device/messages')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.read')
  listLabDeviceMessages(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.service.listLabDeviceMessages(auth, { page, page_size: pageSize });
  }

  @Post('lab-device/ingest')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('hospital.advanced.manage')
  ingestLabDeviceMessage(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: IngestLabDeviceMessageDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.service.ingestLabDeviceMessage(auth, dto, meta.correlationId);
  }
}
