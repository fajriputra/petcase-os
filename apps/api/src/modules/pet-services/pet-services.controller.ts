import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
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
  ConfirmBoardingDepositDto,
  CreateBoardingDailyLogDto,
  CreateBoardingReservationDto,
  CreateBoardingRoomDto,
  CreateBoardingRoomTierDto,
  CreateGroomingBookingDto,
  CreateGroomingChecklistDto,
  TransitionGroomingStatusDto,
  UpdateBoardingReservationDto,
  UpdateBoardingRoomDto,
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
    @Query('pet_id') petId?: string,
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

  @Get('grooming-bookings/:id')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming', { allowReadOnlyOnLapse: true })
  @RequirePermission('grooming.manage')
  getGroomingBooking(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.petServices.getGroomingBooking(auth, id);
  }

  @Post('grooming-bookings/:id/status')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.grooming')
  @RequirePermission('grooming.manage')
  transitionGroomingStatus(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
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
    @Param('id') id: string,
    @Body() dto: CreateGroomingChecklistDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.addGroomingChecklist(auth, id, dto, meta.correlationId);
  }

  @Get('boarding/room-tiers')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding', { allowReadOnlyOnLapse: true })
  @RequirePermission('boarding.manage')
  listBoardingRoomTiers(@CurrentAuth() auth: AuthContext) {
    return this.petServices.listBoardingRoomTiers(auth);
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
    @Param('id') id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.deleteBoardingRoomTier(auth, id, meta.correlationId);
  }

  @Get('boarding-rooms')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding', { allowReadOnlyOnLapse: true })
  @RequirePermission('boarding.manage')
  listBoardingRooms(@CurrentAuth() auth: AuthContext) {
    return this.petServices.listBoardingRooms(auth);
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
    @Param('id') id: string,
    @Body() dto: UpdateBoardingRoomDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.updateBoardingRoom(auth, id, dto, meta.correlationId);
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
    @Param('id') id: string,
    @Body() dto: UpdateBoardingReservationDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.updateBoardingReservation(auth, id, dto, meta.correlationId);
  }

  @Post('boarding-reservations/:id/confirm-deposit')
  @RouteScope('BRANCH_SCOPED')
  @RequireEntitlement('module.boarding')
  @RequirePermission('boarding.manage')
  confirmBoardingDeposit(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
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
    @Param('id') id: string,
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
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.petServices.listBoardingStays(auth, {
      active_only: activeOnly,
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
    @Param('id') id: string,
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
    @Param('id') id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.petServices.checkOutBoardingStay(auth, id, meta.correlationId);
  }
}
