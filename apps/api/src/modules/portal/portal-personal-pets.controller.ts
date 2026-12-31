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
} from '@nestjs/common';
import { CurrentAuth, PrincipalSurface, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { PublicRateLimit } from '../../common/rate-limit/public-rate-limit.decorator';
import { PortalCheckinQrService } from './portal-checkin-qr.service';
import {
  CreateCheckinQrDto,
  CreatePersonalPetDto,
  CreatePersonalPetVaccineDto,
  CreatePersonalPetWeightDto,
  LinkClinicPetDto,
  UpdatePersonalPetDto,
  UploadPersonalPetPhotoDto,
} from './portal-personal-pets.dto';
import { PortalPersonalPetsService } from './portal-personal-pets.service';

@Controller('portal/me')
@PrincipalSurface('ANY')
@RouteScope('AUTH_ONLY')
export class PortalPersonalPetsController {
  constructor(
    private readonly personalPets: PortalPersonalPetsService,
    private readonly checkinQr: PortalCheckinQrService,
  ) {}

  @Get('personal-pets')
  listPersonalPets(@CurrentAuth() auth: AuthContext) {
    return this.personalPets.listPersonalPets(auth);
  }

  @Post('personal-pets')
  @HttpCode(HttpStatus.CREATED)
  createPersonalPet(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreatePersonalPetDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.personalPets.createPersonalPet(auth, dto, meta.correlationId || undefined);
  }

  @Post('personal-pets/upload-photo')
  @PublicRateLimit({ keyPrefix: 'portal-pet-photo-upload', limit: 20, windowSeconds: 600 })
  @HttpCode(HttpStatus.CREATED)
  uploadPersonalPetPhoto(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UploadPersonalPetPhotoDto,
  ) {
    return this.personalPets.uploadPersonalPetPhoto(auth, dto);
  }

  @Patch('personal-pets/:id')
  updatePersonalPet(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePersonalPetDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.personalPets.updatePersonalPet(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('personal-pets/:id')
  deletePersonalPet(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.personalPets.deletePersonalPet(auth, id, meta.correlationId || undefined);
  }

  @Get('personal-pets/:id/passport')
  getPersonalPetPassport(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.personalPets.getPersonalPetPassport(auth, id);
  }

  @Post('personal-pets/:id/weights')
  @HttpCode(HttpStatus.CREATED)
  addWeightLog(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePersonalPetWeightDto,
  ) {
    return this.personalPets.addWeightLog(auth, id, dto);
  }

  @Delete('personal-pets/:id/weights/:logId')
  deleteWeightLog(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('logId', ParseUUIDPipe) logId: string,
  ) {
    return this.personalPets.deleteWeightLog(auth, id, logId);
  }

  @Post('personal-pets/:id/vaccines')
  @HttpCode(HttpStatus.CREATED)
  addVaccineLog(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreatePersonalPetVaccineDto,
  ) {
    return this.personalPets.addVaccineLog(auth, id, dto);
  }

  @Delete('personal-pets/:id/vaccines/:logId')
  deleteVaccineLog(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('logId', ParseUUIDPipe) logId: string,
  ) {
    return this.personalPets.deleteVaccineLog(auth, id, logId);
  }

  @Get('pet-merge-suggestions')
  listMergeSuggestions(@CurrentAuth() auth: AuthContext) {
    return this.personalPets.listMergeSuggestions(auth);
  }

  @Post('personal-pets/:id/link-clinic-pet')
  @HttpCode(HttpStatus.OK)
  linkClinicPet(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkClinicPetDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.personalPets.linkClinicPet(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete('personal-pets/:id/link-clinic-pet/:clinicPetId')
  unlinkClinicPet(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('clinicPetId', ParseUUIDPipe) clinicPetId: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.personalPets.unlinkClinicPet(
      auth,
      id,
      clinicPetId,
      meta.correlationId || undefined,
    );
  }

  @Post('checkin-qr')
  @PublicRateLimit({ keyPrefix: 'portal-checkin-qr', limit: 20, windowSeconds: 600 })
  @HttpCode(HttpStatus.CREATED)
  createCheckinQr(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateCheckinQrDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.checkinQr.createToken(auth, dto, meta.correlationId || undefined);
  }

  @Delete('checkin-qr/:id')
  revokeCheckinQr(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.checkinQr.revokeToken(auth, id, meta.correlationId || undefined);
  }
}
