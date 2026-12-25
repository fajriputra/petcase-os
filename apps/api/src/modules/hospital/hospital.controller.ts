import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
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
  AssignBedDto,
  CreateAdmissionDto,
  CreateBedDto,
  CreateDoctorRoundDto,
  CreateEmergencyCaseDto,
  CreateFeedingScheduleDto,
  CreateFluidTherapyDto,
  CreateHandoverDto,
  CreateMonitoringDto,
  CreateNursingNoteDto,
  CreateRoomDto,
  CreateTriageDto,
  CreateWardDto,
  DischargeAdmissionDto,
  UpdateAdmissionStatusDto,
  UpdateBedDto,
} from './hospital.dto';
import { HospitalService } from './hospital.service';

@Controller()
export class HospitalController {
  constructor(private readonly hospital: HospitalService) {}

  @Get('wards')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital', { allowReadOnlyOnLapse: true })
  @RequirePermission('hospital.admission.read')
  listWards(@CurrentAuth() auth: AuthContext) {
    return this.hospital.listWards(auth);
  }

  @Post('wards')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.facility.manage')
  createWard(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateWardDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hospital.createWard(auth, dto, meta.correlationId);
  }

  @Post('wards/:wardId/rooms')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.facility.manage')
  createRoom(
    @CurrentAuth() auth: AuthContext,
    @Param('wardId') wardId: string,
    @Body() dto: CreateRoomDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hospital.createRoom(auth, wardId, dto, meta.correlationId);
  }

  @Post('rooms/:roomId/beds')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.facility.manage')
  createBed(
    @CurrentAuth() auth: AuthContext,
    @Param('roomId') roomId: string,
    @Body() dto: CreateBedDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hospital.createBed(auth, roomId, dto, meta.correlationId);
  }

  @Patch('beds/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.facility.manage')
  updateBed(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: UpdateBedDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hospital.updateBed(auth, id, dto, meta.correlationId);
  }

  @Get('admissions')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital', { allowReadOnlyOnLapse: true })
  @RequirePermission('hospital.admission.read')
  listAdmissions(
    @CurrentAuth() auth: AuthContext,
    @Query('ward_id') wardId?: string,
    @Query('status') status?: string,
    @Query('acuity_level') acuityLevel?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.hospital.listAdmissions(auth, {
      ward_id: wardId,
      status,
      acuity_level: acuityLevel,
      page,
      page_size: pageSize,
    });
  }

  @Post('admissions')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.admission.manage')
  createAdmission(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateAdmissionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hospital.createAdmission(auth, dto, meta.correlationId);
  }

  @Get('admissions/:id')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequireEntitlement('module.hospital', { allowReadOnlyOnLapse: true })
  @RequirePermission('hospital.admission.read')
  getAdmission(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hospital.getAdmission(auth, id, meta.correlationId, meta.ipAddress);
  }

  @Patch('admissions/:id/status')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.admission.manage')
  updateAdmissionStatus(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: UpdateAdmissionStatusDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hospital.updateAdmissionStatus(auth, id, dto, meta.correlationId);
  }

  @Post('admissions/:id/bed-assignments')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.admission.manage')
  assignBed(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: AssignBedDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hospital.assignOrTransferBed(auth, id, dto, meta.correlationId);
  }

  @Post('admissions/:id/monitorings')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.care.record')
  addMonitoring(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: CreateMonitoringDto,
  ) {
    return this.hospital.addMonitoring(auth, id, dto);
  }

  @Post('admissions/:id/nursing-notes')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.care.record')
  addNursingNote(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: CreateNursingNoteDto,
  ) {
    return this.hospital.addNursingNote(auth, id, dto);
  }

  @Post('admissions/:id/doctor-rounds')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.care.record')
  addDoctorRound(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: CreateDoctorRoundDto,
  ) {
    return this.hospital.addDoctorRound(auth, id, dto);
  }

  @Post('admissions/:id/handovers')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.care.record')
  addHandover(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: CreateHandoverDto,
  ) {
    return this.hospital.addHandover(auth, id, dto);
  }

  @Post('admissions/:id/feeding-schedules')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.care.record')
  addFeedingSchedule(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: CreateFeedingScheduleDto,
  ) {
    return this.hospital.addFeedingSchedule(auth, id, dto);
  }

  @Post('admissions/:id/fluid-therapies')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.care.record')
  addFluidTherapy(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: CreateFluidTherapyDto,
  ) {
    return this.hospital.addFluidTherapy(auth, id, dto);
  }

  @Post('admissions/:id/discharge')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.admission.manage')
  dischargeAdmission(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: DischargeAdmissionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hospital.dischargeAdmission(auth, id, dto, meta.correlationId);
  }

  @Get('emergency-cases')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital', { allowReadOnlyOnLapse: true })
  @RequirePermission('hospital.admission.read')
  listEmergencyCases(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.hospital.listEmergencyCases(auth, { page, page_size: pageSize });
  }

  @Post('emergency-cases')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.admission.manage')
  createEmergencyCase(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateEmergencyCaseDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hospital.createEmergencyCase(auth, dto, meta.correlationId);
  }

  @Post('emergency-cases/:id/triages')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.hospital')
  @RequirePermission('hospital.care.record')
  addTriageAssessment(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() dto: CreateTriageDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.hospital.addTriageAssessment(auth, id, dto, meta.correlationId);
  }
}
