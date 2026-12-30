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
  AddPetOwnerDto,
  CreatePetAllergyDto,
  CreatePetConditionDto,
  CreatePetDto,
  CreatePetIdentificationDto,
  CreatePetWeightDto,
  LinkPetPhotoDto,
  ListPetSubResourceQueryDto,
  ListPetsQueryDto,
  PetTimelineQueryDto,
  UpdatePetAllergyDto,
  UpdatePetConditionDto,
  UpdatePetDto,
  UpdatePetOwnerDto,
} from './patients.dto';
import { PatientsService } from './patients.service';

@Controller('pets')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.read')
  list(@CurrentAuth() auth: AuthContext, @Query() query: ListPetsQueryDto) {
    return this.patients.list(auth, query);
  }

  @Post()
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.manage')
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreatePetDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.patients.create(auth, dto, meta.correlationId || undefined);
  }

  @Get(':id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.read')
  getById(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.patients.getById(auth, id, meta.correlationId || undefined);
  }

  @Patch(':id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.manage')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePetDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.patients.update(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete(':id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.manage')
  softDelete(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.patients.softDelete(auth, id, meta.correlationId || undefined);
  }

  @Post(':id/owners')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.owner.manage')
  @HttpCode(HttpStatus.CREATED)
  addOwner(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddPetOwnerDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.patients.addOwner(auth, id, dto, meta.correlationId || undefined);
  }

  @Patch(':id/owners/:ownerId')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.owner.manage')
  updateOwner(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('ownerId', ParseUUIDPipe) ownerId: string,
    @Body() dto: UpdatePetOwnerDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.patients.updateOwner(auth, id, ownerId, dto, meta.correlationId || undefined);
  }

  @Get(':id/allergies')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.read')
  listAllergies(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.listAllergies(auth, id);
  }

  @Post(':id/allergies')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.manage')
  @HttpCode(HttpStatus.CREATED)
  createAllergy(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePetAllergyDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.patients.createAllergy(auth, id, dto, meta.correlationId || undefined);
  }

  @Patch(':id/allergies/:allergyId')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.manage')
  updateAllergy(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('allergyId', ParseUUIDPipe) allergyId: string,
    @Body() dto: UpdatePetAllergyDto,
  ) {
    return this.patients.updateAllergy(auth, id, allergyId, dto);
  }

  @Get(':id/conditions')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.read')
  listConditions(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.listConditions(auth, id);
  }

  @Post(':id/conditions')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.manage')
  @HttpCode(HttpStatus.CREATED)
  createCondition(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePetConditionDto,
  ) {
    return this.patients.createCondition(auth, id, dto);
  }

  @Patch(':id/conditions/:conditionId')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.manage')
  updateCondition(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('conditionId', ParseUUIDPipe) conditionId: string,
    @Body() dto: UpdatePetConditionDto,
  ) {
    return this.patients.updateCondition(auth, id, conditionId, dto);
  }

  @Get(':id/weights')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.read')
  listWeights(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListPetSubResourceQueryDto,
  ) {
    return this.patients.listWeights(auth, id, query);
  }

  @Post(':id/weights')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.manage')
  @HttpCode(HttpStatus.CREATED)
  createWeight(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePetWeightDto,
  ) {
    return this.patients.createWeight(auth, id, dto);
  }

  @Get(':id/identifications')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.read')
  listIdentifications(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.listIdentifications(auth, id);
  }

  @Post(':id/identifications')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.manage')
  @HttpCode(HttpStatus.CREATED)
  createIdentification(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePetIdentificationDto,
  ) {
    return this.patients.createIdentification(auth, id, dto);
  }

  @Post(':id/photos')
  @RouteScope('ORG_WIDE')
  @RequirePermission('patient.manage')
  @HttpCode(HttpStatus.CREATED)
  linkPhoto(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkPetPhotoDto,
  ) {
    return this.patients.linkPhoto(auth, id, dto);
  }

  @Get(':id/timeline')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('patient.timeline.read')
  getTimeline(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PetTimelineQueryDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.patients.getTimeline(auth, id, query, {
      correlationId: meta.correlationId || undefined,
      ipAddress: meta.ipAddress,
    });
  }

  @Get(':id/vaccinations')
  @RouteScope('ORG_READ_BRANCH_WRITE')
  @RequirePermission('clinical.encounter.read')
  @RequireEntitlement('module.clinical', { allowReadOnlyOnLapse: true })
  listVaccinations(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListPetSubResourceQueryDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.patients.listVaccinations(auth, id, query, {
      correlationId: meta.correlationId || undefined,
      ipAddress: meta.ipAddress,
    });
  }
}
