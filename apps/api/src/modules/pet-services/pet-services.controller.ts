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
  CheckInBoardingDto,
  CheckOutBoardingStayDto,
  ConfirmBoardingDepositDto,
  CreateBoardingDailyLogDto,
  CreateBoardingReservationDto,
  CreateBoardingRoomDto,
  CreateBoardingRoomTierDto,
  CreateBoardingZoneDto,
  CreateGroomingBookingDto,
  CreateGroomingChecklistDto,
  TransitionGroomingStatusDto,
  UpdateBoardingReservationDto,
  UpdateBoardingRoomDto,
  UpdateBoardingZoneDto,
  UpdateGroomingBookingDto,
} from './pet-services.dto';
import { PetServicesService } from './pet-services.service';

@Controller()
export class PetServicesController {
  constructor(private readonly petServices: PetServicesService) {}

  @Get('grooming-bookings')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming', { allowReadOnlyOnLapse: true })
  @RequirePermission('grooming.manage')
  listGroomingBookings(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('pet_id', new ParseUUIDPipe({ optional: true })) petId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.petServices.listGroomingBookings(auth, {
      status,
      pet_id: petId,
      page,
      page_size: pageSize,
    });
  }

  @Post('grooming-bookings')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming')
  @RequirePermission('grooming.manage')
  createGroomingBooking(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateGroomingBookingDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.createGroomingBooking(auth, dto, meta.correlationId);
  }

  @Post('grooming-bookings/ensure-default-packages')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming')
  @RequirePermission('grooming.manage')
  ensureDefaultGroomingPackages(
    @CurrentAuth() auth: AuthContext,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.ensureDefaultGroomingPackages(auth, meta.correlationId);
  }

  @Get('grooming-bookings/packages')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming', { allowReadOnlyOnLapse: true })
  @RequirePermission('grooming.manage')
  listGroomingPackages(@CurrentAuth() auth: AuthContext) {
    return this.petServices.listGroomingPackages(auth);
  }

  @Get('grooming-bookings/groomers')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming', { allowReadOnlyOnLapse: true })
  @RequirePermission('grooming.manage')
  listGroomingStaffOptions(@CurrentAuth() auth: AuthContext) {
    return this.petServices.listGroomingStaffOptions(auth);
  }

  @Get('grooming-bookings/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming', { allowReadOnlyOnLapse: true })
  @RequirePermission('grooming.manage')
  getGroomingBooking(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.petServices.getGroomingBooking(auth, id);
  }

  @Patch('grooming-bookings/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming')
  @RequirePermission('grooming.manage')
  updateGroomingBooking(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGroomingBookingDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.updateGroomingBooking(auth, id, dto, meta.correlationId);
  }

  @Delete('grooming-bookings/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming')
  @RequirePermission('grooming.manage')
  deleteGroomingBooking(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.deleteGroomingBooking(auth, id, meta.correlationId);
  }

  @Post('grooming-bookings/:id/status')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming')
  @RequirePermission('grooming.manage')
  transitionGroomingStatus(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionGroomingStatusDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.transitionGroomingStatus(auth, id, dto, meta.correlationId);
  }

  @Post('grooming-bookings/:id/checklists')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming')
  @RequirePermission('grooming.manage')
  addGroomingChecklist(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateGroomingChecklistDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.addGroomingChecklist(auth, id, dto, meta.correlationId);
  }

  @Get('boarding/room-tiers')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding', { allowReadOnlyOnLapse: true })
  @RequirePermission('boarding.manage')
  listBoardingRoomTiers(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.petServices.listBoardingRoomTiers(auth, { q, page, page_size: pageSize });
  }

  @Post('boarding/room-tiers')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  createBoardingRoomTier(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateBoardingRoomTierDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.createBoardingRoomTier(auth, dto, meta.correlationId);
  }

  @Delete('boarding/room-tiers/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  deleteBoardingRoomTier(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.deleteBoardingRoomTier(auth, id, meta.correlationId);
  }

  @Get('boarding-zones')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding', { allowReadOnlyOnLapse: true })
  @RequirePermission('boarding.manage')
  listBoardingZones(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.petServices.listBoardingZones(auth, { q, page, page_size: pageSize });
  }

  @Post('boarding-zones')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  createBoardingZone(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateBoardingZoneDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.createBoardingZone(auth, dto, meta.correlationId);
  }

  @Patch('boarding-zones/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  updateBoardingZone(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBoardingZoneDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.updateBoardingZone(auth, id, dto, meta.correlationId);
  }

  @Delete('boarding-zones/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  deleteBoardingZone(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.deleteBoardingZone(auth, id, meta.correlationId);
  }

  @Get('boarding-rooms')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding', { allowReadOnlyOnLapse: true })
  @RequirePermission('boarding.manage')
  listBoardingRooms(
    @CurrentAuth() auth: AuthContext,
    @Query('q') q?: string,
    @Query('zone_id', new ParseUUIDPipe({ optional: true })) zoneId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.petServices.listBoardingRooms(auth, {
      q,
      zone_id: zoneId,
      page,
      page_size: pageSize,
    });
  }

  @Post('boarding-rooms')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  createBoardingRoom(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateBoardingRoomDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.createBoardingRoom(auth, dto, meta.correlationId);
  }

  @Patch('boarding-rooms/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  updateBoardingRoom(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBoardingRoomDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.updateBoardingRoom(auth, id, dto, meta.correlationId);
  }

  @Delete('boarding-rooms/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  deleteBoardingRoom(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.deleteBoardingRoom(auth, id, meta.correlationId);
  }

  @Get('boarding-reservations')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding', { allowReadOnlyOnLapse: true })
  @RequirePermission('boarding.manage')
  listBoardingReservations(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.petServices.listBoardingReservations(auth, {
      status,
      page,
      page_size: pageSize,
    });
  }

  @Post('boarding-reservations')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  createBoardingReservation(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateBoardingReservationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.createBoardingReservation(auth, dto, meta.correlationId);
  }

  @Patch('boarding-reservations/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  updateBoardingReservation(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBoardingReservationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.updateBoardingReservation(auth, id, dto, meta.correlationId);
  }

  @Delete('boarding-reservations/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  deleteBoardingReservation(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.deleteBoardingReservation(auth, id, meta.correlationId);
  }

  @Post('boarding-reservations/:id/confirm-deposit')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  confirmBoardingDeposit(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmBoardingDepositDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.confirmBoardingDeposit(auth, id, dto, meta.correlationId);
  }

  @Post('boarding-reservations/:id/check-in')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  checkInBoardingReservation(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CheckInBoardingDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.checkInBoardingReservation(auth, id, dto, meta.correlationId);
  }

  @Get('boarding-stays')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding', { allowReadOnlyOnLapse: true })
  @RequirePermission('boarding.manage')
  listBoardingStays(
    @CurrentAuth() auth: AuthContext,
    @Query('active_only') activeOnly?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.petServices.listBoardingStays(auth, {
      active_only: activeOnly,
      status,
      page,
      page_size: pageSize,
    });
  }

  @Post('boarding-stays/:id/daily-logs')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  addBoardingDailyLog(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateBoardingDailyLogDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.addBoardingDailyLog(auth, id, dto, meta.correlationId);
  }

  @Post('boarding-stays/:id/check-out')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  checkOutBoardingStay(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CheckOutBoardingStayDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.checkOutBoardingStay(auth, id, dto ?? {}, meta.correlationId);
  }
}
