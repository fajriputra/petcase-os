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
import { CurrentAuth, RequirePermission, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import {
  CancelAppointmentDto,
  CheckInAppointmentDto,
  CreateAppointmentDto,
  CreateQueueTicketDto,
  ListAppointmentsQueryDto,
  ListQueuesQueryDto,
  NoShowAppointmentDto,
  RescheduleAppointmentDto,
  UpdateQueueTicketDto,
  VersionedActionDto,
} from './scheduling.dto';
import { SchedulingService } from './scheduling.service';

@Controller()
export class SchedulingController {
  constructor(private readonly scheduling: SchedulingService) {}

  @Get('appointments')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.read')
  listAppointments(@CurrentAuth() auth: AuthContext, @Query() query: ListAppointmentsQueryDto) {
    return this.scheduling.listAppointments(auth, query);
  }

  @Post('appointments')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.CREATED)
  createAppointment(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateAppointmentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.createAppointment(auth, dto, meta.correlationId || undefined);
  }

  @Get('appointments/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.read')
  getAppointmentById(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.getAppointmentById(auth, id, meta.correlationId || undefined);
  }

  @Post('appointments/:id/confirm')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  confirmAppointment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VersionedActionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.confirmAppointment(auth, id, dto, meta.correlationId || undefined);
  }

  @Post('appointments/:id/check-in')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  checkInAppointment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CheckInAppointmentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.checkInAppointment(auth, id, dto, meta.correlationId || undefined);
  }

  @Post('appointments/:id/reschedule')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  rescheduleAppointment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleAppointmentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.rescheduleAppointment(auth, id, dto, meta.correlationId || undefined);
  }

  @Post('appointments/:id/cancel')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  cancelAppointment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelAppointmentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.cancelAppointment(auth, id, dto, meta.correlationId || undefined);
  }

  @Post('appointments/:id/no-show')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  markNoShow(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: NoShowAppointmentDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.markNoShow(auth, id, dto, meta.correlationId || undefined);
  }

  @Post('appointments/:id/complete')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  completeAppointment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VersionedActionDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.completeAppointment(auth, id, dto, meta.correlationId || undefined);
  }

  @Get('queues')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.read')
  listQueues(@CurrentAuth() auth: AuthContext, @Query() query: ListQueuesQueryDto) {
    return this.scheduling.listQueues(auth, query);
  }

  @Post('queues')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.CREATED)
  createQueueTicket(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateQueueTicketDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.createQueueTicket(auth, dto, meta.correlationId || undefined);
  }

  @Post('queues/:id/call')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  callQueueTicket(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.transitionQueueTicket(
      auth,
      id,
      'CALLED',
      meta.correlationId || undefined,
    );
  }

  @Post('queues/:id/start')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  startQueueTicket(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.transitionQueueTicket(
      auth,
      id,
      'IN_SERVICE',
      meta.correlationId || undefined,
    );
  }

  @Post('queues/:id/complete')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  completeQueueTicket(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.transitionQueueTicket(
      auth,
      id,
      'COMPLETED',
      meta.correlationId || undefined,
    );
  }

  @Post('queues/:id/skip')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  skipQueueTicket(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.transitionQueueTicket(
      auth,
      id,
      'SKIPPED',
      meta.correlationId || undefined,
    );
  }

  @Post('queues/:id/cancel')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  cancelQueueTicket(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.transitionQueueTicket(
      auth,
      id,
      'CANCELLED',
      meta.correlationId || undefined,
    );
  }

  @Post('queues/:id/recall')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  @HttpCode(HttpStatus.OK)
  recallQueueTicket(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.recallQueueTicket(auth, id, meta.correlationId || undefined);
  }

  @Patch('queues/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('scheduling.appointment.manage')
  updateQueueTicket(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateQueueTicketDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.scheduling.updateQueueTicket(auth, id, dto, meta.correlationId || undefined);
  }
}
