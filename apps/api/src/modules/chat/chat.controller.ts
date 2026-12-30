import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  CurrentAuth,
  PrincipalSurface,
  PublicEndpoint,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import {
  CreatePortalChatThreadDto,
  SendPortalChatMessageDto,
  SendStaffChatMessageDto,
  UpdateChatThreadStatusDto,
  UploadChatPhotoDto,
} from './chat.dto';
import { ChatService } from './chat.service';

@Controller()
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  // === PORTAL CUSTOMER ROUTES ===

  @Get('portal/chat/threads')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  listPortalThreads(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.chat.listPortalThreads(auth, { page, page_size: pageSize });
  }

  @Post('portal/chat/threads')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  createPortalThread(@CurrentAuth() auth: AuthContext, @Body() dto: CreatePortalChatThreadDto) {
    return this.chat.createPortalThread(auth, dto);
  }

  @Get('portal/chat/threads/:id/messages')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  getPortalThreadMessages(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.chat.getPortalThreadMessages(auth, id, { page, page_size: pageSize });
  }

  @Post('portal/chat/threads/:id/messages')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  sendPortalMessage(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendPortalChatMessageDto,
  ) {
    return this.chat.sendPortalMessage(auth, id, dto);
  }

  @Post('portal/chat/threads/:id/photo')
  @PrincipalSurface('ANY')
  @RouteScope('AUTH_ONLY')
  uploadPortalPhoto(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UploadChatPhotoDto,
  ) {
    return this.chat.uploadPortalPhoto(auth, id, dto);
  }

  @Get('chat/media/:token')
  @PublicEndpoint()
  async getChatMedia(@Param('token') token: string, @Res() res: Response) {
    const media = await this.chat.readSignedChatMedia(token);
    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(media.buffer);
  }

  // === BRANCH STAFF ROUTES ===

  @Get('chat/threads')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('chat.read')
  listStaffThreads(
    @CurrentAuth() auth: AuthContext,
    @Query('status') status?: string,
    @Query('thread_type') threadType?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.chat.listStaffThreads(auth, {
      status,
      thread_type: threadType,
      page,
      page_size: pageSize,
    });
  }

  @Get('chat/threads/:id/messages')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('chat.read')
  getStaffThreadMessages(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.chat.getStaffThreadMessages(auth, id, { page, page_size: pageSize });
  }

  @Post('chat/threads/:id/messages')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('chat.manage')
  sendStaffMessage(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendStaffChatMessageDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.chat.sendStaffMessage(auth, id, dto, meta.correlationId || undefined);
  }

  @Post('chat/threads/:id/photo')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('chat.manage')
  uploadStaffPhoto(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UploadChatPhotoDto,
  ) {
    return this.chat.uploadStaffPhoto(auth, id, dto);
  }

  @Patch('chat/threads/:id/read')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('chat.read')
  markStaffThreadRead(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.chat.markStaffThreadRead(auth, id);
  }

  @Patch('chat/threads/:id/status')
  @RouteScope('BRANCH_SCOPED')
  @RequirePermission('chat.manage')
  updateStaffThreadStatus(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateChatThreadStatusDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.chat.updateStaffThreadStatus(auth, id, dto, meta.correlationId || undefined);
  }
}
