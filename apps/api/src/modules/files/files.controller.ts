import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentAuth, RequirePermission, RouteScope } from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { RequestUploadUrlDto } from './files.dto';
import { FilesService } from './files.service';

@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Post('upload-url')
  @RouteScope('ORG_WIDE')
  @RequirePermission('file.upload')
  requestUploadUrl(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: RequestUploadUrlDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.filesService.requestUploadUrl(auth, dto, meta.correlationId || undefined);
  }

  @Post(':id/confirm')
  @RouteScope('ORG_WIDE')
  @RequirePermission('file.upload')
  @HttpCode(HttpStatus.OK)
  confirmUpload(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.filesService.confirmUpload(auth, id, meta.correlationId || undefined);
  }

  @Get(':id/download-url')
  @RouteScope('ORG_WIDE')
  @RequirePermission('org.branch.read')
  getDownloadUrl(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.filesService.getDownloadUrl(auth, id, {
      correlationId: meta.correlationId || undefined,
      ip: meta.ipAddress,
    });
  }

  @Delete(':id')
  @RouteScope('ORG_WIDE')
  @RequirePermission('file.delete')
  deleteFile(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.filesService.softDelete(auth, id, meta.correlationId || undefined);
  }
}
